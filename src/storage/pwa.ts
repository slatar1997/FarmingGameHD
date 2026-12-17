import { create } from 'zustand'
import { confirmUpdateCheckpoint, lockSavedSession, releaseSave, useSaves } from './saves'

type Build = {version:string;id:string}
declare const __FARM_BUILD__:Build
export const runningBuild=__FARM_BUILD__
type UpdateStatus='idle'|'checking'|'latest'|'available'|'saving'|'downloading'|'applying'|'restoring'|'complete'|'failed'|'offline'|'unpublished'
type DownloadFailure={build:string;path:string;status?:number}
let downloadFailure:DownloadFailure|undefined

type Issue='metadata'|'worker'|'activation'|'save'|'reload'|'session'|'unsupported'
export const useOffline=create<{
  ready:boolean;error:boolean;status:UpdateStatus;issue?:Issue;downloadFailure?:DownloadFailure;httpStatus?:number;available?:Build;waiting?:Build;installed?:Build
}>(()=>({ready:false,error:false,status:'idle'}))
type Receipt={build:string;save:string;checkpoint?:string}
const receiptKey='farm-village/update'
let registration:Promise<ServiceWorkerRegistration>|undefined
let requested=false
let maintaining=false
let checking:Promise<void>|undefined
let showCheckResult=false
let automaticChecksStarted=false
let automaticCheckTimer:number|undefined
let lastCheck=0
const updateInterval=300_000

function scheduleUpdateCheck(){
  if(document.hidden||!navigator.onLine||automaticCheckTimer!==undefined||requested||maintaining) return
  automaticCheckTimer=window.setTimeout(()=>{
    automaticCheckTimer=undefined
    if(!document.hidden&&navigator.onLine) void checkForUpdates(true)
  },Math.max(100,Math.min(1000,1000-(Date.now()-lastCheck))))
}

function startAutomaticChecks(){
  if(automaticChecksStarted) return
  automaticChecksStarted=true
  window.setInterval(scheduleUpdateCheck,updateInterval)
  window.addEventListener('online',scheduleUpdateCheck)
  document.addEventListener('visibilitychange',scheduleUpdateCheck)
  scheduleUpdateCheck()
}

function buildRecord(value:unknown):Build|undefined{
  if(!value||typeof value!=='object') return
  const {id,version}=value as Build
  if(typeof id==='string'&&/^[\w.-]{1,80}$/.test(id)&&typeof version==='string'&&/^\d+\.\d+\.\d+[-+.\w]*$/.test(version))
    return {version,id}
}

function identify(worker:ServiceWorker|null|undefined):Promise<Build|undefined>{
  return new Promise(resolve=>{
    if(!worker){resolve(undefined);return}
    const channel=new MessageChannel()
    const timer=window.setTimeout(()=>finish(),1800)
    function finish(value?:Build){
      clearTimeout(timer)
      channel.port1.close()
      resolve(value)
    }
    channel.port1.onmessage=event=>finish(buildRecord(event.data))
    try{worker.postMessage({type:'FARM_BUILD'},[channel.port2])}catch{finish()}
  })
}

async function showWorkers(reg:ServiceWorkerRegistration){
  const active=navigator.serviceWorker.controller
  const waiting=reg.waiting
  const [installed,pending]=await Promise.all([identify(active),identify(waiting)])
  if(active===navigator.serviceWorker.controller&&waiting===reg.waiting)
    useOffline.setState({installed,waiting:pending,ready:!!active})
}

export function startOffline(){
  if(registration||!import.meta.env.PROD||!('serviceWorker' in navigator)) return
  registration=navigator.serviceWorker.register(import.meta.env.BASE_URL+'sw.js',{updateViaCache:'none'})
  void registration.then(reg=>{
    const show=()=>{void showWorkers(reg)}
    navigator.serviceWorker.addEventListener('controllerchange',show)
    navigator.serviceWorker.addEventListener('message',event=>{
      const data=event.data
      const source=event.source
      if(!(source instanceof ServiceWorker)||source.scriptURL!==new URL('sw.js',reg.scope).href) return
      if(data?.type==='FARM_INSTALL_ERROR'&&typeof data.build==='string'&&typeof data.path==='string'&&
        data.path.startsWith(import.meta.env.BASE_URL)&&data.path.length<240){
        downloadFailure={build:data.build,path:data.path,status:Number.isInteger(data.status)?data.status:undefined}
      }
    })
    reg.addEventListener('updatefound',()=>{
      reg.installing?.addEventListener('statechange',()=>{
        show()
        if(reg.waiting) scheduleUpdateCheck()
      })
    })
    show()
    startAutomaticChecks()
  }).catch(()=>{
    registration=undefined
    useOffline.setState({error:true})
  })
}

class UpdateHttpError extends Error {
  constructor(readonly status:number){super('Published metadata request failed')}
}

