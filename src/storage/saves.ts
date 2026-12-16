import { act, type Action } from '../game/core/actions'
import { observeTime, useFarm } from '../store/farm'
import { checkSave } from './validate'
import { createGame, readySince, type Game } from '../game/core/state'
import { create } from 'zustand'

type Snapshot = { revision:number; game:unknown; slotId?:string }
type Records = { primary?:Snapshot; backup?:Snapshot; recovery?:Snapshot }
export type SaveInfo = {id:string; name:string; level:number; createdAt:number; savedAt:number; schemaVersion:number}
type SaveIndex = {active:string; slots:SaveInfo[]}
type SaveStatus = 'loading'|'validating'|'ready'|'read-only'|'updating'|'backup'|'corrupt'|'error'
type RecoveryRecord = Records & {slot?:SaveInfo}
export type RecoveryCandidate = {key:string; part:keyof Records; slot?:SaveInfo; level:number; savedAt:number; coins:number}
export const useSaves=create<{
  autosave?:{ok:boolean; at:number}; hydrated:boolean; status:SaveStatus; returned:number; index?:SaveIndex; busy:boolean; canManage:boolean; hasBackup:boolean
}>(()=>({hydrated:false,status:'loading',returned:0,busy:false,canManage:false,hasBackup:false}))

const storeName='snapshots'
const writerLock='farm-village/save-writer'
const indexKey='farm-session'
const archiveKey=(id:string)=>'farm-slot:'+id
const parts=['primary','backup','recovery'] as const
const recoveryPrefix='farm-preserved:'
export const AUTOSAVE_INTERVAL_MS=300_000
const autosavePrefix=recoveryPrefix+'auto:'
const autosaveLimit=3
let autosaveTimer:number|undefined
let automaticWrite:{slotId:string;game:Game;result:Promise<boolean>}|undefined
let expectedSave:string|undefined
let diskActive:string|undefined
let booting=true
let database:IDBDatabase|undefined
let index:SaveIndex|undefined
let revision=0
let writer=false
let unlockWriter:(()=>void)|undefined
let waitingForWriter=false
let transferring=false
let ownershipChannel:BroadcastChannel|undefined

function holdWriter(){
  return new Promise<void>(resolve=>{unlockWriter=resolve})
}

function relinquishWriter(){
  writer=false
  useFarm.setState({writable:false})
  useSaves.setState({status:'read-only',canManage:false})
  const unlock=unlockWriter
  unlockWriter=undefined
  unlock?.()
}
let raw:unknown
let pending:{game:Game; checkpoint?:string; automatic:boolean; complete:Array<(saved:boolean)=>void>}|undefined
let draining=false
let recoveryConfirmed=false
let playable=false

function openDatabase():Promise<IDBDatabase>{
  return new Promise((resolve,reject)=>{
    const request=indexedDB.open('farm-village',1)
    request.onupgradeneeded=()=>request.result.createObjectStore(storeName)
    request.onerror=()=>reject(request.error)
    request.onblocked=()=>reject(new Error('The save database is busy.'))
    request.onsuccess=()=>resolve(request.result)
  })
}

function requestValue<T>(request:IDBRequest<T>):Promise<T>{
  return new Promise((resolve,reject)=>{
    request.onsuccess=()=>resolve(request.result)
    request.onerror=()=>reject(request.error)
  })
}

function completed(transaction:IDBTransaction){
  return new Promise<void>((resolve,reject)=>{
    transaction.oncomplete=()=>resolve()
    transaction.onabort=()=>reject(transaction.error??new Error('Save transaction aborted'))
  })
}

async function acquireWriter(){
  if(!navigator.locks) return true
  return new Promise<boolean>(resolve=>{
    void navigator.locks.request(writerLock,{ifAvailable:true},lock=>{
      resolve(!!lock)
      if(lock) return holdWriter()
    }).catch(()=>resolve(false))
  })
}

async function readActive(store:IDBObjectStore){
  const [primary,backup,recovery]=await Promise.all(
    parts.map(key=>requestValue<Snapshot|undefined>(store.get(key))))
  return {primary,backup,recovery}
}

