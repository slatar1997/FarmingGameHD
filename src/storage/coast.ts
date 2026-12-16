import { baitIndex, coast, fishIndex, goodIndex, maxLevel } from '../data/catalogue'
import { listingPrice, shipmentLoaded } from '../game/core/coast'
import type { Stock } from '../game/core/state'

const record=(value:unknown):value is Record<string,unknown>=>!!value&&typeof value==='object'&&!Array.isArray(value)
const whole=(value:unknown,min=0,max=Number.MAX_SAFE_INTEGER):value is number=>
  typeof value==='number'&&Number.isSafeInteger(value)&&value>=min&&value<=max
function cargo(value:unknown,level:number,min:number,max:number):value is Stock {
  return record(value)&&Object.keys(value).length>=min&&Object.entries(value).length<=max&&
    Object.entries(value).every(([id,n])=>goodIndex[id]?.level<=level&&!baitIndex[id]&&whole(n,1,4))
}

export function validCoast(value:unknown,level:number,lastTime:number,nextId:number,shopLevel=1) {
  if(value===undefined) return true
  if(!record(value)) return false
  const {fishing,boat,shop}=value
  if(fishing!==undefined){
    if(level<coast.facilities.fish.level || !record(fishing) ||
      !whole(fishing.rod,0,coast.rods.length-1) || coast.rods[fishing.rod].level>level ||
      !whole(fishing.cooldown,0,lastTime+20_000)) return false
    const pending=fishing.catch
    if(pending!==undefined){
      if(!record(pending)||typeof pending.fish!=='string'||(pending.climate!==undefined&&pending.climate!==1)) return false
      const fish=fishIndex[pending.fish]
      if(!fish || fish.level>level || fish.rod>fishing.rod || !whole(pending.ready,0,lastTime+35_000)) return false
    }
  }
  if(boat!==undefined){
    if(level<coast.facilities.boat.level || !record(boat) || !whole(boat.arrives,0,lastTime+coast.tuning.sail)) return false
    if(boat.receiptUpgrade!==undefined&&(!boat.receipt||!whole(boat.receiptUpgrade,1,5))) return false
    if(boat.returns!==undefined&&!cargo(boat.returns,level,1,3) || boat.receipt!==undefined&&!cargo(boat.receipt,level,3,3) ||
      boat.returns!==undefined&&boat.receipt!==undefined) return false
    const ship=boat.shipment
    if(ship!==undefined){
      if(!record(ship) || (ship.upgrade!==undefined&&!whole(ship.upgrade,1,5)) || !cargo(ship.lines,level,3,3) || !cargo(ship.cargo,level,0,3) ||
        !whole(ship.departs,boat.arrives+coast.tuning.moor,boat.arrives+coast.tuning.moor)) return false
      const lines=ship.lines
      if(!Object.entries(ship.cargo).every(([id,n])=>n<=lines[id])) return false
      if(Object.keys(ship.cargo).length && (boat.returns || boat.receipt)) return false
      if(shipmentLoaded({lines,cargo:ship.cargo,departs:ship.departs}) && ship.departs<=lastTime) return false
    }
  }
  if(shop!==undefined){
    if(level<coast.facilities.shop.level || !Array.isArray(shop) || shop.length>coast.tuning.listingSlots+shopLevel-1) return false
    const ids=new Set<string>()
    for(const row of shop){
      if(!record(row) || typeof row.id!=='string' || !/^stall-[1-9]\d*$/.test(row.id) ||
        !whole(Number(row.id.slice(6)),1,nextId-1) || ids.has(row.id) ||
        typeof row.item!=='string' || !goodIndex[row.item] || baitIndex[row.item] || goodIndex[row.item].level>Math.min(level,maxLevel)) return false
      const price=listingPrice(row.item)
      const limit=coast.tuning.listingLimit
      if(!whole(row.price,price.min,price.max) || !whole(row.remaining,0,limit) ||
        !whole(row.sold,0,limit-row.remaining) || !whole(row.unclaimed,0,row.sold) ||
        (!row.remaining&&!row.unclaimed) || !whole(row.nextSale,0,lastTime+600_000)) return false
      ids.add(row.id)
    }
  }
  return true
}