async function publishedBuild(){
  const url=new URL(import.meta.env.BASE_URL+'version.json',location.origin)
  // A distinct URL defeats stale HTTP responses. The SW intentionally excludes this file.
  url.searchParams.set('check',crypto.randomUUID())
  const controller=new AbortController()
  const timeout=window.setTimeout(()=>controller.abort(),12000)
  try {
    const response=await fetch(url,{cache:'no-store',signal:controller.signal})
    if(response.status===404) return undefined
    if(!response.ok) throw new UpdateHttpError(response.status)
    const build=buildRecord(await response.json())
    if(!build) throw Error('Invalid published version metadata')
    return build
  } finally {window.clearTimeout(timeout)}
}

async function diagnoseDownload(build:Build){
  const failure=downloadFailure?.build===build.id?downloadFailure:undefined
  if(failure?.status) return failure
  // Integrity-protected fetches can reject before exposing the HTTP response.
  // A single HEAD on the reported URL reveals a missing asset without retrying its body.
  const path=failure?.path??import.meta.env.BASE_URL+'sw.js'
  const url=new URL(path,location.origin)
  url.searchParams.set('diagnose',crypto.randomUUID())
  const controller=new AbortController()
  const timeout=window.setTimeout(()=>controller.abort(),4000)
  try{
    const response=await fetch(url,{method:'HEAD',cache:'no-store',signal:controller.signal})
    if(!response.ok) return {build:build.id,path,status:response.status}
  }catch{ /* Keep the installation error when the diagnostic has no HTTP response. */ }
  finally{window.clearTimeout(timeout)}
  return failure
}

function updateState(status:UpdateStatus,issue?:Issue,detail?:DownloadFailure,httpStatus?:number){
  useOffline.setState({status,issue,downloadFailure:detail,httpStatus})
}

function isNewerBuild(build:Build){
  if(build.id===runningBuild.id) return false
  const timestamp=(id:string)=>{
    const match=/^([a-z0-9]+)-[a-f0-9]{8}$/.exec(id)
    return match?Number.parseInt(match[1],36):undefined
  }
  const current=timestamp(runningBuild.id), published=timestamp(build.id)
  return published===undefined||current===undefined||published>=current
}

export function checkForUpdates(automatic=false){
  if(requested||maintaining) return
  if(!automatic){
    showCheckResult=true
    updateState('checking')
  }
  if(checking) return checking
  lastCheck=Date.now()
  checking=(async()=>{
    let build:Build|undefined
    let issue:Issue='metadata'
    try {
      build=await publishedBuild()
      if(requested) return
      if(build&&isNewerBuild(build)){
        issue='worker'
        const reg=await registration
        if(!reg) throw Error('Service worker is unavailable')
        // A version announcement may reach a CDN edge before its worker and cache.
        // Only offer the exact build after the browser finished installing it.
        const worker=await waitForWorker(reg,build)
        if(requested) return
        useOffline.setState(state=>({
          available:state.available?.id===build!.id?state.available:build,
          waiting:worker===reg.waiting?build:undefined,
        }))
        if(showCheckResult) updateState('available')
      }else{
        useOffline.setState({available:undefined})
        if(showCheckResult) updateState(build?'latest':'unpublished')
      }
    }catch(error){
      if(requested) return
      useOffline.setState({available:undefined})
      if(showCheckResult){
        const detail=issue==='worker'&&build&&navigator.onLine?await diagnoseDownload(build):undefined
        if(!requested) updateState(navigator.onLine?'failed':'offline',issue,detail,error instanceof UpdateHttpError?error.status:undefined)
      }
    }
  })().finally(()=>{
    checking=undefined
    showCheckResult=false
  })
  return checking
}

function waitForWorker(reg:ServiceWorkerRegistration,build:Build){
  return new Promise<ServiceWorker>((resolve,reject)=>{
    const interval=window.setInterval(()=>void inspect(),300)
    const timeout=window.setTimeout(()=>finish(),45_000)
    const maxAttempts=3
    let settled=false
    let inspecting=false
    let refreshing=false
    let attempts=0
    let retryAt=Date.now()
    let checked:ServiceWorker|null|undefined

    function finish(worker?:ServiceWorker){
      if(settled) return
      settled=true
      clearInterval(interval)
      clearTimeout(timeout)
      if(worker) resolve(worker)
      else reject(Error('Worker install did not finish'))
    }

    async function inspect(){
      if(settled||inspecting) return
      const worker=reg.waiting??navigator.serviceWorker.controller
      if(worker&&worker!==checked){
        inspecting=true
        const current=await identify(worker)
        inspecting=false
        if(settled) return
        if(current) checked=worker
        if(current?.id===build.id&&current.version===build.version&&
          (worker===reg.waiting||worker===navigator.serviceWorker.controller)){
          finish(worker)
          return
        }
      }
      if(reg.installing||refreshing||Date.now()<retryAt) return
      if(attempts>=maxAttempts){finish();return}
      refreshing=true
      attempts++
      try{await reg.update()}catch{ /* Retry a transient update check failure. */ }
      finally{
        refreshing=false
        // The browser may report updatefound after resolving the update request.
        retryAt=Date.now()+attempts*1200
      }
    }
    void inspect()
  })
}