function validGame(records:Records){
  const main=checkSave(records.primary?.game)
  if('game' in main) return {game:main.game,backup:false}
  const previous=checkSave(records.backup?.game)
  if(main.error!=='version'&&'game' in previous) return {game:previous.game,backup:true}
}

function makeSlot(game:Game|undefined,name:string):SaveInfo{
  const now=Date.now()
  const id=globalThis.crypto.randomUUID()
  return {id,name,level:game?.level??1,schemaVersion:game?.schemaVersion??1,
    createdAt:game?.lastTime??now,savedAt:game?.lastTime??now}
}

function slotAfterSave(slot:SaveInfo,game:Game){
  return {...slot,level:game.level,schemaVersion:game.schemaVersion,savedAt:Date.now()}
}

function publish(records:Records,next:SaveIndex,game?:Game,backup=false){
  index=next
  revision=records.primary?.revision??0
  raw=records.recovery?.game??records.primary?.game
  recoveryConfirmed=!backup
  playable=!!game
  const now=Date.now()
  if(game) useFarm.getState().load(game)
  useSaves.setState({index:next,autosave:undefined,hydrated:!!game,canManage:writer,hasBackup:'game' in checkSave(records.backup?.game),
    returned:game?readySince(game,game.lastTime,now):0,
    status:!writer?'read-only':!game?'corrupt':backup?'backup':'ready'})
  useFarm.setState({writable:!booting&&writer&&!!game&&!useSaves.getState().busy})
}

/** Guard the active pointer and snapshot together, including browsers without Web Locks. */
async function mutate<T>(operation:(store:IDBObjectStore,active:Records)=>T|Promise<T>):Promise<T>{
  if(!database||!writer||!index) throw Error('No save writer')
  const transaction=database.transaction(storeName,'readwrite')
  const done=completed(transaction)
  void done.catch(()=>{})
  const store=transaction.objectStore(storeName)
  try{
    const [active,current]=await Promise.all([readActive(store),requestValue<SaveIndex|undefined>(store.get(indexKey))])
    if(current?.active!==diskActive||(active.primary?.revision??0)!==revision){
      relinquishWriter()
      throw Error('Another tab saved first')
    }
    const result=await operation(store,active)
    await done
    return result
  }catch(error){
    try{transaction.abort()}catch{ /* Already finished. */ }
    await done.catch(()=>{})
    throw error
  }
}

async function rotateAutosaves(store:IDBObjectStore,slot:SaveInfo,snapshot:Snapshot){
  const prefix=autosavePrefix+slot.id+':'
  const range=IDBKeyRange.bound(prefix,prefix+'\uffff')
  const [keys,records]=await Promise.all([
    requestValue(store.getAllKeys(range)),requestValue<RecoveryRecord[]>(store.getAll(range)),
  ])
  // Slot revisions may rewind after restoring an older copy. Order autosaves independently.
  const numbered=keys.map(key=>Number(String(key).slice(prefix.length)))
  const sequence=numbered.reduce((highest,n)=>Number.isSafeInteger(n)?Math.max(highest,n):highest,0)+1
  const key=prefix+sequence
  store.put({slot,primary:snapshot},key)
  const persisted=await requestValue<RecoveryRecord|undefined>(store.get(key))
  if(persisted?.slot?.id!==slot.id||persisted.primary?.slotId!==slot.id||
    persisted.primary.revision!==snapshot.revision||!('game' in checkSave(persisted.primary.game)))
    throw Error('Autosave backup could not be verified')
  const verified=records.flatMap((record,index)=>{
    const primary=record?.primary
    return record?.slot?.id===slot.id&&primary?.slotId===slot.id&&Number.isSafeInteger(numbered[index])&&
      'game' in checkSave(primary.game)?[{key:keys[index],sequence:numbered[index]}]:[]
  })
  verified.sort((a,b)=>b.sequence-a.sequence)
  // Only superseded and verified autosave copies are eligible for rotation.
  for(const copy of verified.slice(autosaveLimit-1)) store.delete(copy.key)
}

