import { createRoot } from 'react-dom/client'
import { validateCatalogue } from './data/catalogue'
validateCatalogue()
createRoot(document.getElementById('root')!).render(<main>Farm Village</main>)
