import { observeTime, useFarm } from '../store/farm'
import { checkSave } from './validate'
import { createGame, readySince, type Game } from '../game/core/state'
import { create } from 'zustand'

type Snapshot = { revision:number; game:unknown }
type Records = { primary?:Snapshot; backup?:Snapshot; recovery?:Snapshot }
export type SaveInfo = {id:string; name:string; level:number; createdAt:number; savedAt:number; schemaVersion:number}
type SaveIndex = {active:string; slots:SaveInfo[]}
type SaveStatus = 'loading'|'ready'|'read-only'|'backup'|'corrupt'|'error'
export const useSaves=create<{
  status:SaveStatus; returned:number; index?:SaveIndex; busy:boolean; canManage:boolean; hasBackup:boolean
}>(()=>({status:'loading',returned:0,busy:false,canManage:false,hasBackup:false}))

const storeName='snapshots'
const writerLock='farm-village/save-writer'
const indexKey='farm-session'
const archiveKey=(id:string)=>'farm-slot:'+id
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
let pending:{game:Game; complete:Array<(saved:boolean)=>void>}|undefined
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
    ['primary','backup','recovery'].map(key=>requestValue<Snapshot|undefined>(store.get(key))))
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
  useSaves.setState({index:next,canManage:writer,hasBackup:'game' in checkSave(records.backup?.game),
    returned:game?readySince(game,game.lastTime,now):0,
    status:!writer?'read-only':!game?'corrupt':backup?'backup':'ready'})
  useFarm.setState({writable:writer&&!!game&&!useSaves.getState().busy})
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
    if(current?.active!==index.active||(active.primary?.revision??0)!==revision){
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

async function write(game:Game){
  const current=index
  if(!current) return false
  const nextRevision=revision+1
  const next={...current,slots:current.slots.map(slot=>slot.id===current.active?slotAfterSave(slot,game):slot)}
  const outcome=await mutate((store,records)=>{
    const {primary,backup}=records
    const good=primary&&'game' in checkSave(primary.game)
    if(primary) store.put(primary,good?'backup':'recovery')
    store.put({revision:nextRevision,game},'primary')
    store.put(next,indexKey)
    return {hasBackup:!!good||'game' in checkSave(backup?.game),damaged:primary&&!good?primary:undefined}
  })
  index=next
  revision=nextRevision
  recoveryConfirmed=true
  if(outcome.damaged) raw=outcome.damaged.game
  useSaves.setState({status:'ready',index:next,hasBackup:outcome.hasBackup})
  return true
}

async function drainSaves(){
  draining=true
  while(pending){
    const batch=pending
    pending=undefined
    let saved=false
    try{saved=await write(batch.game)}catch{if(writer) useSaves.setState({status:playable?'error':'corrupt'})}
    for(const complete of batch.complete) complete(saved)
  }
  draining=false
}

function enqueue(game:Game):Promise<boolean>{
  return new Promise(complete=>{
    if(pending){pending.game=game;pending.complete.push(complete)}
    else pending={game,complete:[complete]}
    if(!draining) void drainSaves()
  })
}

async function restoreActive(database:IDBDatabase){
  const transaction=database.transaction(storeName,writer?'readwrite':'readonly')
  const done=completed(transaction)
  void done.catch(()=>{})
  const store=transaction.objectStore(storeName)
  const [records,savedIndex]=await Promise.all([readActive(store),requestValue<SaveIndex|undefined>(store.get(indexKey))])
  let recovered=validGame(records)
  let next=savedIndex
  if(!next){
    const existing=records.primary||records.backup||records.recovery
    if(!existing&&writer){
      const game=useFarm.getState().game
      records.primary={revision:1,game}
      store.put(records.primary,'primary')
      recovered={game,backup:false}
    }
    const slot=makeSlot(recovered?.game,'Farm 1')
    next={active:slot.id,slots:[slot]}
    if(writer) store.put(next,indexKey)
  }
  await done
  publish(records,next,recovered?.game,recovered?.backup)
  if(writer&&recovered&&!recovered.backup&&recovered.game!==useFarm.getState().game) void flushSave()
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

async function yieldSaveOwnership(){
  if(!writer || transferring || useSaves.getState().busy) return
  transferring=true
  const wasPlayable=useFarm.getState().writable
  useFarm.setState({writable:false})
  try {
    if(!wasPlayable || !recoveryConfirmed || await enqueue(snapshot())) relinquishWriter()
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

export async function startSaves(){
  try{
    database=await openDatabase()
    database.onversionchange=()=>{
      database?.close()
      database=undefined
      relinquishWriter()
      useSaves.setState({canManage:false,status:'error'})
    }
    writer=await acquireWriter()
    await restoreActive(database)
    if(typeof BroadcastChannel!=='undefined'){
      ownershipChannel=new BroadcastChannel(writerLock)
      ownershipChannel.onmessage=event=>{
        if(event.data==='takeover') void yieldSaveOwnership()
      }
    }
    waitForWriter()
    window.addEventListener('pagehide',()=>{void yieldSaveOwnership()})
    document.addEventListener('freeze',()=>{void yieldSaveOwnership()})
    window.addEventListener('pageshow',event=>{if(event.persisted) waitForWriter()})
    useFarm.subscribe((next,old)=>{
      if(next.game!==old.game&&next.writable) void enqueue(next.game)
    })
    document.addEventListener('visibilitychange',()=>{
      if(document.hidden&&useFarm.getState().writable&&recoveryConfirmed) void flushSave()
      if(!document.hidden) waitForWriter()
    })
  }catch{
    relinquishWriter()
    useSaves.setState({status:'error'})
  }
}

function snapshot(){
  const game=useFarm.getState().game
  return {...game,lastTime:Math.max(game.lastTime,observeTime())}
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
  useSaves.setState({busy:false})
  useFarm.setState({writable:writer&&playable})
}

export async function lockSavedSession(){
  if(!useFarm.getState().writable||!begin()) return
  try{
    const active=index?.active
    if(active&&await enqueue(snapshot())&&database){
      const transaction=database.transaction(storeName,'readonly')
      const store=transaction.objectStore(storeName)
      const [persisted,slot]=await Promise.all([
        requestValue<Snapshot|undefined>(store.get('primary')),requestValue<SaveIndex|undefined>(store.get(indexKey)),
      ])
      if(slot?.active===active&&persisted?.revision===revision&&'game' in checkSave(persisted.game)) return active
    }
  }catch{ /* Keep playing with the current in-memory farm. */ }
  releaseSave()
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
      store.put(active,archiveKey(current.active))
      if(target) store.delete(archiveKey(target))
      for(const key of ['primary','backup','recovery'] as const){
        if(incoming[key]) store.put(incoming[key],key)
        else store.delete(key)
      }
      store.put(next,indexKey)
      return {incoming,next,loaded}
    })
    if(!result) return false
    publish(result.incoming,result.next,result.loaded.game,result.loaded.backup)
    return true
  }catch{return false}
  finally{releaseSave()}
}

export const newSave=()=>changeFarm(undefined,createGame(Date.now()))
export const loadSave=(id:string)=>changeFarm(id)

export async function replaceSave(game:Game){
  if(!('game' in checkSave(game))||!begin()) return false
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
  const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}))
  const link=document.createElement('a')
  link.href=url
  link.download=recovery?'farm-village-recovery.json':'farm-village-save.json'
  link.click()
  window.setTimeout(()=>URL.revokeObjectURL(url),1000)
}
