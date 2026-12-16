import { useEffect, useRef, useState } from 'react'

type SafariDocument = Document & {
  webkitFullscreenElement?: Element | null
  webkitExitFullscreen?: () => Promise<void> | void
}
type SafariElement = HTMLElement & { webkitRequestFullscreen?: () => Promise<void> | void }
type LockableOrientation = ScreenOrientation & { lock?: (orientation:'landscape') => Promise<void> }

const browser= document as SafariDocument
const fullscreenElement=()=>browser.fullscreenElement ?? browser.webkitFullscreenElement
export const installedWindow=()=>matchMedia('(display-mode: fullscreen), (display-mode: standalone)').matches ||
  (navigator as Navigator & {standalone?:boolean}).standalone===true

export function useGameFullscreen(root:HTMLElement) {
  const [active,setActive]=useState(()=>fullscreenElement()===root)
  const [problem,setProblem]=useState<'unavailable'|'blocked'>()
  const pending=useRef(false)
  const entered=useRef(false)
  const requestLandscape=useRef(false)
  const locked=useRef(false)

  function releaseLandscape(){
    requestLandscape.current=false
    if(locked.current) screen.orientation?.unlock?.()
    locked.current=false
  }

  async function lockLandscape(){
    if(!requestLandscape.current) return
    requestLandscape.current=false
    const orientation=screen.orientation as LockableOrientation|undefined
    try {
      if(!orientation?.lock) return
      await orientation.lock('landscape')
      locked.current=true
    } catch { /* The logical landscape viewport remains available. */ }
  }

  useEffect(()=>{
    const sync=()=>{
      const fullscreen=fullscreenElement()===root
      setActive(fullscreen)
      setProblem(undefined)
      if(fullscreen) void lockLandscape()
      else releaseLandscape()
    }
    document.addEventListener('fullscreenchange',sync)
    document.addEventListener('webkitfullscreenchange',sync)
    return ()=>{
      document.removeEventListener('fullscreenchange',sync)
      document.removeEventListener('webkitfullscreenchange',sync)
    }
  },[root])

  useEffect(()=>{
    if(!problem) return
    const timer=window.setTimeout(()=>setProblem(undefined),6500)
    return ()=>window.clearTimeout(timer)
  },[problem])

  async function enter(fullscreen:boolean,landscape:boolean,manual=false){
    if(pending.current || (!manual && (entered.current || (!fullscreen && !landscape)))) return
    entered.current=true
    requestLandscape.current=landscape
    if(!fullscreen || fullscreenElement()===root || (!manual && installedWindow())){
      void lockLandscape()
      return
    }
    const target=root as SafariElement
    setProblem(undefined)
    pending.current=true
    try {
      if(target.requestFullscreen && browser.fullscreenEnabled!==false) await target.requestFullscreen()
      else if(target.webkitRequestFullscreen) await target.webkitRequestFullscreen()
      else if(manual) setProblem(browser.fullscreenEnabled===false?'blocked':'unavailable')
      if(fullscreenElement()===root) void lockLandscape()
    } catch {
      if(manual) setProblem('blocked')
    } finally { pending.current=false }
  }

  async function toggle(landscape:boolean){
    if(pending.current) return
    if(fullscreenElement()!==root){await enter(true,landscape,true);return}
    try {
      if(browser.fullscreenElement) await browser.exitFullscreen()
      else await browser.webkitExitFullscreen?.()
    } catch { setProblem('blocked') }
  }

  return {active,problem,enter,toggle,releaseLandscape}
}
