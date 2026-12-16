import { treeById } from './core/trees'
import { animalIndex, buildingIndex, goodIndex, levels, orchardIndex } from '../data/catalogue'
import type { Action } from './core/actions'
import type { Cell } from './core/grid'
import { quantity, type Game } from './core/state'
import type { FarmEffect } from './renderer/sceneEffects'

export type Flight = {target:'coins'|'xp'|'warehouse'|'delivery';amount:number; sprite?:string; origin?:Cell}
type Result = {flights:Flight[]; effect?:{cell:Cell;kind:FarmEffect;animal?:string}}

export function actionVisuals(action:Action,before:Game,after:Game):Result{
  let location:Cell|undefined
  let kind:FarmEffect|undefined
  let animal:string|undefined
  let product:string|undefined
  const flights:Flight[]=[]
  switch(action.type){
    case 'plant':
    case 'harvest': {
      const plot=before.objects.find(object=>object.id===action.plot)
      location=plot
      kind=action.type
      if(kind==='harvest') product=plot?.plant?.crop
      break
    }
    case 'landFish':
      product=before.coast?.fishing?.catch?.fish
      break
    case 'collectFruit': {
      const orchard=before.objects.find(object=>object.id===action.object)
      location=orchard
      product=orchard&&orchardIndex[orchard.definition]?.id
      kind='harvest'
      break
    }
    case 'feed':
    case 'playPet':
    case 'feedPet':
    case 'collectAnimal': {
      const creature=before.herd.find(item=>item.id===action.animal)
      const pen=creature&&before.objects.find(row=>row.id===creature.shelter)
      const size=pen&&buildingIndex[pen.definition].size
      location=pen&&size?{x:pen.x+(size-1)/2,y:pen.y+(size-1)/2}:undefined
      kind=action.type==='collectAnimal'||action.type==='playPet'?'collect':'feed'
      animal=creature?.id
      if(kind==='collect'&&creature) product=animalIndex[creature.species]?.product
      break
    }
    case 'enqueue':
    case 'collectJob': {
      const machine=before.objects.find(object=>object.id===action.machine)
      const size=machine&&buildingIndex[machine.definition].size
      location=machine&&size?{x:machine.x+(size-1)/2,y:machine.y+(size-1)/2}:undefined
      kind=action.type==='collectJob'?'collect':undefined
      if(kind==='collect') product=machine?.jobs[0]?.recipe
      break
    }
    case 'harvestTimber': {
      const tree=before.objects.find(object=>object.id===action.object)
      location=tree
      animal=tree&&buildingIndex[tree.definition].sprite
      product='wood'
      kind='chop'
      break
    }
    case 'clearTree': {
      const tree=treeById(action.tree)
      location=tree
      animal=tree?.sprite
      product='wood'
      kind='chop'
      break
    }
    case 'place':
    case 'move':
      location=action.at
      kind='place'
      break
    case 'expand':
      location={x:(action.zone%5)*10+4.5,y:Math.floor(action.zone/5)*10+4.5}
      kind='expand'
      break
    case 'order': {
      const lines=Object.entries(before.orders[action.slot]?.order?.lines??{})
      if(lines.length) flights.push({target:'delivery',amount:lines.reduce((n,[,qty])=>n+qty,0),sprite:goodIndex[lines[0][0]]?.sprite})
      break
    }
  }
  const coins=after.coins-before.coins
  const xp=after.xp-before.xp+levels.slice(before.level-1,after.level-1).reduce((sum,level)=>sum+level.nextXP,0)
  const count=product?quantity(after,product)-quantity(before,product):0
  if(product && count>0) flights.push({target:'warehouse',amount:count,origin:location,sprite:goodIndex[product]?.sprite})
  if(coins>0) flights.push({target:'coins',amount:coins,origin:location})
  if(xp>0) flights.push({target:'xp',amount:xp,origin:location})
  return {flights,effect:location&&kind?{cell:location,kind,animal:kind==='feed'||kind==='chop'?animal:undefined}:undefined}
}
