import { naturalTrees, treePresent } from './trees'
import type { QuestSlot } from './generalQuests'
import { buildingIndex, levels, maxLevel, missionIndex, type Counter } from '../../data/catalogue'
import { centerZone, footprint, inMap, zoneOf, type Cell } from './grid'
import { climateXP, type ClimateVersion } from './climate'
import type { CoastState } from './coast'
import { materialTiers, objectLevel, type SharedUpgrade } from './upgrades'
import { starterBuildings } from './starter'

export type Stock = Record<string, number>
export type Plant = { crop: string; planted: number; ready: number; climate?:ClimateVersion; upgrade?:number }
export type Job = { recipe: string; start: number; end: number; climate?:ClimateVersion; upgrade?:number }
export type FarmObject = Cell & {
  id: string
  definition: string
  plant?: Plant
  jobs: Job[]
  queueTier: number
  level?:number
  timberPlanted?:number
  ready?: number
  climate?:ClimateVersion
}
export type Livestock = { id: string; species: string; shelter: string; ready?: number; climate?:ClimateVersion; petFed?: number; petPlayed?:number; bond?:number; giftBond?:number }
export type Order = { lines: Stock; coins: number; xp: number; customer?: string }
export type OrderSlot = { order?: Order; refillAt: number }
export type Mission = 'plant' | 'harvest' | 'feed' | 'egg' | 'sell' | 'order' | 'bakery' | 'bread' | 'expand' | 'warehouse'
export type Stat = Counter|'woodGathered'|'fishCaught'|'sunnyPlant'|'warmHarvest'
export type Game = {
  schemaVersion: 1
  coins: number
  level: number
  xp: number
  stock: Stock
  warehouseTier: number
  materialTier?:number
  saplings?:Stock
  upgrades?:Partial<Record<SharedUpgrade,number>>
  xpRemainder?:number
  objects: FarmObject[]
  herd: Livestock[]
  zones: number[]
  orders: OrderSlot[]
  rng: number
  nextId: number
  missions: Mission[]
  lastTime: number
  stats: Partial<Record<Stat, number>>
  achievements: string[]
  coast?:CoastState
  clearedTrees?:string[]
  quests?:QuestSlot[]
  daily?: { date: string; tasks:string[]; baseline: Partial<Record<Stat, number>>; claimed: string[] }
}

export const warehouseTiers = [80,120,180,250,350,500,650,800,1000]
export const warehouseCosts = [500,1100,2200,4200,8000,13000,18500,27000]
export const warehouseLevels = [1,4,8,13,19,25,35,45]
export const queueCosts = [500,1000,2000]
export const queueLevels = [11,14,17]
export const expansionCosts = [1000,1800,2800,4000,5500,7500,10000,13000,...Array.from({length:16},(_,index)=>14500+1750*index)]
export const expansionLevels = [4,6,8,10,12,14,16,18,...Array.from({length:16},(_,index)=>20+2*index)]