async function write(game:Game,checkpoint?:string,automatic=false){
  const current=index
  if(!current) return false
  const nextRevision=revision+1
  const next={...current,slots:current.slots.map(slot=>slot.id===current.active?slotAfterSave(slot,game):slot)}
  const outcome=await mutate(async(store,records)=>{
    const {primary,backup}=records
    const good=primary&&'game' in checkSave(primary.game)
    const snapshot={revision:nextRevision,game,slotId:current.active}
    if(checkpoint){
      if(!validGame(records)||!('game' in checkSave(game))) throw Error('Cannot back up an invalid farm')
      store.put({slot:next.slots.find(slot=>slot.id===current.active),primary:snapshot},checkpoint)
    }
    if(primary){
      if(!good&&records.recovery) store.put({slot:current.slots.find(slot=>slot.id===current.active),recovery:records.recovery},recoveryPrefix+crypto.randomUUID())
      store.put(primary,good?'backup':'recovery')
    }
    if(automatic){
      const slot=next.slots.find(info=>info.id===current.active)
      if(!slot||!('game' in checkSave(game))) throw Error('Cannot autosave an unverified farm')
      await rotateAutosaves(store,slot,snapshot)
    }
    store.put(snapshot,'primary')
    store.put(next,indexKey)
    return {hasBackup:!!good||'game' in checkSave(backup?.game),damaged:primary&&!good?primary:undefined}
  })
  index=next
  diskActive=next.active
  revision=nextRevision
  recoveryConfirmed=true
  if(outcome.damaged) raw=outcome.damaged.game
  useSaves.setState({status:checkpoint?'updating':'ready',index:next,hasBackup:outcome.hasBackup})
  return true
}

async function drainSaves(){
  draining=true
  while(pending){
    const batch=pending
    pending=undefined
    let saved=false
    try{saved=await write(batch.game,batch.checkpoint,batch.automatic)}catch{if(writer&&!batch.automatic) useSaves.setState({status:playable?'error':'corrupt'})}
    for(const complete of batch.complete) complete(saved)
  }
  draining=false
}

function enqueue(game:Game,checkpoint?:string,automatic=false):Promise<boolean>{
  return new Promise(complete=>{
    if(pending){
      pending.game=game
      pending.checkpoint=checkpoint??pending.checkpoint
      pending.automatic=!pending.checkpoint&&(automatic||pending.automatic)
      pending.complete.push(complete)
    }else pending={game,checkpoint,automatic,complete:[complete]}
    if(!draining) void drainSaves()
  })
}

