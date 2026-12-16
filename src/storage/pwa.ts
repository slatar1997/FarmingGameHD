import { create } from 'zustand'
import { lockSavedSession, releaseSave, useSaves } from './saves'

type Build = {version:string;id:string}
declare const __FARM_BUILD__:Build
export const runningBuild=__FARM_BUILD__
type UpdateStatus='idle'|'checking'|'latest'|'available'|'saving'|'downloading'|'applying'|'restoring'|'complete'|'failed'|'offline'|'unpublished'
type Issue='metadata'|'worker'|'activation'|'save'|'reload'|'session'|'unsupported'
export const useOffline=create<{
  ready:boolean;error:boolean;status:UpdateStatus;issue?:Issue;available?:Build;waiting?:Build;installed?:Build
}>(()=>({ready:false,error:false,status:'idle'}))
type Receipt={build:string;save:string}
const receiptKey='farm-village/update'
let registration:Promise<ServiceWorkerRegistration>|undefined
let requested=false
let checking:Promise<void>|undefined
let showCheckResult=false
let automaticChecksStarted=false
let automaticCheckTimer:number|undefined
let lastCheck=0
const updateInterval=300_000

function scheduleUpdateCheck(){
  if(document.hidden||!navigator.onLine||automaticCheckTimer!==undefined||requested) return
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

async function publishedBuild(){
  const url=new URL(import.meta.env.BASE_URL+'version.json',location.origin)
  // A distinct URL defeats stale HTTP responses. The SW intentionally excludes this file.
  url.searchParams.set('check',crypto.randomUUID())
  const controller=new AbortController()
  const timeout=window.setTimeout(()=>controller.abort(),12000)
  try {
    const response=await fetch(url,{cache:'no-store',signal:controller.signal})
    if(response.status===404) return undefined
    if(!response.ok) throw Error('Could not read published version')
    const build=buildRecord(await response.json())
    if(!build) throw Error('Invalid published version metadata')
    return build
  } finally {window.clearTimeout(timeout)}
}

function updateState(status:UpdateStatus,issue?:Issue){
  useOffline.setState({status,issue})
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
  if(requested) return
  if(!automatic){
    showCheckResult=true
    updateState('checking')
  }
  if(checking) return checking
  lastCheck=Date.now()
  checking=publishedBuild().then(build=>{
    if(requested) return
    const available=build&&isNewerBuild(build)?build:undefined
    useOffline.setState(state=>({available:available?.id===state.available?.id?state.available:available}))
    if(showCheckResult) updateState(!build?'unpublished':available?'available':'latest')
  }).catch(()=>{
    if(showCheckResult&&!requested){
      useOffline.setState({available:undefined})
      updateState(navigator.onLine?'failed':'offline','metadata')
    }
  }).finally(()=>{
    checking=undefined
    showCheckResult=false
  })
  return checking
}

function waitForWorker(reg:ServiceWorkerRegistration,build:Build){
  return new Promise<ServiceWorker|undefined>((resolve,reject)=>{
    let settled=false
    let running=false
    let checked:ServiceWorker|null|undefined
    const interval=window.setInterval(()=>void inspect(),200)
    const timeout=window.setTimeout(()=>finish(undefined,true),45_000)
    const refreshInterval=window.setInterval(refresh,3000)
    let refreshing=false
    function refresh(){
      if(settled||refreshing||reg.installing) return
      refreshing=true
      void reg.update().catch(()=>finish(undefined,true)).finally(()=>{refreshing=false})
    }
    let installing:ServiceWorker|null=null
    function installingChanged(){
      if(installing?.state==='redundant') finish(undefined,true)
      else void inspect()
    }
    function found(){
      installing?.removeEventListener('statechange',installingChanged)
      installing=reg.installing
      installing?.addEventListener('statechange',installingChanged)
    }
    reg.addEventListener('updatefound',found)
    found()
    function finish(worker?:ServiceWorker,failed=false){
      if(settled) return
      settled=true
      clearInterval(interval)
      clearInterval(refreshInterval)
      clearTimeout(timeout)
      reg.removeEventListener('updatefound',found)
      installing?.removeEventListener('statechange',installingChanged)
      if(failed) reject(Error('Worker install did not finish'))
      else resolve(worker)
    }
    async function inspect(){
      if(settled||running) return
      const worker=reg.waiting??navigator.serviceWorker.controller
      if(!worker||worker===checked) return
      running=true
      const current=await identify(worker)
      running=false
      if(current) checked=worker
      if(current?.id===build.id&&(worker===reg.waiting||worker===navigator.serviceWorker.controller)) finish(worker)
    }
    void inspect()
    refresh()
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
  if(requested||!expected) return
  if(!registration) startOffline()
  if(!registration){updateState('failed','unsupported');return}
  requested=true
  let locked=false
  let issue:Issue='save'
  try{
    updateState('saving')
    const active=await lockSavedSession()
    if(!active) throw Error('Save or backup not durable')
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
    useOffline.setState({available:latest})
    issue='worker'
    updateState('downloading')
    const reg=await registration
    const worker=await waitForWorker(reg,latest)
    if(!worker) throw Error('Published build not ready')
    useOffline.setState({waiting:worker===reg.waiting?latest:undefined})
    issue='reload'
    const receipt:Receipt={build:latest.id,save:active}
    sessionStorage.setItem(receiptKey,JSON.stringify(receipt))
    issue='activation'
    updateState('applying')
    await activate(worker)
    issue='reload'
    location.reload()
  }catch{
    try{sessionStorage.removeItem(receiptKey)}catch{ /* Session storage is unavailable. */ }
    if(locked) releaseSave()
    updateState(!navigator.onLine&&issue!=='save'?'offline':'failed',issue)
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
  else updateState('complete')
}
