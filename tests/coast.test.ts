import { expect, it } from 'vitest'
import { coast, fishIndex, recipeIndex } from '../src/data/catalogue'
import { act, reconcile, type Action } from '../src/game/core/actions'
import { catchesFor, listingInterval, shipmentReward } from '../src/game/core/coast'
import { createGame, type Game } from '../src/game/core/state'
import { checkSave, parseSave } from '../src/storage/validate'
import { weatherAt } from '../src/components/Environment'

function apply(game:Game,action:Action,now:number) {
  const result=act(game,action,now)
  expect(result.ok,JSON.stringify(action)).toBe(true)
  expect(checkSave(result.game)).toEqual({game:result.game})
  return result.game
}
const start=(level=32):Game=>({...createGame(0),level,coins:10000})

it('uses bait and rod tiers, preserves a caught fish across reload and respects storage and cooldown',()=>{
  expect(act(start(7),{type:'unlockCoast',facility:'fish'},0).ok).toBe(false)
  let game=apply(start(),{type:'unlockCoast',facility:'fish'},0)
  game=apply(game,{type:'buyBait',bait:'crumb_bait',count:2},0)
  game=apply(game,{type:'castLine',bait:'crumb_bait'},1000)
  const pending=game.coast!.fishing!.catch!
  expect(catchesFor(32,0,'crumb_bait').map(fish=>fish.id)).toContain(pending.fish)
  expect(act(game,{type:'castLine',bait:'crumb_bait'},2000).game).toBe(game)
  expect(game.stock.crumb_bait).toBe(1)
  expect(parseSave(JSON.stringify(game))).toEqual({game})
  expect(act(game,{type:'landFish'},pending.ready-1).ok).toBe(false)
  const full={...game,stock:{wheat:80}}
  expect(act(full,{type:'landFish'},pending.ready)).toMatchObject({ok:false,error:'full',game:full})
  game=apply(game,{type:'landFish'},pending.ready)
  expect(game.stock[pending.fish]).toBe(1)
  expect(act(game,{type:'landFish'},pending.ready+99999).ok).toBe(false)
  expect(act(game,{type:'castLine',bait:'crumb_bait'},pending.ready+14999).ok).toBe(false)
  game=apply(game,{type:'upgradeRod'},pending.ready)
  game=apply(game,{type:'upgradeRod'},pending.ready)
  expect(catchesFor(18,game.coast!.fishing!.rod,'river_lure').map(fish=>fish.id)).toEqual(['reed_pike','golden_koi','river_salmon'])
  expect(coast.recipes.every(row=>recipeIndex[row.id]&&Object.keys(row.inputs).some(id=>fishIndex[id]))).toBe(true)
})

it('returns partial cargo after departure and frees cargo in separate capacity-limited claims',()=>{
  const game=apply(start(),{type:'unlockCoast',facility:'boat'},0)
  const boat=game.coast!.boat!, ship=boat.shipment!
  expect(Object.keys(ship.lines)).toHaveLength(3)
  const [first,second]=Object.keys(ship.lines)
  const stocked={...game,stock:{[first]:1,[second]:1}}
  const firstLoad=apply(stocked,{type:'loadBoat',item:first,count:1},1)
  const both=apply(firstLoad,{type:'loadBoat',item:second,count:1},2)
  expect(both.stock).toEqual({})
  expect(act(both,{type:'sendBoat'},3).game).toBe(both)
  const departed=reconcile(both,ship.departs)
  expect(departed.coast!.boat).toMatchObject({arrives:ship.departs+coast.tuning.sail,returns:{[first]:1,[second]:1}})
  const waiting={...departed,stock:{bread:79}}
  const collected=apply(waiting,{type:'unloadBoat'},ship.departs)
  expect(Object.values(collected.stock).reduce((sum,n)=>sum+n,0)).toBe(80)
  expect(Object.values(collected.coast!.boat!.returns!)).toEqual([1])
  expect(act(collected,{type:'unloadBoat'},ship.departs).game).toBe(collected)
  const settled=apply({...collected,stock:{}},{type:'unloadBoat'},ship.departs+coast.tuning.sail)
  expect(settled.coast!.boat!.returns).toBeUndefined()
  expect(settled.coast!.boat!.shipment).toBeDefined()
})

