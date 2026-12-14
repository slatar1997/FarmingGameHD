import { registerSW } from 'virtual:pwa-register'
import { create } from 'zustand'
import { useFarm } from '../store/farm'
import { flushSave, useSaves } from './saves'

export const useOffline=create<{ ready:boolean; update:boolean; error:boolean }>(()=>({ready:false,update:false,error:false}))
let workerRegistration:ServiceWorkerRegistration|undefined
let applying=false
export function startOffline(){
  registerSW({
    immediate:true,
    onOfflineReady:()=>useOffline.setState({ready:true}),
    onNeedRefresh:()=>useOffline.setState({update:true}),
    onRegisterError:()=>useOffline.setState({error:true}),
    onRegisteredSW:(_,registration)=>{
      workerRegistration=registration
      if(registration?.active && navigator.serviceWorker.controller) useOffline.setState({ready:true})
    },
  })
}
function activate(worker:ServiceWorker):Promise<boolean>{
  return new Promise(resolve=>{
    const timeout=window.setTimeout(()=>finish(false),10000)
    function finish(ok:boolean){
      clearTimeout(timeout)
      worker.removeEventListener('statechange',changed)
      resolve(ok)
    }
    function changed(){
      if(worker.state==='activated') finish(true)
      else if(worker.state==='redundant') finish(false)
    }
    worker.addEventListener('statechange',changed)
    worker.postMessage({type:'SKIP_WAITING'})
    changed()
  })
}
export async function applyUpdate(){
  const worker=workerRegistration?.waiting
  if(applying||!worker||!useFarm.getState().writable) return false
  applying=true
  const saved=flushSave()
  useFarm.setState({writable:false})
  if(await saved&&await activate(worker)){
    location.reload()
    return true
  }
  applying=false
  useFarm.setState({writable:useSaves.getState().status!=='read-only'})
  return false
}