async function restoreActive(database:IDBDatabase){
  const transaction=database.transaction(storeName,writer?'readwrite':'readonly')
  const done=completed(transaction)
  void done.catch(()=>{})
  const store=transaction.objectStore(storeName)
  const [records,savedIndex,keys]=await Promise.all([
    readActive(store),requestValue<SaveIndex|undefined>(store.get(indexKey)),requestValue(store.getAllKeys()),
  ])
  diskActive=savedIndex?.active
  const slots=Array.isArray(savedIndex?.slots)?savedIndex.slots.filter(slot=>slot&&typeof slot.id==='string'&&typeof slot.name==='string'):[]
  const archives=keys.filter(key=>typeof key==='string'&&key.startsWith('farm-slot:')) as string[]
  for(const key of archives){
    const id=key.slice('farm-slot:'.length)
    if(slots.some(slot=>slot.id===id)) continue
    const archive=await requestValue<RecoveryRecord|undefined>(store.get(key))
    const game=archive&&validGame(archive)?.game
    slots.push({...makeSlot(game,'Saved farm'),id})
  }
  let active=slots.some(slot=>slot.id===diskActive)?diskActive:undefined
  let recovered=validGame(records)
  const taggedId=(recovered?.backup?records.backup:records.primary)?.slotId
  if(diskActive&&taggedId&&diskActive!==taggedId) recovered=undefined
  if(!active&&taggedId&&!diskActive&&recovered){
    active=taggedId
    if(!slots.some(slot=>slot.id===taggedId)) slots.push({...makeSlot(recovered.game,'Recovered farm'),id:taggedId})
  }
  // Adopt legacy single-farm data only when there is no competing slot or expected update identity.
  if(!active&&!diskActive&&!expectedSave&&!archives.length&&(records.primary||records.backup||records.recovery)){
    const slot=makeSlot(recovered?.game,'Farm 1')
    slots.push(slot)
    active=slot.id
  }
  if(!active||expectedSave&&active!==expectedSave) recovered=undefined
  const recordedLevel=slots.find(slot=>slot.id===active)?.level
  if(recovered&&recordedLevel!==undefined&&recordedLevel>recovered.game.level) recovered=undefined
  const preserved=checkSave(records.recovery?.game)
  // Older versions may already have promoted a starter backup and quarantined the original.
  if(recovered?.game.level===1&&'game' in preserved&&preserved.game.level>1&&
    (!records.recovery?.slotId||records.recovery.slotId===active)) recovered=undefined
  const wanted=expectedSave??active
  if(writer&&wanted&&(!diskActive||diskActive===wanted)&&!records.primary&&!recovered){
    const checkpoints=await Promise.all(keys.filter(key=>String(key).startsWith(recoveryPrefix+'update:')||String(key).startsWith(autosavePrefix+wanted+':'))
      .map(key=>requestValue<RecoveryRecord|undefined>(store.get(key))))
    const copies=checkpoints.flatMap(copy=>{
      const result=checkSave(copy?.primary?.game)
      return copy?.slot?.id===wanted&&copy.primary?.slotId===wanted&&'game' in result
        ? [{slot:copy.slot,primary:copy.primary,game:result.game}]:[]
    }).sort((a,b)=>b.primary.revision-a.primary.revision)
    const latest=copies[0]
    if(latest){
      if(!slots.some(slot=>slot.id===wanted)) slots.push(latest.slot)
      active=wanted
      records.primary=latest.primary
      store.put(latest.primary,'primary')
      recovered={game:latest.game,backup:false}
    }
  }
  const next={active:active??'',slots}
  if(writer&&active&&!diskActive&&(!expectedSave||active===expectedSave)){
    store.put(next,indexKey)
    diskActive=active
  }
  await done
  if(!writer&&!diskActive&&active) recovered=undefined
  publish(records,next,recovered?.game,recovered?.backup)

}

function waitForWriter(){
  const opened=database
  if(!opened || !navigator.locks || waitingForWriter || useSaves.getState().status!=='read-only') return
  waitingForWriter=true
  void navigator.locks.request(writerLock,async()=>{
    waitingForWriter=false
    if(database!==opened || useSaves.getState().status!=='read-only') return
    try {
      writer=true
      // Reload the latest saved slot before allowing commands in this tab.
      await restoreActive(opened)
      if(writer) await holdWriter()
    } catch {
      relinquishWriter()
      useSaves.setState({status:'error'})
    }
  }).catch(()=>{waitingForWriter=false})
}

async function yieldSaveOwnership(leaving=false){
  if(!writer || transferring || useSaves.getState().busy) return
  const shouldAutosave=leaving&&canAutosave()
  transferring=true
  const wasPlayable=useFarm.getState().writable
  useFarm.setState({writable:false})
  try {
    if(!wasPlayable || !recoveryConfirmed || await (shouldAutosave?saveAutomatically():enqueue(snapshot()))) relinquishWriter()
    else if(writer) useFarm.setState({writable:wasPlayable})
  } finally {transferring=false}
}

export async function playInThisTab(){
  if(!database || useSaves.getState().status!=='read-only' || transferring) return
  if(navigator.locks){
    waitForWriter()
    ownershipChannel?.postMessage('takeover')
    return
  }
  // IndexedDB's revision check still fences stale writes on browsers without Web Locks.
  transferring=true
  try {
    writer=true
    await restoreActive(database)
  } catch {
    relinquishWriter()
    useSaves.setState({status:'error'})
  } finally {transferring=false}
}

