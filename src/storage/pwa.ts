import { registerSW } from 'virtual:pwa-register'
import { create } from 'zustand'
import { flushSave, useSaves } from './saves'
export const useOffline=create<{ ready:boolean; update:boolean; error:boolean }>(()=>({ready:false,update:false,error:false}))
let install: ((reload?:boolean)=>Promise<void>) | undefined
export function startOffline(){
  install=registerSW({
    immediate:true,
    onOfflineReady:()=>useOffline.setState({ready:true}),
    onNeedRefresh:()=>useOffline.setState({update:true}),
    onRegisterError:()=>useOffline.setState({error:true}),
    onRegisteredSW:(_,registration)=>{
      if(registration?.active && navigator.serviceWorker.controller) useOffline.setState({ready:true})
    },
  })
}
export async function applyUpdate(){
  if(useSaves.getState().status==='read-only' || !await flushSave()) return false
  await install?.(true)
  return true
}
