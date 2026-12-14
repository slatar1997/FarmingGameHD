import { type Cell } from './grid'

export const starterBuildings: Array<Cell & { id: string; definition: string }> = [
  { id: 'home', definition: 'farmhouse', x: 22, y: 21 },
  { id: 'storage', definition: 'warehouse', x: 25, y: 21 },
  { id: 'henhouse', definition: 'coop', x: 27, y: 23 },
  { id: 'starter-mill', definition: 'feed', x: 21, y: 26 },
  ...Array.from({ length: 6 }, (_, i) => ({ id: 'plot-' + (i+1), definition: 'plot', x: 24+i%3, y: 25+Math.floor(i/3) })),
]
