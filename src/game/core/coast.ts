import { sharedLevel, shopCapacity, speedDuration } from './upgrades'
import { climateAt, weatherEffects, type ClimateVersion } from './climate'
import { baitIndex, coast, fishIndex, goodIndex, petIndex, type CoastFacility } from '../../data/catalogue'
import { obtainable, orderLineLimit, random, reward } from './orders'
import { addXP, awardActivityXP, adjustStock, capacity, earn, freeFor, quantity, spend, stat, stockUsed, type Game, type Stock } from './state'

type Catch = { fish:string; ready:number; climate?:ClimateVersion }
type Fishing = { rod:number; cooldown:number; catch?:Catch }
type Shipment = { lines:Stock; cargo:Stock; departs:number; upgrade?:number }
type Boat = { arrives:number; shipment?:Shipment; returns?:Stock; receipt?:Stock; receiptUpgrade?:number }
type Listing = { id:string; item:string; price:number; remaining:number; sold:number; unclaimed:number; nextSale:number }
export type CoastState = { fishing?:Fishing; boat?:Boat; shop?:Listing[] }
export type CoastAction =
  | { type:'unlockCoast'; facility:CoastFacility }
  | { type:'buyBait'; bait:string; count:number }
  | { type:'castLine'; bait:string }
  | { type:'upgradeRod'|'landFish'|'sendBoat'|'claimShipment'|'unloadBoat' }
  | { type:'loadBoat'; item:string; count:number }
  | { type:'listGoods'; item:string; count:number; price:number }
  | { type:'cancelListing'|'claimListing'; listing:string }
  | { type:'playPet'|'claimPetGift'; animal:string }

const coastTypes = new Set<CoastAction['type']>(['unlockCoast','buyBait','castLine','upgradeRod','landFish','sendBoat',
  'claimShipment','unloadBoat','loadBoat','listGoods','cancelListing','claimListing','playPet','claimPetGift'])
export function isCoastAction(action:{type:string}):action is CoastAction {
  return coastTypes.has(action.type as CoastAction['type'])
}

const tuning=coast.tuning
const validCount=(n:number,limit:number)=>Number.isSafeInteger(n)&&n>=1&&n<=limit
export const listingPrice=(id:string)=>{
  const price=goodIndex[id].price
  const min=price+Math.max(1,Math.ceil(price/10))
  return {min,max:Math.max(min,Math.floor(price*1.6))}
}
export function listingInterval(item:string,price:number) {
  const base=goodIndex[item].price
  return (55+Math.round(160*(price-base)/base)+Math.min(160,base))*1000
}
export const shipmentReward=(lines:Stock,level=1)=>{
  const due=reward(lines)
  const rate=(95+5*level)/100
  return {coins:Math.floor((due.coins+Math.ceil(due.coins/10))*rate),xp:Math.floor((due.xp+Math.ceil(due.xp/4))*rate)}
}
export const shipmentLoaded=(shipment:Shipment)=>Object.entries(shipment.lines).every(([id,n])=>shipment.cargo[id]===n)
export function catchesFor(level:number,rod:number,bait:string) {
  return coast.fish.filter(row=>row.bait===bait&&row.level<=level&&row.rod<=rod)
}
export function nextCoastUpdate(game:Game) {
  const boat=game.coast?.boat
  const ship=boat?.shipment?.departs??boat?.arrives??Infinity
  const sale=game.coast?.shop?.reduce((soon,row)=>row.remaining>0?Math.min(soon,row.nextSale):soon,Infinity)??Infinity
  return Math.min(ship,sale)
}
function depart(boat:Boat,time:number) {
  const shipment=boat.shipment!
  if(shipmentLoaded(shipment)){boat.receipt=shipment.lines;boat.receiptUpgrade=shipment.upgrade}
  else if(Object.keys(shipment.cargo).length) boat.returns=shipment.cargo
  delete boat.shipment
  boat.arrives=time+tuning.sail
}
export function refreshCoast(game:Game,now:number) {
  const boat=game.coast?.boat
  if(boat?.shipment && boat.shipment.departs<=now) depart(boat,boat.shipment.departs)
  if(boat && !boat.shipment && boat.arrives<=now){
    const choices=Object.keys(goodIndex).filter(id=>!baitIndex[id]&&obtainable(game,id))
    if(choices.length<3) boat.arrives=now+tuning.sail
    else{
      const lines:Stock={}
      for(let i=0;i<3;i++){
        const [id]=choices.splice(Math.floor(random(game)*choices.length),1)
        lines[id]=1+Math.floor(random(game)*Math.min(4,orderLineLimit(id)))
      }
      boat.arrives=now
      boat.shipment={lines,cargo:{},departs:now+tuning.moor,upgrade:sharedLevel(game,'boat')}
    }
  }
  for(const row of game.coast?.shop??[]){
    if(!row.remaining || row.nextSale>now) continue
    const interval=listingInterval(row.item,row.price)
    const sold=Math.min(row.remaining,1+Math.floor((now-row.nextSale)/interval))
    row.remaining-=sold
    row.sold+=sold
    row.unclaimed+=sold
    row.nextSale+=sold*interval
    stat(game,'sold',sold)
  }
}

