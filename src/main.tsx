import { useEffect } from 'react'
import { createRoot } from 'react-dom/client'
import { finishSaveStartup, startSaves, useSaves } from './storage/saves'
import { readUpdateReceipt, startOffline, verifyUpdate } from './storage/pwa'
import { startStorageCare } from './storage/maintenance'
import { loadPreferences } from './storage/preferences'
import { tr } from './components/labels'
import { useGameFullscreen } from './components/useGameFullscreen'
import { SaveRecovery } from './components/SaveRecovery'
import { App } from './components/App'
import { validateCatalogue } from './data/catalogue'
import '@fontsource/mali/latin-700.css'
import '@fontsource/mali/thai-700.css'
import '@fontsource/noto-sans-thai/latin-400.css'
import '@fontsource/noto-sans-thai/thai-400.css'
import '@fontsource/noto-sans-thai/latin-600.css'
import '@fontsource/noto-sans-thai/thai-600.css'
import './style.css'

const host=document.getElementById('root')!
function Session(){
  const fullscreen=useGameFullscreen(host)
  const active=useSaves(state=>state.index?.active)
  const hydrated=useSaves(state=>state.hydrated)
  const status=useSaves(state=>state.status)
  useEffect(()=>{
    finishSaveStartup()
    if(!receipt) return
    const verify=()=>{
      const {status}=useSaves.getState()
      if(status==='validating'||status==='read-only') return false
      verifyUpdate(receipt)
      return true
    }
    if(verify()) return
    const unsubscribe=useSaves.subscribe(()=>{if(verify()) unsubscribe()})
    return unsubscribe
  },[])
  if(!hydrated&&status==='validating') return <main className="boot-status" role="status">
    {tr(loadPreferences().lang,'Loading saved farm…','กำลังโหลดฟาร์ม…')}
  </main>
  return hydrated?<App key={active} fullscreen={fullscreen}/>:<SaveRecovery/>
}

validateCatalogue()
const receipt=readUpdateReceipt()
const root=createRoot(host)
root.render(<main className="boot-status" role="status">
  {receipt?tr(loadPreferences().lang,'Restoring game session…','กำลังกู้คืนฟาร์ม…'):
    tr(loadPreferences().lang,'Loading saved farm…','กำลังโหลดฟาร์ม…')}
</main>)
void startSaves(receipt?.save).then(()=>{
  startOffline()
  startStorageCare()
  root.render(<Session />)
})