export async function startSaves(expected?:string){
  expectedSave=expected
  try{
    database=await openDatabase()
    database.onversionchange=()=>{
      database?.close()
      database=undefined
      relinquishWriter()
      useSaves.setState({canManage:false,status:'error'})
    }
    useSaves.setState({status:'validating'})
    writer=await acquireWriter()
    await restoreActive(database)
    if(typeof BroadcastChannel!=='undefined'){
      ownershipChannel=new BroadcastChannel(writerLock)
      ownershipChannel.onmessage=event=>{
        if(event.data==='takeover') void yieldSaveOwnership()
      }
    }
    waitForWriter()
    window.addEventListener('pagehide',()=>{void yieldSaveOwnership(true)})
    document.addEventListener('freeze',()=>{void yieldSaveOwnership(true)})
    window.addEventListener('pageshow',event=>{if(event.persisted) waitForWriter()})
    useFarm.subscribe((next,old)=>{
      if(next.writable!==old.writable) syncAutosaveTimer()
    })
    useSaves.subscribe(syncAutosaveTimer)
    document.addEventListener('visibilitychange',()=>{
      if(document.hidden&&canAutosave()) void saveAutomatically()
      if(!document.hidden) waitForWriter()
    })
  }catch{
    relinquishWriter()
    useSaves.setState({status:'error'})
  }
}

export function finishSaveStartup(){
  booting=false
  if(playable&&index?.active===expectedSave) expectedSave=undefined
  useFarm.setState({writable:writer&&playable&&!useSaves.getState().busy})
}

function snapshot(){
  const game=useFarm.getState().game
  return {...game,lastTime:Math.max(game.lastTime,observeTime())}
}

function canAutosave(){
  const {status,busy,hydrated}=useSaves.getState()
  return !booting&&writer&&!transferring&&hydrated&&playable&&recoveryConfirmed&&!busy&&
    useFarm.getState().writable&&(status==='ready'||status==='error')
}

function saveAutomatically():Promise<boolean>{
  const slotId=index?.active
  if(!slotId) return Promise.resolve(false)
  const game=useFarm.getState().game
  if(automaticWrite?.slotId===slotId&&automaticWrite.game===game) return automaticWrite.result
  const result=enqueue(snapshot(),undefined,true).then(ok=>{
    if(index?.active===slotId&&!useSaves.getState().busy) useSaves.setState({autosave:{ok,at:Date.now()}})
    return ok
  }).finally(()=>{
    if(automaticWrite?.result===result) automaticWrite=undefined
  })
  automaticWrite={game,slotId,result}
  return result
}

function syncAutosaveTimer(){
  if(canAutosave()){
    autosaveTimer??=window.setInterval(()=>{
      if(canAutosave()) void saveAutomatically()
    },AUTOSAVE_INTERVAL_MS)
  }else if(autosaveTimer!==undefined){
    window.clearInterval(autosaveTimer)
    autosaveTimer=undefined
  }
}

export function flushSave(){
  if(!useFarm.getState().writable) return Promise.resolve(false)
  return enqueue(snapshot())
}

function begin(){
  if(!writer||transferring||useSaves.getState().busy) return false
  useSaves.setState({busy:true})
  useFarm.setState({writable:false})
  return true
}

export function releaseSave(){
  useSaves.setState(state=>({busy:false,status:state.status==='updating'?'ready':state.status}))
  useFarm.setState({writable:writer&&playable})
}

/** Publish a quick claim only after its authoritative action result is durable. */
export async function commitObjective(action:Action):Promise<string|undefined>{
  if(!useFarm.getState().writable||!begin()) return 'read-only'
  try {
    const result=act(useFarm.getState().game,action,observeTime())
    if(!result.ok) return result.error
    if(!await enqueue(result.game)) return 'save-failed'
    useFarm.getState().load(result.game)
  }catch{return 'save-failed'}
  finally{releaseSave()}
}

export async function lockSavedSession(){
  if(!useFarm.getState().writable||!begin()) return
  try{
    const active=index?.active
    const checkpoint=recoveryPrefix+'update:'+crypto.randomUUID()
    if(active&&await enqueue(snapshot(),checkpoint)&&database){
      const transaction=database.transaction(storeName,'readonly')
      const store=transaction.objectStore(storeName)
      const [persisted,slot,copy]=await Promise.all([
        requestValue<Snapshot|undefined>(store.get('primary')),requestValue<SaveIndex|undefined>(store.get(indexKey)),
        requestValue<RecoveryRecord|undefined>(store.get(checkpoint)),
      ])
      if(slot?.active===active&&persisted?.revision===revision&&copy?.slot?.id===active&&
        copy.primary?.revision===revision&&'game' in checkSave(persisted.game)&&
        'game' in checkSave(copy.primary.game)&&JSON.stringify(copy.primary.game)===JSON.stringify(persisted.game)) return active
    }
  }catch{ /* Keep playing with the current in-memory farm. */ }
  releaseSave()
}