export function coastalAction(game:Game,action:CoastAction,now:number):string|undefined {
  const fishing=game.coast?.fishing, boat=game.coast?.boat, shop=game.coast?.shop
  const free=capacity(game)-stockUsed(game)
  switch(action.type){
    case 'unlockCoast':{
      const facility=Object.hasOwn(coast.facilities,action.facility)?coast.facilities[action.facility]:undefined
      if(!facility) return 'unknown'
      if(game.level<facility.level) return 'locked'
      if(action.facility==='fish'?fishing:action.facility==='boat'?boat:shop) return 'occupied'
      if(game.coins<facility.cost) return 'no-coins'
      spend(game,facility.cost)
      const state=game.coast??={}
      if(action.facility==='fish') state.fishing={rod:0,cooldown:0}
      else if(action.facility==='boat') state.boat={arrives:now}
      else state.shop=[]
      return
    }
    case 'upgradeRod':{
      if(!fishing) return 'locked'
      const rod=coast.rods[fishing.rod+1]
      if(!rod) return 'max'
      if(game.level<rod.level) return 'locked'
      if(game.coins<rod.cost) return 'no-coins'
      spend(game,rod.cost)
      fishing.rod++
      return
    }
    case 'buyBait':{
      const bait=baitIndex[action.bait]
      if(!fishing || !bait || game.level<bait.level) return 'locked'
      if(!validCount(action.count,1000)) return 'bad-quantity'
      if(free<action.count) return 'full'
      if(game.coins<bait.cost*action.count) return 'no-coins'
      spend(game,bait.cost*action.count)
      adjustStock(game,{[bait.id]:action.count},1)
      return
    }
    case 'castLine':{
      const bait=baitIndex[action.bait]
      if(!fishing || !bait || game.level<bait.level) return 'locked'
      if(fishing.catch || fishing.cooldown>now) return 'not-ready'
      if(!quantity(game,bait.id)) return 'no-stock'
      const choices=catchesFor(game.level,fishing.rod,bait.id)
      if(!choices.length) return 'locked'
      adjustStock(game,{[bait.id]:1},-1)
      const rareBoost=weatherEffects(climateAt(now).weather).rareFish??0
      const common=Math.max(...choices.map(fish=>fish.weight))
      const weight=(fish:typeof choices[number])=>fish.weight*(fish.weight<common?1+rareBoost:1)
      let roll=random(game)*choices.reduce((total,fish)=>total+weight(fish),0)
      const fish=choices.find(candidate=>(roll-=weight(candidate))<0)!
      fishing.catch={fish:fish.id,ready:now+speedDuration(bait.seconds*1000,sharedLevel(game,'fish')),climate:1}
      return
    }
    case 'landFish':{
      const landed=fishing?.catch
      if(!fishing || !landed || landed.ready>now) return 'not-ready'
      if(free<1) return 'full'
      const fish=fishIndex[landed.fish]
      adjustStock(game,{[fish.id]:1},1)
      awardActivityXP(game,3+Math.floor(fish.price/12),landed,'fishing',fish.id)
      fishing.cooldown=now+baitIndex[fish.bait].rest*1000
      delete fishing.catch
      stat(game,'fishCaught')
      return
    }
    case 'loadBoat':{
      const shipment=boat?.shipment
      if(!shipment || boat?.returns || boat?.receipt) return 'not-ready'
      const need=shipment.lines[action.item]-(shipment.cargo[action.item]??0)
      if(!validCount(action.count,need)) return 'bad-quantity'
      if(quantity(game,action.item)<action.count) return 'no-stock'
      adjustStock(game,{[action.item]:action.count},-1)
      shipment.cargo[action.item]=(shipment.cargo[action.item]??0)+action.count
      return
    }
    case 'sendBoat':
      if(!boat?.shipment || boat.receipt || !shipmentLoaded(boat.shipment)) return 'not-ready'
      depart(boat,now)
      return
    case 'claimShipment':{
      if(!boat?.receipt) return 'not-ready'
      const due=shipmentReward(boat.receipt,boat.receiptUpgrade)
      delete boat.receipt
      delete boat.receiptUpgrade
      earn(game,due.coins)
      addXP(game,due.xp)
      stat(game,'orders')
      return
    }
    case 'unloadBoat':{
      if(!boat?.returns) return 'not-ready'
      if(!free) return 'full'
      let space=free
      for(const [id,count] of Object.entries(boat.returns)){
        const moved=Math.min(space,count)
        if(!moved) break
        adjustStock(game,{[id]:moved},1)
        space-=moved
        if(moved===count) delete boat.returns[id]
        else boat.returns[id]=count-moved
      }
      if(!Object.keys(boat.returns).length) delete boat.returns
      return
    }
    case 'listGoods':{
      if(!shop) return 'locked'
      if(shop.length>=shopCapacity(game)) return 'queue-full'
      if(!goodIndex[action.item] || baitIndex[action.item] || goodIndex[action.item].level>game.level) return 'locked'
      const {min,max}=listingPrice(action.item)
      if(!validCount(action.count,tuning.listingLimit) || !Number.isSafeInteger(action.price) ||
        action.price<min || action.price>max) return 'bad-quantity'
      if(quantity(game,action.item)<action.count) return 'no-stock'
      adjustStock(game,{[action.item]:action.count},-1)
      shop.push({id:'stall-'+game.nextId++,item:action.item,price:action.price,remaining:action.count,sold:0,
        unclaimed:0,nextSale:now+listingInterval(action.item,action.price)})
      return
    }
    case 'cancelListing':
    case 'claimListing':{
      const index=shop?.findIndex(row=>row.id===action.listing)??-1
      if(!shop || index<0) return 'unknown'
      const row=shop[index]
      if(action.type==='cancelListing'){
        if(!row.remaining) return 'not-ready'
        if(freeFor(game,row.item)<row.remaining) return 'full'
        adjustStock(game,{[row.item]:row.remaining},1)
        row.remaining=0
      }else{
        if(!row.unclaimed) return 'not-ready'
        earn(game,row.unclaimed*row.price)
        row.unclaimed=0
      }
      if(!row.remaining&&!row.unclaimed) shop.splice(index,1)
      return
    }
    case 'playPet':
    case 'claimPetGift':{
      const pet=game.herd.find(animal=>animal.id===action.animal)
      if(!pet || !petIndex[pet.species]) return 'unknown'
      if(action.type==='playPet'){
        if((pet.petPlayed??-Infinity)+tuning.petPlay>now) return 'not-ready'
        pet.petPlayed=now
        pet.bond=(pet.bond??0)+1
      }else{
        if((pet.bond??0)-(pet.giftBond??0)<tuning.petGiftStep) return 'not-ready'
        pet.giftBond=(pet.giftBond??0)+tuning.petGiftStep
        earn(game,tuning.petGiftCoins)
        addXP(game,tuning.petGiftXP)
      }
      return
    }
  }
}
