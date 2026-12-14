import { createRoot } from 'react-dom/client'
import { startSaves } from './storage/saves'
import { startOffline } from './storage/pwa'
import { App } from './components/App'
import { validateCatalogue } from './data/catalogue'
import '@fontsource/mali/latin-700.css'
import '@fontsource/mali/thai-700.css'
import '@fontsource/noto-sans-thai/latin-400.css'
import '@fontsource/noto-sans-thai/thai-400.css'
import '@fontsource/noto-sans-thai/latin-600.css'
import '@fontsource/noto-sans-thai/thai-600.css'
import './style.css'

validateCatalogue()
void startSaves().then(()=>{
  startOffline()
  createRoot(document.getElementById('root')!).render(<App />)
})
