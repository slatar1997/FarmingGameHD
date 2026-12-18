import { individualKinds, machineQueueCapacity, sharedUpgradeIds, speedDuration } from '../game/core/upgrades'
import { treeById } from '../game/core/trees'
import { questTemplates, type QuestKind } from '../game/core/generalQuests'
import { climateReady, legacySeasonLength } from '../game/core/climate'
import { recipeReady } from '../game/core/production'
import { achievementIndex, animalIndex, buildingIndex, coast, cropIndex, customerIndex, dailyIndex, goodIndex, maxLevel, missionIndex, orchardIndex, petIndex, previousXPToNext, recipeIndex, timberIndex } from '../data/catalogue'
import { adjacentZone, cellKey, centerZone, footprint, inMap, zoneOf } from '../game/core/grid'
import { capacity, stockUsed, warehouseTiers, type Game } from '../game/core/state'
import { validCoast } from './coast'
import { reward } from '../game/core/orders'

export type SaveError = 'invalid' | 'version'
export type CheckedSave = { game: Game } | { error: SaveError }
const dictionary = (value: unknown): value is Record<string,unknown> => !!value && typeof value==='object' && !Array.isArray(value)
const int = (value: unknown,min=0,max=Number.MAX_SAFE_INTEGER): value is number =>
  typeof value==='number' && Number.isSafeInteger(value) && value>=min && value<=max
const id = (value:unknown):value is string => typeof value==='string' && /^[a-z0-9][a-z0-9_-]{0,63}$/.test(value)
const unique = (items:unknown[]) => items.length===new Set(items).size

