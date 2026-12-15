import { observeTime, useFarm } from '../store/farm'
import { checkSave } from './validate'
import { readySince, type Game } from '../game/core/state'
import { create } from 'zustand'

type Snapshot = { revision:number; game:unknown }
type SaveStatus = 'loading'|'ready'|'read-only'|'backup'|'corrupt'|'error'
export const useSaves=create<{ status:SaveStatus; returned:number }>(()=>({status:'loading',returned:0}))
const storeName='snapshots'
let database:IDBDatabase|undefined
let revision=0
let writer=false
type PendingSave = {game:Game; isolated:boolean; complete:Array<(saved:boolean)=>void>}
const pending:PendingSave[]=[]
let draining=false
let raw:unknown

function openDatabase():Promise<IDBDatabase>{
  return new Promise((resolve,reject)=>{
    const request=indexedDB.open('farm-village',1)
    request.onupgradeneeded=()=>request.result.createObjectStore(storeName)
    request.onerror=()=>reject(request.error)
    request.onblocked=()=>reject(new Error('The save database is busy.'))
    request.onsuccess=()=>resolve(request.result)
  })
}
function requestValue<T>(request:IDBRequest<T>) {
  return new Promise<T>((resolve,reject)=>{
    request.onsuccess=()=>resolve(request.result)
    request.onerror=()=>reject(request.error)
  })
}
async function acquireWriter(){
  if(!navigator.locks) return true
  return new Promise<boolean>(resolve=>{
    void navigator.locks.request('farm-village/save-writer',{ifAvailable:true},lock=>{
      resolve(!!lock)
      if(lock) return new Promise<void>(()=>{})
    }).catch(()=>resolve(false))
  })
}
function write(game:Game):Promise<boolean>{
  return new Promise((resolve,reject)=>{
    if(!database || !writer){resolve(false);return}
    const transaction=database.transaction(storeName,'readwrite')
    const store=transaction.objectStore(storeName)
    const get=store.get('primary')
    let conflict=false
    let next=revision
    get.onsuccess=()=>{
      const existing=get.result as Snapshot|undefined
      const current=existing?.revision??0
      if(current!==revision){
        conflict=true
        transaction.abort()
        return
      }
      next=revision+1
      if(existing){
        if('game' in checkSave(existing.game)) store.put(existing,'backup')
        else store.put(existing,'recovery')
      }
      store.put({revision:next,game},'primary')
    }
    transaction.onabort=()=>{
      if(conflict){
        writer=false
        useFarm.setState({writable:false})
        useSaves.setState({status:'read-only'})
        resolve(false)
      } else reject(transaction.error)
    }
    transaction.oncomplete=()=>{
      revision=next
      raw=game
      useSaves.setState({status:'ready'})
      resolve(true)
    }
  })
}
async function drainSaves(){
  draining=true
  while(pending.length){
    const batch=pending.shift()!
    let saved=false
    try{saved=await write(batch.game)}catch{useSaves.setState({status:'error'})}
    for(const complete of batch.complete) complete(saved)
  }
  draining=false
}

function enqueue(game:Game,isolated=false):Promise<boolean> {
  return new Promise(complete=>{
    const next=pending.at(-1)
    // Commands produce complete snapshots. A newer waiting snapshot includes every earlier command.
    // An import replaces the farm and must keep the outgoing farm's final snapshot as a backup.
    if(next && !next.isolated && !isolated){next.game=game;next.complete.push(complete)}
    else pending.push({game,isolated,complete:[complete]})
    if(!draining) void drainSaves()
  })
}

export async function startSaves(){
  useFarm.setState({writable:false})
  try{
    database=await openDatabase()
    database.onversionchange=()=>database?.close()
    writer=await acquireWriter()
    const read=database.transaction(storeName,'readonly').objectStore(storeName)
    const [primary,backup]=await Promise.all([requestValue(read.get('primary')),requestValue(read.get('backup'))]) as [Snapshot|undefined,Snapshot|undefined]
    raw=primary?.game
    revision=primary?.revision??0
    const first=checkSave(primary?.game)
    const previous=checkSave(backup?.game)
    let status:SaveStatus=writer?'ready':'read-only'
    const game='game' in first?first.game: 'game' in previous && first.error!=='version'?previous.game:undefined
    if(game){
      const now=Date.now()
      const count=readySince(game,game.lastTime,now)
      status=writer&&'error' in first?'backup':status
      useFarm.getState().load(game)
      useSaves.setState({returned:count})
    }else if(primary||backup){
      status=writer?'corrupt':'read-only'
    }
    useSaves.setState({status})
    useFarm.setState({writable:writer && status!=='corrupt'})
    useFarm.subscribe((next,old)=>{
      if(next.game!==old.game&&next.writable) void enqueue(next.game)
    })
    document.addEventListener('visibilitychange',()=>{
      if(document.hidden&&useFarm.getState().writable) void flushSave()
    })
    if(writer&&status==='ready') void flushSave()
  }catch{
    writer=false
    useSaves.setState({status:'error'})
  }
}
export function flushSave(){
  const {game,writable}=useFarm.getState()
  if(!writable) return Promise.resolve(false)
  return enqueue({...game,lastTime:Math.max(game.lastTime,observeTime())})
}
export async function replaceSave(game:Game){
  if(!writer || !('game' in checkSave(game))) return false
  const before=useFarm.getState()
  useFarm.setState({writable:false})
  if(!await enqueue(game,true)){
    useFarm.setState({game:before.game,writable:writer&&before.writable})
    return false
  }
  useFarm.getState().load(game)
  useFarm.setState({writable:true})
  return true
}
export function exportSave(recovery=false){
  const game=useFarm.getState().game
  const data=recovery?raw:{...game,lastTime:Math.max(game.lastTime,observeTime())}
  if(data===undefined) return
  const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}))
  const link=document.createElement('a')
  link.href=url
  link.download=recovery?'farm-village-recovery.json':'farm-village-save.json'
  link.click()
  window.setTimeout(()=>URL.revokeObjectURL(url),1000)
}
