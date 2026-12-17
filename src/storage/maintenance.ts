import { create } from 'zustand'
import { cleanVerifiedCaches, runningBuild, useOffline, withOfflineMaintenance } from './pwa'
import { estimateSaveBytes, maintainSaves, useSaves } from './saves'
import { loadPreferences } from './preferences'

type Protection='protected'|'denied'|'unsupported'
type StorageInfo={usage?:number;quota?:number;cache?:number;saves?:number;temporary?:number}
const attemptKey='farm-village/storage-protection-attempt'
const maintenanceKey='farm-village/storage-maintenance'
const readLocal=(key:string)=>{try{return localStorage.getItem(key)}catch{return null}}
function storeLocal(key:string,value:string){try{localStorage.setItem(key,value)}catch{ /* Optional preferences. */ }}
const previousMaintenance=Number(readLocal(maintenanceKey))||undefined

export const useStorageCare=create<{
  protection?:Protection;requesting:boolean;info?:StorageInfo;measuring:boolean;cleaning:boolean;
  last?:number;result?:{bytes:number;caches:number};error?:boolean
}>(()=>({requesting:false,measuring:false,cleaning:false,last:previousMaintenance}))

export async function checkProtection(){
  const storage=navigator.storage
  if(!storage?.persisted){useStorageCare.setState({protection:'unsupported'});return}
  try{
    const protectedStorage=await storage.persisted()
    useStorageCare.setState({protection:protectedStorage?'protected':typeof storage.persist==='function'?'denied':'unsupported'})
  }catch{useStorageCare.setState({protection:'unsupported'})}
}

let attempted=readLocal(attemptKey)==='yes'

export async function requestProtection(){
  if(useStorageCare.getState().requesting||!navigator.storage?.persist) return
  attempted=true
  storeLocal(attemptKey,'yes')
  useStorageCare.setState({requesting:true})
  try{await navigator.storage.persist()}catch{ /* Browser denied or restricted the request. */ }
  finally{
    await checkProtection()
    useStorageCare.setState({requesting:false})
  }
}

function storageScope(){
  return new URL(import.meta.env.BASE_URL,location.href).href
}

async function estimateCaches(){
  if(!globalThis.caches) return
  const scope=storageScope()
  const suffix='-precache-v2-'+scope
  let cache=0,temporary=0
  const current=useOffline.getState().installed?.id??runningBuild.id
  for(const name of await caches.keys()){
    const match=/^farm-village-([a-z0-9]+)-[a-f0-9]{8}$/.test(name.slice(0,-suffix.length))
    if(name!=='workbox'+suffix&&!(match&&name.endsWith(suffix))) continue
    const store=await caches.open(name)
    let bytes=0
    for(const key of await store.keys()){
      const response=await store.match(key)
      if(response) bytes+=Number(response.headers.get('content-length'))|| (await response.blob()).size
    }
    cache+=bytes
    if(match&&name!=='farm-village-'+current+suffix) temporary+=bytes
  }
  // The update receipt is the only temporary local record outside Cache Storage.
  let receipt=0
  try{receipt=new TextEncoder().encode(sessionStorage.getItem('farm-village/update')??'').byteLength}catch{ /* Unavailable. */ }
  return {cache,temporary:temporary+receipt}
}

export async function refreshStorageInfo(){
  if(useStorageCare.getState().measuring) return
  useStorageCare.setState({measuring:true})
  const [estimate,caches,saves]=await Promise.all([
    navigator.storage?.estimate?.().catch(()=>undefined),
    estimateCaches().catch(()=>undefined),
    estimateSaveBytes().catch(()=>undefined),
    checkProtection(),
  ])
  useStorageCare.setState({info:{usage:estimate?.usage,quota:estimate?.quota,saves,...caches},measuring:false})
}

export async function runStorageMaintenance(refresh=false){
  if(useStorageCare.getState().cleaning||document.hidden) return false
  useStorageCare.setState({cleaning:true,result:undefined,error:undefined})
  const result=await withOfflineMaintenance(()=>maintainSaves(cleanVerifiedCaches))
  if(result){
    const last=Date.now()
    storeLocal(maintenanceKey,String(last))
    useStorageCare.setState({last,result})
  }
  useStorageCare.setState({cleaning:false,error:!result&&refresh})
  if(refresh) void refreshStorageInfo()
  return !!result
}

export function startStorageCare(){
  void checkProtection()
  function firstInteraction(event:Event){
    if(!event.isTrusted||attempted||useStorageCare.getState().protection!=='denied') return
    document.removeEventListener('click',firstInteraction,true)
    void requestProtection()
  }
  if(!attempted) document.addEventListener('click',firstInteraction,true)
  let timer:number|undefined
  let completed=false
  function schedule(){
    if(completed||timer!==undefined||document.hidden||!loadPreferences().automaticMaintenance) return
    const saves=useSaves.getState()
    const offline=useOffline.getState()
    if(saves.status!=='ready'||!saves.canManage||saves.busy||
      !['idle','complete','latest','unpublished'].includes(offline.status)||
      (import.meta.env.PROD&&'serviceWorker' in navigator&&!offline.installed)) return
    timer=window.setTimeout(async()=>{
      if(loadPreferences().automaticMaintenance&&await runStorageMaintenance()) completed=true
      timer=undefined
      if(completed){
        unwatchSave()
        unwatchUpdate()
        document.removeEventListener('visibilitychange',schedule)
      }
    },3500)
  }
  const unwatchSave=useSaves.subscribe(schedule)
  const unwatchUpdate=useOffline.subscribe(schedule)
  document.addEventListener('visibilitychange',schedule)
  schedule()
}