async function archiveFarm(store:IDBObjectStore,slot:SaveInfo,records:Records){
  const key=archiveKey(slot.id)
  const previous=await requestValue<RecoveryRecord|undefined>(store.get(key))
  if(previous) store.put({...previous,slot:previous.slot??slot},recoveryPrefix+crypto.randomUUID())
  store.put({...records,slot},key)
}

async function changeFarm(target:string|undefined,game?:Game){
  if(!index||target===index.active||!begin()) return false
  try{
    if(playable&&!await enqueue(snapshot())) return false
    const current=index
    const result=await mutate(async(store,active)=>{
      let incoming:Records
      let next:SaveIndex
      if(target){
        const archived=await requestValue<Records|undefined>(store.get(archiveKey(target)))
        if(!archived||!current.slots.some(slot=>slot.id===target)) return
        incoming=archived
        next={...current,active:target}
      }else{
        if(!game) return
        const slot=makeSlot(game,'Farm '+(current.slots.length+1))
        incoming={primary:{revision:1,game}}
        next={active:slot.id,slots:[...current.slots,slot]}
      }
      const loaded=validGame(incoming)
      if(!loaded) return
      const outgoing=current.slots.find(slot=>slot.id===current.active&&slot.id===diskActive)
      if(active.primary||active.backup||active.recovery){
        if(outgoing) await archiveFarm(store,outgoing,active)
        else store.put(active,recoveryPrefix+crypto.randomUUID())
      }
      if(target) store.delete(archiveKey(target))
      for(const key of ['primary','backup','recovery'] as const){
        if(incoming[key]) store.put(incoming[key],key)
        else store.delete(key)
      }
      const incomingPrimary=incoming.primary
      if(incomingPrimary) store.put({...incomingPrimary,slotId:next.active},'primary')
      store.put(next,indexKey)
      return {incoming,next,loaded}
    })
    if(!result) return false
    expectedSave=undefined
    diskActive=result.next.active
    publish(result.incoming,result.next,result.loaded.game,result.loaded.backup)
    return true
  }catch{return false}
  finally{releaseSave()}
}

export const newSave=()=>changeFarm(undefined,createGame(Date.now()))
export const loadSave=(id:string)=>changeFarm(id)

export async function replaceSave(game:Game){
  if(!('game' in checkSave(game))) return false
  if(!playable) return changeFarm(undefined,game)
  if(!begin()) return false
  try{
    if(playable&&!await enqueue(snapshot())) return false
    if(!await enqueue(game)) return false
    playable=true
    useFarm.getState().load(game)
    return true
  }finally{releaseSave()}
}

export async function restoreBackup(){
  if(!database||!useSaves.getState().hasBackup||!begin()) return false
  try{
    // The queue is FIFO. Read the most recent durable backup before any new write.
    const store=database.transaction(storeName,'readonly').objectStore(storeName)
    const backup=await requestValue<Snapshot|undefined>(store.get('backup'))
    const restored=checkSave(backup?.game)
    if(!('game' in restored)) return false
    if(playable&&!await enqueue(snapshot())) return false
    if(!await enqueue(restored.game)) return false
    playable=true
    useFarm.getState().load(restored.game)
    return true
  }catch{return false}
  finally{releaseSave()}
}

export function exportSave(recovery=false){
  if(!index) return
  const data=recovery?raw:snapshot()
  if(data===undefined) return
  downloadSave(data,recovery?'farm-village-recovery.json':'farm-village-save.json')
}

function downloadSave(data:unknown,name:string){
  const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}))
  const link=document.createElement('a')
  link.href=url
  link.download=name
  link.click()
  window.setTimeout(()=>URL.revokeObjectURL(url),1000)
}

