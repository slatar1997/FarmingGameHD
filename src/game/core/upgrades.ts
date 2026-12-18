import { buildingIndex, coast, orchards } from '../../data/catalogue'
import type { FarmObject, Game } from './state'

export const materialTiers=[100,200,350,600,1000] as const
export const materialCosts=[500,1500,4000,10000] as const
export const materialLevels=[5,12,20,30] as const
export const woodPrice=15
export const upgradeMultipliers=[.5,1,1.75,2.5] as const
export const upgradeWood=[2,4,6,8] as const
export const sharedUpgradeIds=['plot','orchard','fish','boat','shop'] as const
export type SharedUpgrade=typeof sharedUpgradeIds[number]
type Category=SharedUpgrade|'machine'|'shelter'|'house'
export const individualKinds=new Set(['machine','shelter','pet_shelter','house'])
export const objectLevel=(object:FarmObject)=>object.level??1
export const machineQueueCapacity=(level=1,queueTier=0)=>2*level+queueTier
export const sharedLevel=(game:Game,id:SharedUpgrade)=>game.upgrades?.[id]??1
export const shelterCapacity=(object:FarmObject)=>3+objectLevel(object)
const firstOrchardLevel=Math.min(...orchards.map(row=>row.level))
export const shopCapacity=(game:Game)=>coast.tuning.listingSlots+sharedLevel(game,'shop')-1
export const speedDuration=(base:number,level=1)=>base*(105-level*5)/100
export const stage=(level:number)=>level===5?2:level>=3?1:0

export function upgradeQuote(game:Game,target:string){
  const object=game.objects.find(row=>row.id===target)
  const row=object&&buildingIndex[object.definition]
  let category:Category
  let level:number
  let price:number
  let unlock:number
  if(row&&object&&individualKinds.has(row.kind)){
    category=row.kind==='pet_shelter'?'shelter':row.kind as Category
    level=objectLevel(object)
    price=row.cost||350
    unlock=row.level
  }else if(target==='plot'||target==='orchard'){
    if(!game.objects.some(({definition})=>buildingIndex[definition].kind===target)) return
    category=target
    level=sharedLevel(game,target)
    price=target==='plot'?200:500
    unlock=target==='plot'?1:firstOrchardLevel
  }else if(target==='fish'||target==='boat'||target==='shop'){
    const owned=target==='fish'?game.coast?.fishing:target==='boat'?game.coast?.boat:game.coast?.shop
    if(!owned) return
    category=target
    level=sharedLevel(game,target)
    price=coast.facilities[target].cost
    unlock=coast.facilities[target].level
  }else return
  const cost=upgradeMultipliers[level-1]
  return {category,level,queueTier:object?.queueTier??0,target:level+1,coins:cost===undefined?0:Math.ceil(price*cost),
    wood:upgradeWood[level-1]??0,required:Math.min(50,unlock+([2,5,9,14][level-1]??0)),max:cost===undefined}
}
