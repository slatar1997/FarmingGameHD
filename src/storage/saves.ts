import { useFarm } from '../store/farm'
import { checkSave } from './validate'
import { type Game } from '../game/core/state'
import { create } from 'zustand'

type Snapshot = { revision:number; game:unknown }
type SaveStatus = 'loading'|'ready'|'read-only'|'backup'|'corrupt'|'error'
export const useSaves=create<{ status:SaveStatus; returned:number }>(()=>({status:'loading',returned:0}))
const storeName='snapshots'
let database:IDBDatabase|undefined
let revision=0
let writer=false
let queue=Promise.resolve(true)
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
      if(existing&&'game' in checkSave(existing.game)) store.put(existing,'backup')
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
function enqueue(game:Game) {
  queue=queue.then(()=>write(game)).catch(()=>{
    useSaves.setState({status:'error'})
    return false
  })
  return queue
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
      const ready=(when:number|undefined)=>when!==undefined&&when>game.lastTime&&when<=now
      const count=game.objects.reduce((total,object)=>total+Number(ready(object.plant?.ready))+Number(ready(object.ready))+object.jobs.filter(job=>ready(job.end)).length,0)
        +game.herd.filter(animal=>ready(animal.ready)).length
      status=writer&&'error' in first?'backup':status
      useFarm.getState().load(game)
      useSaves.setState({returned:count})
    }else if(primary||backup){
      status='corrupt'
      writer=false
    }
    useSaves.setState({status})
    useFarm.setState({writable:writer})
    useFarm.subscribe((next,old)=>{
      if(next.game!==old.game&&next.writable) void enqueue(next.game)
    })
    document.addEventListener('visibilitychange',()=>{
      if(document.hidden&&writer) void flushSave()
    })
    if(writer&&status==='ready') void flushSave()
  }catch{
    writer=false
    useSaves.setState({status:'error'})
  }
}
export function flushSave(){
  const {game}=useFarm.getState()
  return enqueue({...game,lastTime:Math.max(game.lastTime,Date.now())})
}
export async function replaceSave(game:Game){
  if(!writer || !('game' in checkSave(game))) return false
  const before=useFarm.getState().game
  useFarm.setState({writable:false})
  if(!await enqueue(game)){
    useFarm.setState({game:before,writable:writer})
    return false
  }
  useFarm.getState().load(game)
  useFarm.setState({writable:true})
  return true
}
export function exportSave(recovery=false){
  const data=recovery?raw:useFarm.getState().game
  if(data===undefined) return
  const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}))
  const link=document.createElement('a')
  link.href=url
  link.download=recovery?'farm-village-recovery.json':'farm-village-save.json'
  link.click()
  window.setTimeout(()=>URL.revokeObjectURL(url),1000)
}