function activate(worker:ServiceWorker){
  if(navigator.serviceWorker.controller===worker) return Promise.resolve()
  return new Promise<void>((resolve,reject)=>{
    const timer=window.setTimeout(()=>finish(false),12000)
    function finish(ok:boolean){
      clearTimeout(timer)
      navigator.serviceWorker.removeEventListener('controllerchange',check)
      worker.removeEventListener('statechange',check)
      if(ok) resolve()
      else reject(Error('Controller did not switch'))
    }
    function check(){
      if(navigator.serviceWorker.controller===worker) finish(true)
      else if(worker.state==='redundant') finish(false)
    }
    navigator.serviceWorker.addEventListener('controllerchange',check)
    worker.addEventListener('statechange',check)
    try{worker.postMessage({type:'SKIP_WAITING'});check()}catch{finish(false)}
  })
}

export async function applyUpdate(){
  const expected=useOffline.getState().available
  if(requested||maintaining||!expected) return
  if(!registration) startOffline()
  if(!registration){updateState('failed','unsupported');return}
  requested=true
  let locked=false
  let issue:Issue='save'
  let target=expected
  try{
    updateState('saving')
    const saved=await lockSavedSession()
    if(!saved) throw Error('Save or backup not durable')
    locked=true
    issue='metadata'
    updateState('checking')
    await checking
    const latest=await publishedBuild()
    if(!latest||!isNewerBuild(latest)){
      useOffline.setState({available:undefined})
      updateState(latest?'latest':'unpublished')
      releaseSave()
      requested=false
      return
    }
    target=latest
    issue='worker'
    updateState('downloading')
    const reg=await registration
    const worker=await waitForWorker(reg,latest)
    useOffline.setState({available:latest,waiting:worker===reg.waiting?latest:undefined})
    issue='reload'
    const receipt:Receipt={build:latest.id,save:saved.active,checkpoint:saved.checkpoint}
    sessionStorage.setItem(receiptKey,JSON.stringify(receipt))
    issue='activation'
    updateState('applying')
    await activate(worker)
    issue='reload'
    location.reload()
  }catch(error){
    try{sessionStorage.removeItem(receiptKey)}catch{ /* Session storage is unavailable. */ }
    if(locked) releaseSave()
    const detail=issue==='worker'&&navigator.onLine?await diagnoseDownload(target):undefined
    updateState(!navigator.onLine&&issue!=='save'?'offline':'failed',issue,
      detail,error instanceof UpdateHttpError?error.status:undefined)
    requested=false
    return
  }
}

export function readUpdateReceipt():Receipt|undefined{
  try{
    const stored=sessionStorage.getItem(receiptKey)
    if(!stored) return
    const value=JSON.parse(stored) as Receipt
    if(typeof value?.build==='string'&&typeof value?.save==='string'){
      updateState('restoring')
      return value
    }
  }catch{ /* Normal startup remains available. */ }
}

export function dismissUpdateReceipt(){
  try{sessionStorage.removeItem(receiptKey)}catch{ /* The validated farm remains playable. */ }
}

export function verifyUpdate(receipt:Receipt|undefined){
  if(!receipt) return
  const {index,status,hydrated}=useSaves.getState()
  // Keep the expected identity across retries when hydration never verified it.
  if(hydrated&&index?.active===receipt.save) dismissUpdateReceipt()
  if(runningBuild.id!==receipt.build) updateState('failed','reload')
  else if(index?.active!==receipt.save||status!=='ready') updateState('failed','session')
  else{
    const checkpoint=receipt.checkpoint
    if(typeof checkpoint==='string') queueMicrotask(()=>void confirmUpdateCheckpoint(checkpoint,receipt.save))
    updateState('complete')
  }
}

export async function withOfflineMaintenance<T>(run:()=>Promise<T>){
  const reg=await registration?.catch(()=>undefined)
  if(requested||checking||maintaining||readPendingReceipt()||reg?.installing||reg?.waiting) return
  maintaining=true
  try{return await run()}
  finally{maintaining=false}
}

export async function cleanVerifiedCaches(){
  const offline=useOffline.getState()
  const controller=navigator.serviceWorker?.controller
  if(!controller||offline.installed?.id!==runningBuild.id||offline.waiting||requested||checking||readPendingReceipt()) return 0
  return new Promise<number>(resolve=>{
    const channel=new MessageChannel()
    const finish=(count=0)=>{
      clearTimeout(timeout)
      channel.port1.close()
      resolve(count)
    }
    const timeout=window.setTimeout(finish,2500)
    channel.port1.onmessage=event=>finish(Number.isSafeInteger(event.data)?event.data:0)
    try{controller.postMessage({type:'FARM_CLEAN_CACHES',build:runningBuild.id},[channel.port2])}catch{finish()}
  })
}

function readPendingReceipt(){
  try{return !!sessionStorage.getItem(receiptKey)}catch{return true}
}
