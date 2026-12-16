import { createRoot } from 'react-dom/client'
import { startSaves, useSaves } from './storage/saves'
import { readUpdateReceipt, startOffline, verifyUpdate } from './storage/pwa'
import { loadPreferences } from './storage/preferences'
import { tr } from './components/labels'
import { App } from './components/App'
import { validateCatalogue } from './data/catalogue'
import '@fontsource/mali/latin-700.css'
import '@fontsource/mali/thai-700.css'
import '@fontsource/noto-sans-thai/latin-400.css'
import '@fontsource/noto-sans-thai/thai-400.css'
import '@fontsource/noto-sans-thai/latin-600.css'
import '@fontsource/noto-sans-thai/thai-600.css'
import './style.css'

function Session(){
  const active=useSaves(state=>state.index?.active)
  return <App key={active}/>
}

validateCatalogue()
const receipt=readUpdateReceipt()
const root=createRoot(document.getElementById('root')!)
root.render(<main className="boot-status" role="status">
  {receipt?tr(loadPreferences().lang,'Restoring game session…','กำลังกู้คืนฟาร์ม…'):
    tr(loadPreferences().lang,'Loading saved farm…','กำลังโหลดฟาร์ม…')}
</main>)
void startSaves().then(()=>{
  startOffline()
  verifyUpdate(receipt)
  root.render(<Session />)
})
