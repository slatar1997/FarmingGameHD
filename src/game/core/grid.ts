export type Cell = Readonly<{ x: number; y: number }>
export const tileWidth = 96
export const tileHeight = 48
export const mapSize = 50
export const centerZone = 12
export const zoneOf = ({ x, y }: Cell) => Math.floor(y / 10) * 5 + Math.floor(x / 10)
export const cellKey = ({ x, y }: Cell) => x + ':' + y
export const inMap = ({ x, y }: Cell) => Number.isInteger(x) && Number.isInteger(y) && x >= 0 && y >= 0 && x < mapSize && y < mapSize
export const project = ({ x, y }: Cell): Cell => ({ x: (x - y) * tileWidth / 2, y: (x + y) * tileHeight / 2 })
export const unproject = ({ x, y }: Cell): Cell => ({
  x: Math.floor(x / tileWidth + y / tileHeight + .5),
  y: Math.floor(y / tileHeight - x / tileWidth + .5),
})
export function footprint({ x, y }: Cell, size: number): Cell[] {
  return Array.from({ length: size * size }, (_, i) => ({ x: x + i % size, y: y + Math.floor(i / size) }))
}
export function adjacentZone(zone: number, other: number) {
  return Math.abs(zone % 5 - other % 5) + Math.abs(Math.floor(zone / 5) - Math.floor(other / 5)) === 1
}
