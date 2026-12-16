import { naturalTrees, treeAt, treeById, treePresent, woodYield } from './trees'
import { materialCosts, materialLevels, sharedLevel, shelterCapacity, speedDuration, upgradeQuote, woodPrice, type SharedUpgrade } from './upgrades'
import { climateReady } from './climate'
import { animalIndex, buildingIndex, coast, cropIndex, crops, goodIndex, orchardIndex, petIndex, seedPrice, starterFeedPrice, timberIndex } from '../../data/catalogue'
import { hasClaimableReward } from './challenges'
import { adjacentZone, type Cell } from './grid'
import { addXP, adjustStock, capacity, earn, expansionCosts, expansionLevels, freeFor, hasStock, mission, objectAt, obstruction, quantity, queueCosts, queueLevels, spend, stat, stockUsed, warehouseCosts, warehouseLevels, type Game } from './state'

export type ManagementAction =
  | {type:'clearTree';tree:string}
  | {type:'buyWood';count:number}
  | {type:'buySapling';tree:string;count:number}
  | {type:'harvestTimber';object:string}
  | {type:'upgradeBuilding';target:string;level:number}
  | {type:'upgradeMaterials';tier:number}
  | { type:'buySeed'|'sell'; item:string; count:number }
  | { type:'buyFeed'; count:number }
  | { type:'place'; definition:string; at:Cell }
  | { type:'move'; object:string; at:Cell }
  | { type:'buyAnimal'|'buyPet'; species:string; shelter:string }
  | { type:'order'|'rejectOrder'; slot:number }
  | { type:'upgradeWarehouse'|'recoverSeeds' }
  | { type:'upgradeQueue'; machine:string }
  | { type:'expand'; zone:number }

function positive(n: number) { return Number.isSafeInteger(n) && n > 0 && n <= 1000 }

export function canRecover(game: Game) {
  if (game.objects.some(object => object.plant || object.jobs.length || object.ready !== undefined)) return false
  if (game.herd.some(animal => animalIndex[animal.species] && animal.ready !== undefined)) return false
  if (Object.keys(game.stock).some(id => goodIndex[id] && quantity(game,id)>0) || hasClaimableReward(game)) return false
  if (game.coast?.fishing?.catch || game.coast?.boat?.receipt || game.coast?.boat?.returns ||
    Object.keys(game.coast?.boat?.shipment?.cargo??{}).length || game.coast?.shop?.length ||
    game.herd.some(pet=>(pet.bond??0)-(pet.giftBond??0)>=coast.tuning.petGiftStep)) return false
  return game.objects.some(object=>object.definition==='plot')
    && crops.filter(crop=>crop.level<=game.level).every(crop=>game.coins<seedPrice(crop))
    && stockUsed(game)+4<=capacity(game)
}