export async function exportRecoveryArchive(){
  if(!database) return false
  try{
    const store=database.transaction(storeName,'readonly').objectStore(storeName)
    const [keys,values]=await Promise.all([requestValue(store.getAllKeys()),requestValue(store.getAll())])
    downloadSave({records:keys.map((key,index)=>({key,value:values[index]}))},'farm-village-recovery-archive.json')
    return true
  }catch{return false}
}

function recoveryParts(key:string,record:RecoveryRecord|Snapshot|undefined,slots:SaveInfo[]):RecoveryRecord|undefined{
  if(!record) return
  if(parts.includes(key as keyof Records)){
    const snapshot=record as Snapshot
    return {[key]:snapshot,slot:slots.find(slot=>slot.id===(snapshot.slotId??diskActive))}
  }
  if(key.startsWith('farm-slot:')){
    return {...record,slot:(record as RecoveryRecord).slot??slots.find(slot=>archiveKey(slot.id)===key)} as RecoveryRecord
  }
  if(key.startsWith(recoveryPrefix)) return record as RecoveryRecord
}

export async function findRecoveryCandidates():Promise<RecoveryCandidate[]>{
  if(!database) return []
  const store=database.transaction(storeName,'readonly').objectStore(storeName)
  const keys=await requestValue(store.getAllKeys())
  const known=keys.filter((key):key is string=>typeof key==='string'&&
    (parts.includes(key as keyof Records)||key.startsWith('farm-slot:')||key.startsWith(recoveryPrefix)))
  const candidates=await Promise.all(known.map(async key=>{
    const record=recoveryParts(key,await requestValue<RecoveryRecord|Snapshot|undefined>(store.get(key)),index?.slots??[])
    if(!record) return []
    return parts.flatMap(part=>{
      const result=checkSave(record[part]?.game)
      return 'game' in result?[{key,part,slot:record.slot,level:result.game.level,savedAt:result.game.lastTime,coins:result.game.coins}]:[]
    })
  }))
  return candidates.flat().sort((a,b)=>b.savedAt-a.savedAt)
}

export async function recoverCandidate(candidate:RecoveryCandidate){
  if(!index||!begin()) return false
  try {
    const current=index
    const result=await mutate(async(store,active)=>{
      const stored=await requestValue<RecoveryRecord|Snapshot|undefined>(store.get(candidate.key))
      const record=recoveryParts(candidate.key,stored,current.slots)
      const loaded=checkSave(record?.[candidate.part]?.game)
      if(!('game' in loaded)||loaded.game.lastTime!==candidate.savedAt||
        loaded.game.level!==candidate.level||loaded.game.coins!==candidate.coins) return
      const game=loaded.game
      const original=record?.slot
      // A backup of the active farm keeps its identity. Other recovered copies get their own slot.
      const replacesActive=original?.id===current.active&&
        (candidate.part!=='primary'||candidate.key.startsWith(recoveryPrefix))
      const slot=original&&(!playable||replacesActive)?slotAfterSave(original,game):makeSlot(game,'Recovered farm')
      const next={active:slot.id,slots:[...current.slots.filter(item=>item.id!==slot.id),slot]}
      if(active.primary||active.backup||active.recovery){
        const previous=current.slots.find(item=>item.id===diskActive)
        const latest=snapshot()
        const records=playable&&previous&&'game' in checkSave(latest)
          ? {...active,primary:{revision,slotId:previous.id,game:latest}}
          : active
        store.put({...active,slot:previous},recoveryPrefix+crypto.randomUUID())
        if(previous&&previous.id!==slot.id) await archiveFarm(store,previous,records)
        else if(records!==active) store.put({...records,slot:previous},recoveryPrefix+crypto.randomUUID())
      }
      const primary={revision:revision+1,slotId:slot.id,game}
      store.put(primary,'primary')
      for(const part of ['backup','recovery'] as const) store.delete(part)
      store.put(next,indexKey)
      return {primary,next,game}
    })
    if(!result) return false
    diskActive=result.next.active
    expectedSave=undefined
    publish({primary:result.primary},result.next,result.game)
    return true
  }catch{return false}
  finally{releaseSave()}
}
