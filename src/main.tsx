import { useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { FarmCanvas } from './components/FarmCanvas'
import { buildingIndex, validateCatalogue } from './data/catalogue'
import { cellKey, centerZone } from './game/core/grid'
import { starterBuildings } from './game/core/starter'
import { type FarmMap } from './game/renderer/map'
import './style.css'

validateCatalogue()
const buildings = starterBuildings.map(row => ({ ...row, size: buildingIndex[row.definition].size, sprite: buildingIndex[row.definition].sprite }))
const objects = [...buildings, { id: 'pine', x: 20, y: 22, sprite: 'pine' }, { id: 'tree', x: 28, y: 28, sprite: 'tree' }]
function App() {
  const [selected, select] = useState<typeof buildings[number]>()
  const map = useRef<FarmMap | undefined>(undefined)
  return <main className="game">
    <div className="landscape">
      <FarmCanvas frame={{ zones: [centerZone], objects, selected }} options={{
        mode: () => matchMedia('(orientation: portrait)').matches ? 'blocked' : 'browse',
        select: cell => select(buildings.find(building => cell.x >= building.x && cell.y >= building.y && cell.x < building.x+building.size && cell.y < building.y+building.size)),
        hold: () => {}, sweep: () => {},
      }} controls={value => { map.current = value }} />
      <header className="map-hud"><strong>Farm Village</strong><span data-selection>{selected ? buildingIndex[selected.definition].name[0] : 'Village map'}</span></header>
      <nav className="map-controls" aria-label="Map controls">
        <button onClick={() => map.current?.zoomBy(1.2)} aria-label="Zoom in">+</button>
        <button onClick={() => map.current?.zoomBy(1/1.2)} aria-label="Zoom out">−</button>
        <button onClick={() => map.current?.recenter()}>Center</button>
      </nav>
      <output className="sr-only">{selected && cellKey(selected)}</output>
    </div>
    <section className="rotate"><h1>Turn your device</h1><p>Farm Village is played in landscape.</p></section>
  </main>
}
createRoot(document.getElementById('root')!).render(<App />)