export function management(game:Game, action:ManagementAction, now:number):string | undefined {
  switch (action.type) {
    case 'upgradeBuilding':{
      const quote=upgradeQuote(game,action.target)
      if(!quote) return 'unknown'
      if(quote.max) return 'max'
      if(action.level!==quote.target||game.level<quote.required) return 'locked'
      if(game.coins<quote.coins) return 'no-coins'
      if(quantity(game,'wood')<quote.wood) return 'no-stock'
      spend(game,quote.coins)
      adjustStock(game,{wood:quote.wood},-1)
      const object=game.objects.find(row=>row.id===action.target)
      if(object) object.level=quote.target
      else (game.upgrades??={})[action.target as SharedUpgrade]=quote.target
      return
    }
    case 'upgradeMaterials':{
      const tier=game.materialTier??0
      const price=materialCosts[tier]
      if(price===undefined) return 'max'
      if(action.tier!==tier+1||game.level<materialLevels[tier]) return 'locked'
      if(game.coins<price) return 'no-coins'
      spend(game,price)
      game.materialTier=tier+1
      return
    }
    case 'buyWood':
      if(!positive(action.count)) return 'bad-quantity'
      if(freeFor(game,'wood')<action.count) return 'materials-full'
      if(game.coins<woodPrice*action.count) return 'no-coins'
      spend(game,woodPrice*action.count)
      adjustStock(game,{wood:action.count},1)
      return
    case 'buySapling':{
      const tree=timberIndex[action.tree]
      if(!tree||game.level<tree.level) return 'locked'
      const current=game.saplings?.[tree.id]??0
      if(!positive(action.count)||current+action.count>1000) return 'bad-quantity'
      if(game.coins<tree.cost*action.count) return 'no-coins'
      spend(game,tree.cost*action.count)
      const saplings=game.saplings??={}
      saplings[tree.id]=current+action.count
      return
    }
    case 'harvestTimber':{
      const index=game.objects.findIndex(row=>row.id===action.object)
      const object=game.objects[index]
      const tree=object&&timberIndex[object.definition]
      if(!tree||object.timberPlanted===undefined) return 'unknown'
      if((object.ready??Infinity)>now) return 'not-ready'
      if(freeFor(game,'wood')<tree.yield) return 'materials-full'
      game.objects.splice(index,1)
      adjustStock(game,{wood:tree.yield},1)
      stat(game,'woodGathered',tree.yield)
      return
    }
    case 'buySeed':
    case 'buyFeed': {
      if (!positive(action.count)) return 'bad-quantity'
      const id = action.type === 'buySeed' ? action.item : 'chicken_feed'
      const seed = cropIndex[id]
      if (action.type === 'buySeed' && (!seed || seed.level > game.level)) return 'locked'
      const price = action.type === 'buySeed' ? seedPrice(seed) : starterFeedPrice
      if (price*action.count > game.coins) return 'no-coins'
      if (stockUsed(game)+action.count > capacity(game)) return 'full'
      spend(game,price*action.count)
      adjustStock(game,{[id]:action.count},1)
      return
    }
    case 'sell': {
      const item = goodIndex[action.item]
      if (!item) return 'locked'
      if (!positive(action.count)) return 'bad-quantity'
      if (quantity(game,item.id)<action.count) return 'no-stock'
      adjustStock(game,{[item.id]:action.count},-1)
      earn(game,item.price*action.count)
      stat(game,'sold',action.count)
      mission(game,'sell')
      return
    }
    case 'clearTree': {
      const tree=treeById(action.tree)
      if(!tree||!treeAt(game,tree)||objectAt(game,tree)) return 'unknown'
      const amount=woodYield(tree)
      if(freeFor(game,'wood')<amount) return 'materials-full'
      const cleared=game.clearedTrees??=[]
      cleared.push(tree.id)
      adjustStock(game,{wood:amount},1)
      stat(game,'woodGathered',amount)
      return
    }
    case 'place': {
      const row = buildingIndex[action.definition]
      if (!row || !row.cost) return 'unknown'
      if (row.level > game.level) return 'locked'
      const error = obstruction(game,action.at,row.size)
      if (error) return error
      const timber=timberIndex[row.id]
      if(timber){
        const saplings=game.saplings
        if(!saplings||!saplings[row.id]) return 'no-stock'
        if(--saplings[row.id]===0) delete saplings[row.id]
        game.objects.push({...action.at,id:'object-'+game.nextId++,definition:row.id,jobs:[],queueTier:0,
          timberPlanted:now,ready:now+timber.minutes*60_000})
        return
      }
      if (game.coins < row.cost) return 'no-coins'
      spend(game,row.cost)
      game.objects.push({ ...action.at, id:'object-'+game.nextId++,definition:row.id,jobs:[],queueTier:0,...(orchardIndex[row.id]&&{ready:climateReady(now,speedDuration(orchardIndex[row.id].seconds*1000,sharedLevel(game,'orchard')),'orchard'),climate:1 as const}) })
      if (row.id==='bakery') mission(game,'bakery')
      if (row.kind==='decoration') stat(game,'decorated')
      return
    }
    case 'move': {
      const object = game.objects.find(row=>row.id===action.object)
      if (!object||timberIndex[object.definition]) return 'unknown'
      const error = obstruction(game,action.at,buildingIndex[object.definition].size,object.id)
      if (error) return error
      // A natural tree hidden beneath a legacy building must stay absent when it moves.
      for(const tree of naturalTrees)
        if(treePresent(game,tree.id)&&objectAt(game,tree)?.id===object.id) (game.clearedTrees??=[]).push(tree.id)
      Object.assign(object,action.at)
      return
    }
    case 'buyPet': {
      const pet=petIndex[action.species]
      const shelter=game.objects.find(row=>row.id===action.shelter)
      if(!pet||shelter?.definition!=='pet_shelter') return 'unknown'
      if(pet.level>game.level) return 'locked'
      if(game.herd.filter(row=>row.shelter===shelter.id).length>=shelterCapacity(shelter)) return 'full'
      if(game.coins<pet.cost) return 'no-coins'
      spend(game,pet.cost)
      game.herd.push({id:'animal-'+game.nextId++,species:pet.id,shelter:shelter.id})
      return
    }
    case 'buyAnimal': {
      const animal = animalIndex[action.species]
      const shelter = game.objects.find(row=>row.id===action.shelter)
      if (!animal || !shelter || shelter.definition !== animal.shelter) return 'unknown'
      if (animal.level>game.level) return 'locked'
      if (game.herd.filter(row=>row.shelter===shelter.id).length>=shelterCapacity(shelter)) return 'full'
      if (game.coins < animal.cost) return 'no-coins'
      spend(game,animal.cost)
      game.herd.push({ id:'animal-'+game.nextId++,species:animal.id,shelter:shelter.id })
      return
    }
    case 'order':
    case 'rejectOrder': {
      const slot = game.orders[action.slot]
      if (!Number.isInteger(action.slot) || !slot?.order) return 'not-ready'
      if (action.type==='order') {
        const order = slot.order
        if (!hasStock(game,order.lines)) return 'no-stock'
        adjustStock(game,order.lines,-1)
        earn(game,order.coins)
        addXP(game,order.xp)
        stat(game,'orders')
        mission(game,'order')
      }
      game.orders[action.slot] = { refillAt:now+60000 }
      return
    }
    case 'upgradeWarehouse': {
      const tier = game.warehouseTier
      const cost = warehouseCosts[tier]
      if (cost===undefined) return 'max'
      if (game.level<warehouseLevels[tier]) return 'locked'
      if (game.coins<cost) return 'no-coins'
      spend(game,cost)
      game.warehouseTier++
      mission(game,'warehouse')
      return
    }
    case 'upgradeQueue': {
      const machine = game.objects.find(row=>row.id===action.machine)
      if (!machine || buildingIndex[machine.definition].kind!=='machine') return 'unknown'
      const cost = queueCosts[machine.queueTier]
      if (cost===undefined) return 'max'
      if (queueLevels[machine.queueTier]>game.level) return 'locked'
      if (game.coins<cost) return 'no-coins'
      spend(game,cost)
      machine.queueTier++
      return
    }
    case 'expand': {
      const tier = game.zones.length-1
      if (tier>=expansionCosts.length) return 'max'
      if (!Number.isInteger(action.zone) || action.zone<0 || action.zone>=25 || game.zones.includes(action.zone)
        || !game.zones.some(zone=>adjacentZone(zone,action.zone))) return 'locked-land'
      if (game.level<expansionLevels[tier]) return 'locked'
      if (game.coins<expansionCosts[tier]) return 'no-coins'
      spend(game,expansionCosts[tier])
      game.zones.push(action.zone)
      stat(game,'expanded')
      mission(game,'expand')
      return
    }
    case 'recoverSeeds':
      if (!canRecover(game)) return 'recovery-unavailable'
      adjustStock(game,{wheat:2,corn:2},1)
      return
  }
}