export function checkSave(value:unknown):CheckedSave {
  const invalid={error:'invalid'} as const
  if(!dictionary(value)) return invalid
  if(value.schemaVersion!==1) return int(value.schemaVersion,1)?{error:'version'}:invalid
  if(!int(value.level,1,maxLevel) || !int(value.xp,0,previousXPToNext(value.level)-1) || !int(value.coins) || !int(value.lastTime,0,8.64e15)
    || !int(value.rng,0,0xffffffff) || !int(value.nextId,1) || !int(value.warehouseTier,0,warehouseTiers.length-1)) return invalid
  if(value.materialTier!==undefined&&!int(value.materialTier,0,4)||
    value.xpRemainder!==undefined&&!int(value.xpRemainder,0,39)) return invalid
  if(value.upgrades!==undefined&&(!dictionary(value.upgrades)||!Object.entries(value.upgrades).every(([key,n])=>
    sharedUpgradeIds.some(id=>id===key)&&int(n,1,5)))) return invalid
  if(value.saplings!==undefined&&(!dictionary(value.saplings)||!Object.entries(value.saplings).every(([key,n])=>!!timberIndex[key]&&int(n,1,1000)))) return invalid
  const shopLevel=dictionary(value.upgrades)&&int(value.upgrades.shop,1,5)?value.upgrades.shop:1
  if(!validCoast(value.coast,value.level,value.lastTime,value.nextId,shopLevel)) return invalid
  if(!dictionary(value.stock) || !Object.entries(value.stock).every(([key,n])=>Object.hasOwn(goodIndex,key)&&int(n,1,1000))) return invalid
  const stats=['planted','harvested','fed','collected','crafted','orders','sold','earned','spent','decorated','expanded','woodGathered','fishCaught','sunnyPlant','warmHarvest']
  const validStats=(record:unknown)=>dictionary(record)&&Object.entries(record).every(([key,n])=>stats.includes(key)&&int(n))
  if(!validStats(value.stats)) return invalid
  if(value.clearedTrees!==undefined&&(!Array.isArray(value.clearedTrees)||!unique(value.clearedTrees)||
    !value.clearedTrees.every(key=>id(key)&&treeById(key)))) return invalid
  if(value.quests!==undefined){
    if(!Array.isArray(value.quests)||value.quests.length!==3) return invalid
    for(const slot of value.quests){
      if(!dictionary(slot)||!int(slot.revision,1)||!int(slot.availableAt,0,value.lastTime+120_000)) return invalid
      const goal=slot.goal
      if(goal!==undefined&&(!dictionary(goal)||typeof goal.kind!=='string'||!Object.hasOwn(questTemplates,goal.kind)||
        !int(goal.level,1,value.level)||!int(goal.baseline,0,(value.stats as Record<QuestKind,number>)[goal.kind as QuestKind]??0))) return invalid
    }
  }
  if(value.daily!==undefined){
    const daily=value.daily
    if(!dictionary(daily)||typeof daily.date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(daily.date)
      ||!Array.isArray(daily.tasks)||daily.tasks.length!==3||!unique(daily.tasks)||!daily.tasks.every(key=>id(key)&&Object.hasOwn(dailyIndex,key))
      ||!Array.isArray(daily.claimed)||!unique(daily.claimed)||!daily.claimed.every(key=>Array.isArray(daily.tasks)&&daily.tasks.includes(key))
      ||!validStats(daily.baseline)) return invalid
    for(const [key,count] of Object.entries(daily.baseline as Record<string,number>)){
      if(count>((value.stats as Record<string,number>)[key]??0)) return invalid
    }
  }
  if(!Array.isArray(value.zones) || !value.zones.length || value.zones.length>25 || value.zones[0]!==centerZone || !unique(value.zones)
    || !value.zones.every((zone:unknown,i)=>int(zone,0,24)&&(i===0|| (value.zones as number[]).slice(0,i).some(other=>adjacentZone(zone,other))))) return invalid
  if(!Array.isArray(value.missions)||!unique(value.missions)||!value.missions.every(mission=>id(mission)&&Object.hasOwn(missionIndex,mission))
    || !Array.isArray(value.achievements)||!unique(value.achievements)||!value.achievements.every(key=>id(key)&&Object.hasOwn(achievementIndex,key))) return invalid
  if(!Array.isArray(value.objects)||value.objects.length<1||value.objects.length>2500||!Array.isArray(value.herd)||value.herd.length>10000
    ||!Array.isArray(value.orders)||value.orders.length!==6) return invalid
  const shelterLimits=new Map<string,number>()
  const occupied=new Set<string>()
  const definitions=new Map<string,string>()
  for(const object of value.objects){
    if(!dictionary(object)||!id(object.id)||definitions.has(object.id)||!id(object.definition)||!Object.hasOwn(buildingIndex,object.definition)
      ||!int(object.x,0,49)||!int(object.y,0,49)||!int(object.queueTier,0,3)||!Array.isArray(object.jobs)) return invalid
    const row=buildingIndex[object.definition]
    if(object.level!==undefined&&(!individualKinds.has(row.kind)||!int(object.level,1,5))) return invalid
    if(object.jobs.length>machineQueueCapacity(int(object.level,1,5)?object.level:1,object.queueTier)) return invalid
    if(row.kind.endsWith('shelter')) shelterLimits.set(object.id,3+(int(object.level,1,5)?object.level:1))
    definitions.set(object.id,row.id)
    for(const cell of footprint({x:object.x,y:object.y},row.size)){
      const key=cellKey(cell)
      if(!inMap(cell)||!(value.zones as number[]).includes(zoneOf(cell))||occupied.has(key)) return invalid
      occupied.add(key)
    }
    if(object.plant!==undefined){
      const plant=object.plant
      if(row.kind!=='plot'||!dictionary(plant)||!id(plant.crop)||!Object.hasOwn(cropIndex,plant.crop)||!int(plant.planted,0,value.lastTime)
        ||!int(plant.ready)||(plant.climate!==undefined&&plant.climate!==1)) return invalid
      if(plant.upgrade!==undefined&&(plant.climate!==1||!int(plant.upgrade,1,5))) return invalid
      const base=speedDuration(cropIndex[plant.crop].seconds*1000,int(plant.upgrade,1,5)?plant.upgrade:1)
      if(plant.climate===1){
        if(plant.ready!==climateReady(plant.planted,base,'crop')&&
          plant.ready!==climateReady(plant.planted,base,'crop',legacySeasonLength)) return invalid
      }else if(plant.ready!==plant.planted+base) return invalid
    }
    const timber=timberIndex[row.id]
    if(timber){
      if(!int(object.timberPlanted,0,value.lastTime)||object.ready!==object.timberPlanted+timber.minutes*60_000||
        object.climate!==undefined||object.jobs.length||object.queueTier) return invalid
    }else if(object.timberPlanted!==undefined||
      (orchardIndex[row.id]?!int(object.ready)||(object.climate!==undefined&&object.climate!==1):object.ready!==undefined||object.climate!==undefined)) return invalid
    let previous=0
    for(const job of object.jobs){
      if(!dictionary(job)||!id(job.recipe)||!Object.hasOwn(recipeIndex,job.recipe)||!int(job.start,previous)||!int(job.end,job.start+1)) return invalid
      const recipe=recipeIndex[job.recipe]
      if(recipe.building!==row.id||(job.climate!==undefined&&job.climate!==1)) return invalid
      if(job.upgrade!==undefined&&(job.climate!==1||!int(job.upgrade,1,5))) return invalid
      const upgrade=int(job.upgrade,1,5)?job.upgrade:1
      if(job.climate===1){
        if(job.end!==recipeReady(recipe,job.start,undefined,upgrade)&&job.end!==recipeReady(recipe,job.start,legacySeasonLength,upgrade)) return invalid
      }else if(job.end!==job.start+recipe.seconds*1000) return invalid
      previous=job.end
    }
  }
  if(![...definitions.values()].includes('warehouse')||![...definitions.values()].includes('farmhouse')) return invalid
  const herdIds=new Set<string>()
  const counts=new Map<string,number>()
  for(const animal of value.herd){
    if(!dictionary(animal)||!id(animal.id)||(herdIds.has(animal.id)||definitions.has(animal.id))||!id(animal.species)||(!Object.hasOwn(animalIndex,animal.species)&&!Object.hasOwn(petIndex,animal.species))
      ||!id(animal.shelter)||definitions.get(animal.shelter)!==(animalIndex[animal.species]?.shelter??'pet_shelter')
      ||(animal.ready!==undefined&&!int(animal.ready))||(animal.petFed!==undefined&&!int(animal.petFed,0,value.lastTime))) return invalid
    if(animal.climate!==undefined&&(animal.climate!==1||animal.ready===undefined||!animalIndex[animal.species])) return invalid
    if(animal.petPlayed!==undefined || animal.bond!==undefined || animal.giftBond!==undefined){
      if(!petIndex[animal.species] || (animal.petPlayed!==undefined&&!int(animal.petPlayed,0,value.lastTime)) ||
        !int(animal.bond??0) || !int(animal.giftBond??0,0,(animal.bond??0) as number) ||
        Number(animal.giftBond??0)%coast.tuning.petGiftStep!==0) return invalid
    }
    herdIds.add(animal.id)
    const count=(counts.get(animal.shelter)??0)+1
    if(count>(shelterLimits.get(animal.shelter)??4)) return invalid
    counts.set(animal.shelter,count)
  }
  for(const slot of value.orders){
    if(!dictionary(slot)||!int(slot.refillAt)) return invalid
    if(slot.order===undefined) continue
    const order=slot.order
    if(!dictionary(order)||!dictionary(order.lines)) return invalid
    const lines=Object.entries(order.lines)
    if(lines.length<1||lines.length>3||!lines.every(([item,n])=>Object.hasOwn(goodIndex,item)&&int(n,1,6))) return invalid
    if(order.customer!==undefined && (!id(order.customer)||!Object.hasOwn(customerIndex,order.customer))) return invalid
    const linesStock=order.lines as Record<string,number>
    const expected=reward(linesStock)
    if(expected.coins!==order.coins||expected.xp!==order.xp){
      const previous=reward(linesStock,true)
      if(previous.coins!==order.coins||previous.xp!==order.xp) return invalid
    }
  }
  const game=value as Game
  if(game.objects.some(object=>object.id.startsWith('object-')&&Number(object.id.slice(7))>=game.nextId)
    ||game.herd.some(animal=>animal.id.startsWith('animal-')&&Number(animal.id.slice(7))>=game.nextId)
    ||stockUsed(game)>capacity(game)) return invalid
  return {game}
}

export function parseSave(text:string):CheckedSave {
  if(text.length>3_000_000) return {error:'invalid'}
  try { return checkSave(JSON.parse(text)) } catch { return {error:'invalid'} }
}