export function createGame(now: number, rng = 375193): Game {
  return {
    schemaVersion: 1, coins: 500, level: 1, xp: 0,
    stock: { wheat: 6, corn: 6, chicken_feed: 2 }, warehouseTier: 0,
    objects: starterBuildings.map(row => ({ ...row, jobs: [], queueTier: 0 })),
    herd: [1,2].map(n => ({ id: 'hen-' + n, species: 'chicken', shelter: 'henhouse' })),
    zones: [centerZone], orders: Array.from({ length: 6 }, () => ({ refillAt: now })),
    rng, nextId: 1, missions: [], lastTime: now, stats: {}, achievements: [],
  }
}
export const quantity = (game: Game, id: string) => game.stock[id] ?? 0
export const materialItem=(id:string)=>id==='wood'
export const stockUsed = (game: Game) => Object.entries(game.stock).reduce((total,[id,n]) => total+(materialItem(id)?0:n),0)
export const materialUsed=(game:Game)=>quantity(game,'wood')
export const materialCapacity=(game:Game)=>materialTiers[game.materialTier??0]
export const freeFor=(game:Game,id:string)=>Math.max(0,materialItem(id)?materialCapacity(game)-materialUsed(game):capacity(game)-stockUsed(game))
export const optionalWood=(game:Game,amount:number)=>freeFor(game,'wood')>=amount?amount:0
export function awardWood(game:Game,amount:number){
  const granted=optionalWood(game,amount)
  if(granted) adjustStock(game,{wood:granted},1)
}
export const missionWood=(id:string)=>id==='expand'?2:id==='warehouse'?1:0
export const achievementWood=(id:string)=>id==='expanded_1'?5:0
export const dailyWood=(id:string)=>id==='crafted'?2:0
export const capacity = (game: Game) => warehouseTiers[game.warehouseTier]
export const xpToNext = (level: number) => levels[level-1].nextXP
export const clock = (game: Game, now: number) => Math.max(game.lastTime, now)
export const hasStock = (game: Game, request: Stock) => Object.entries(request).every(([id, n]) => quantity(game, id) >= n)
export function adjustStock(game: Game, request: Stock, sign: 1 | -1) {
  for (const [id, units] of Object.entries(request)) {
    const n = quantity(game, id) + units*sign
    if (n) game.stock[id] = n
    else delete game.stock[id]
  }
}
export function stat(game: Game, id: Stat, n = 1) {
  game.stats[id] = (game.stats[id] ?? 0) + n
}
export function earn(game: Game, amount: number) {
  game.coins += amount
  stat(game, 'earned', amount)
}
export function spend(game: Game, amount: number) {
  game.coins -= amount
  stat(game, 'spent', amount)
}
export function awardActivityXP(game:Game,...args:Parameters<typeof climateXP>){
  addXP(game,climateXP(...args),args[0]*2)
}
export function addXP(game: Game, amount: number, limit=Infinity) {
  const house=game.objects.find(object=>object.definition==='farmhouse')
  const steps=house?objectLevel(house)-1:0
  const accumulated=(game.xpRemainder??0)+Math.min(amount*steps,(limit-amount)*40)
  game.xp+=amount+Math.floor(accumulated/40)
  if(accumulated) game.xpRemainder=accumulated%40
  while (game.level < maxLevel && game.xp >= xpToNext(game.level)) {
    game.xp -= xpToNext(game.level++)
    earn(game,levels[game.level-1].reward)
    if(game.level%5===0) awardWood(game,2)
  }
  if (game.level === maxLevel) game.xp = 0
}
export function mission(game: Game, id: Mission) {
  if (game.missions.includes(id)) return
  game.missions.push(id)
  const reward=missionIndex[id]
  earn(game,reward.coins)
  awardWood(game,missionWood(id))
  addXP(game,reward.xp)
}
export function obstruction(game: Game, at: Cell, size: number, moving?: string) {
  const area = footprint(at, size)
  if (area.some(cell => !inMap(cell))) return 'bounds'
  if (area.some(cell => !game.zones.includes(zoneOf(cell)))) return 'locked-land'
  const occupied = game.objects.some(object => {
    if (object.id === moving) return false
    const other = buildingIndex[object.definition].size
    return at.x < object.x+other && at.x+size > object.x && at.y < object.y+other && at.y+size > object.y
  })
  if(occupied) return 'occupied'
  if(naturalTrees.some(tree=>treePresent(game,tree.id)&&area.some(cell=>cell.x===tree.x&&cell.y===tree.y)&&
    (!moving||objectAt(game,tree)?.id!==moving))) return 'tree-block'
}
export function objectAt(game: Game, cell: Cell) {
  return game.objects.find(object => {
    const size = buildingIndex[object.definition].size
    return cell.x >= object.x && cell.y >= object.y && cell.x < object.x+size && cell.y < object.y+size
  })
}

export function readySince(game:Game, after:number, now:number) {
  const ready=(when:number|undefined)=>when!==undefined&&when>after&&when<=now
  return game.objects.reduce((total,object)=>total+Number(ready(object.plant?.ready))+Number(ready(object.ready))
    +object.jobs.filter(job=>ready(job.end)).length,0)+game.herd.filter(animal=>ready(animal.ready)).length
}