it('handles a full shipment offline and pays its exact saved reward only once',()=>{
  const game=apply(start(),{type:'unlockCoast',facility:'boat'},0)
  const shipment=game.coast!.boat!.shipment!
  let loaded:Game={...game,stock:{...shipment.lines}}
  for(const [item,count] of Object.entries(shipment.lines)) loaded=apply(loaded,{type:'loadBoat',item,count},100)
  expect(loaded.stock).toEqual({})
  const oldTime=reconcile(loaded,50)
  expect(oldTime).toBe(loaded)
  const returned=reconcile(loaded,shipment.departs+coast.tuning.sail)
  expect(returned.coast!.boat!.shipment).toBeDefined()
  expect(returned.coast!.boat!.receipt).toEqual(shipment.lines)
  const due=shipmentReward(shipment.lines)
  const rewarded=apply(returned,{type:'claimShipment'},returned.lastTime)
  expect(rewarded.coins-returned.coins).toBe(due.coins)
  expect(rewarded.xp-returned.xp).toBe(due.xp)
  expect(act(rewarded,{type:'claimShipment'},returned.lastTime).game).toBe(rewarded)
})

it('settles NPC sales by elapsed time without duplicating claims, repricing or dropping cancelled goods',()=>{
  let game=apply(start(),{type:'unlockCoast',facility:'shop'},0)
  expect(act(game,{type:'listGoods',item:'wheat',count:2,price:6},0).ok).toBe(false)
  game=apply(game,{type:'listGoods',item:'wheat',count:4,price:4},0)
  const [row]=game.coast!.shop!
  const first=listingInterval('wheat',4)
  expect(reconcile(game,first-1)).toBe(game)
  expect(game.stock.wheat).toBe(2)
  const offline=reconcile(game,first*2)
  expect(offline.coast!.shop![0]).toMatchObject({remaining:2,sold:2,unclaimed:2})
  const full={...offline,stock:{wheat:80}}
  expect(act(full,{type:'cancelListing',listing:row.id},first*2).game).toBe(full)
  const cancelled=apply(offline,{type:'cancelListing',listing:row.id},first*2)
  expect(cancelled.stock.wheat).toBe(4)
  const claimed=apply(cancelled,{type:'claimListing',listing:row.id},first*2)
  expect(claimed.coins-offline.coins).toBe(8)
  expect(claimed.coast!.shop).toEqual([])
  expect(act(claimed,{type:'claimListing',listing:row.id},first*2).game).toBe(claimed)
  expect(reconcile(offline,first*1000).coast!.shop![0]).toMatchObject({remaining:0,sold:4,unclaimed:4})
})

it('carries pet care through saves, bounds play and repeat gifts, and keeps weather cosmetic',()=>{
  let game=start()
  game.objects.push({id:'pets',definition:'pet_shelter',x:23,y:22,jobs:[],queueTier:0})
  game.herd.push({id:'dog',species:'dog',shelter:'pets'})
  game.stock.bread=2
  game=apply(game,{type:'feedPet',animal:'dog'},0)
  game=apply(game,{type:'playPet',animal:'dog'},0)
  expect(act(game,{type:'playPet',animal:'dog'},coast.tuning.petPlay-1).ok).toBe(false)
  expect(act(game,{type:'claimPetGift',animal:'dog'},0).ok).toBe(false)
  game=apply(game,{type:'playPet',animal:'dog'},coast.tuning.petPlay)
  game=apply(game,{type:'feedPet',animal:'dog'},21600000)
  const collected=apply(game,{type:'claimPetGift',animal:'dog'},21600000)
  expect(collected.coins-game.coins).toBe(coast.tuning.petGiftCoins)
  expect(act(collected,{type:'claimPetGift',animal:'dog'},21600000).ok).toBe(false)
  expect(weatherAt(new Date(2026,2,1,1).getTime()).night).toBe(1)
  expect(weatherAt(new Date(2026,2,1,12).getTime()).night).toBe(0)
  expect([0,900000,1800000].map(time=>weatherAt(time).rain)).toEqual([false,true,false])
})
