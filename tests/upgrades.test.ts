import { expect, it } from 'vitest'
import { coast, cropIndex, orchards, recipeIndex } from '../src/data/catalogue'
import { timberTrees } from '../src/data/timber'
import { act, reconcile, type Action } from '../src/game/core/actions'
import { climateAt, climateEpoch, climateReady, seasonLength } from '../src/game/core/climate'
import { shipmentReward } from '../src/game/core/coast'
import { recipeReady } from '../src/game/core/production'
import { addXP, awardActivityXP, createGame, materialCapacity, mission, obstruction, stockUsed, type Game } from '../src/game/core/state'
import { objectLevel, sharedLevel, shelterCapacity, shopCapacity, upgradeQuote } from '../src/game/core/upgrades'
import { checkSave, parseSave } from '../src/storage/validate'

const now=climateEpoch
const seed=(level=35):Game=>({...createGame(now),level,coins:300_000,stock:{wheat:10,corn:10,wood:100}})
function object(game:Game,id:string){return game.objects.find(row=>row.id===id)!}
function apply(game:Game,action:Action,time=game.lastTime){
  const result=act(game,action,time)
  expect(result.ok,JSON.stringify([action,result.ok?'':result.error])).toBe(true)
  expect(checkSave(result.game)).toEqual({game:result.game})
  return result.game
}
function reject(game:Game,action:Action,error:string,time=game.lastTime){
  expect(act(game,action,time)).toEqual({game,ok:false,error})
}
function upgrade(game:Game,target:string,to=5){
  while((upgradeQuote(game,target)?.level??5)<to){
    const quote=upgradeQuote(game,target)!
    const action={type:'upgradeBuilding',target,level:quote.target} as const
    const upgraded=apply(game,action)
    expect(upgraded.coins).toBe(game.coins-quote.coins)
    expect(upgraded.stock.wood??0).toBe(game.stock.wood-quote.wood)
    reject(upgraded,action,quote.target===5?'max':'locked')
    game=upgraded
  }
  return game
}
const orchard=orchards[0]
const orchardCell={x:23,y:21}

it('applies all eight upgrade categories atomically with level and resource gates',()=>{
  const starter=createGame(now)
  expect(objectLevel(object(starter,'home'))).toBe(1)
  expect(upgradeQuote(starter,'orchard')).toBeUndefined()
  reject(starter,{type:'upgradeBuilding',target:'home',level:2},'locked')
  reject({...seed(),coins:0},{type:'upgradeBuilding',target:'home',level:2},'no-coins')
  reject({...seed(),stock:{}},{type:'upgradeBuilding',target:'home',level:2},'no-stock')
  let game=apply(seed(50),{type:'place',definition:orchard.building,at:orchardCell})
  for(const facility of ['fish','boat','shop'] as const) game=apply(game,{type:'unlockCoast',facility})
  for(const target of ['plot','orchard','home','henhouse','starter-mill','fish','boat','shop']){
    game=upgrade({...game,stock:{...game.stock,wood:100}},target)
    expect(upgradeQuote(game,target)).toMatchObject({level:5,max:true})
  }
  expect(shelterCapacity(object(game,'henhouse'))).toBe(8)
  expect(shopCapacity(game)).toBe(8)
  expect(object(game,'starter-mill').queueTier).toBe(0)
  expect(game.warehouseTier).toBe(0)
  expect(materialCapacity(game)).toBe(100)
})

it('uses captured upgrades for new cycles and keeps existing cycle timestamps unchanged',()=>{
  let drizzle=now
  while((climateAt(drizzle).weather!=='drizzle'||climateAt(drizzle).season!=='spring')) drizzle=climateAt(drizzle).end
  let game=apply({...seed(),lastTime:drizzle},{type:'plant',crop:'wheat',plot:'plot-1'})
  game=apply(game,{type:'enqueue',recipe:'chicken_feed',machine:'starter-mill'})
  game=apply(game,{type:'place',definition:orchard.building,at:orchardCell})
  const old=structuredClone(game)
  for(const target of ['plot','orchard','starter-mill']) game=upgrade(game,target)
  expect(object(game,'plot-1').plant).toEqual(object(old,'plot-1').plant)
  expect(object(game,'object-1').ready).toBe(object(old,'object-1').ready)
  expect(object(game,'starter-mill').jobs[0]).toEqual(object(old,'starter-mill').jobs[0])
  game=apply(game,{type:'plant',crop:'wheat',plot:'plot-2'})
  const duration=cropIndex.wheat.seconds*1000
  expect(object(game,'plot-2').plant?.ready).toBe(climateReady(drizzle,duration*.8,'crop'))
  expect(object(game,'plot-2').plant!.ready-drizzle).toBe(duration*.64)
  game=apply(game,{type:'enqueue',recipe:'chicken_feed',machine:'starter-mill'})
  const next=object(game,'starter-mill').jobs[1]
  expect(next.end-next.start).toBe(recipeIndex.chicken_feed.seconds*800)
  const ripe=object(game,'object-1').ready!
  game=apply(game,{type:'collectFruit',object:'object-1'},ripe)
  expect(object(game,'object-1').ready).toBe(climateReady(ripe,orchard.seconds*800,'orchard'))
  expect(recipeReady(recipeIndex.bread,now,undefined,5)).toBe(climateReady(now,recipeIndex.bread.seconds*800,'food'))
})

it('adds machine queue slots at every building level and preserves paid queue upgrades through save and reload',()=>{
  const machine='starter-mill'
  const enqueue={type:'enqueue',machine,recipe:'chicken_feed'} as const
  const farm=seed()
  farm.stock={...farm.stock,wheat:15,corn:15}
  let game=apply(apply(farm,enqueue),enqueue)
  const legacy=structuredClone(game)
  reject(game,enqueue,'queue-full')
  for(let level=2;level<=5;level++){
    game=apply(apply(upgrade(game,machine,level),enqueue),enqueue)
    expect(object(game,machine).jobs).toHaveLength(2*level)
    reject(game,enqueue,'queue-full')
  }
  for(let tier=1;tier<=3;tier++){
    game=apply(apply(game,{type:'upgradeQueue',machine}),enqueue)
    expect(object(game,machine).jobs).toHaveLength(10+tier)
    reject(game,enqueue,'queue-full')
  }
  expect(object(game,machine).jobs.slice(0,2)).toEqual(object(legacy,machine).jobs)
  expect(parseSave(JSON.stringify(legacy))).toEqual({game:legacy})
  expect(parseSave(JSON.stringify(game))).toEqual({game})
  const jobs=object(game,machine).jobs
  const last=jobs.at(-1)!
  jobs.push({...last,start:last.end,end:last.end+last.end-last.start})
  expect(checkSave(game)).toEqual({error:'invalid'})
})

it('carries fractional farmhouse XP once and enforces the combined rainbow XP cap',()=>{
  const game=upgrade(seed(),'home')
  const start=game.xp
  for(let i=0;i<10;i++) addXP(game,1)
  expect(game.xp-start).toBe(11)
  let rainbow=now
  while(climateAt(rainbow).weather!=='rainbow') rainbow=climateAt(rainbow).end
  const before=game.xp
  awardActivityXP(game,10,{ready:rainbow,climate:1},'harvest','plot-1')
  expect(game.xp-before).toBe(20)
  expect(game.xpRemainder).toBe(0)
})

it('applies pen, shop, fishing and dock bonuses through the existing commands',()=>{
  let game=seed()
  for(const facility of ['fish','boat','shop'] as const) game=apply(game,{type:'unlockCoast',facility})
  for(const target of ['fish','boat','shop','henhouse']) game=upgrade(game,target)
  for(let i=0;i<6;i++) game=apply(game,{type:'buyAnimal',species:'chicken',shelter:'henhouse'})
  reject(game,{type:'buyAnimal',species:'chicken',shelter:'henhouse'},'full')
  for(let i=0;i<8;i++) game=apply(game,{type:'listGoods',item:'wheat',count:1,price:4})
  reject(game,{type:'listGoods',item:'wheat',count:1,price:4},'queue-full')
  game=apply(game,{type:'buyBait',bait:'crumb_bait',count:1})
  game=apply(game,{type:'castLine',bait:'crumb_bait'})
  expect(game.coast!.fishing!.catch?.ready).toBe(now+coast.bait[0].seconds*800)
  const ship=game.coast!.boat!.shipment!
  expect(ship.upgrade).toBe(1)
  const arrived=reconcile(game,ship.departs+coast.tuning.sail)
  const lines=arrived.coast!.boat!.shipment!.lines
  expect(arrived.coast!.boat!.shipment!.upgrade).toBe(5)
  game={...arrived,stock:{...lines}}
  for(const [item,count] of Object.entries(lines)) game=apply(game,{type:'loadBoat',item,count})
  game=apply(game,{type:'sendBoat'})
  const paid=apply(game,{type:'claimShipment'})
  expect(paid.coins-game.coins).toBe(shipmentReward(lines,5).coins)
  reject(paid,{type:'claimShipment'},'not-ready')
})

it('preserves independent capacities, legacy overfill, upgrades, market price and optional rewards',()=>{
  let game:Game={...seed(),stock:{wheat:80,wood:115},missions:['sell'] as Game['missions']}
  expect(parseSave(JSON.stringify(game))).toEqual({game})
  expect(stockUsed(game)).toBe(80)
  reject(game,{type:'buyWood',count:1},'materials-full')
  const sold=apply(game,{type:'sell',item:'wood',count:2})
  expect(sold.coins-game.coins).toBe(6)
  mission(game,'expand')
  expect(game.stock.wood).toBe(115)
  const capacities=[200,350,600,1000]
  for(const [index,limit] of capacities.entries()){
    const upgraded=apply(game,{type:'upgradeMaterials',tier:index+1})
    expect(materialCapacity(upgraded)).toBe(limit)
    expect(upgraded.stock.wood).toBe(115)
    game=upgraded
  }
  expect(game.warehouseTier).toBe(0)
  game=apply(game,{type:'buyWood',count:2})
  const before=game.stock.wood
  mission(game,'warehouse')
  mission(game,'warehouse')
  expect(game.stock.wood).toBe(before+1)
  const ready={...game,stats:{expanded:1},stock:{...game.stock,wood:995}}
  const claimed=apply(ready,{type:'claimAchievement',id:'expanded_1'})
  expect(claimed.stock.wood).toBe(1000)
  expect(act(claimed,{type:'claimAchievement',id:'expanded_1'},now).game).toBe(claimed)
})

it('persists all timber species through offline growth and only releases a tile after a successful harvest',()=>{
  const at={x:27,y:27}
  let game:Game={...seed(),stock:{wheat:80,wood:99}}
  for(const tree of timberTrees){
    reject({...game,level:tree.level-1},{type:'buySapling',tree:tree.id,count:1},'locked')
    game=apply(game,{type:'buySapling',tree:tree.id,count:1})
    const planted=apply(game,{type:'place',definition:tree.id,at})
    expect(planted.coins).toBe(game.coins)
    const timber=planted.objects.at(-1)!
    expect(timber.ready).toBe(game.lastTime+tree.minutes*60_000)
    expect(obstruction(planted,at,1)).toBe('occupied')
    const action={type:'harvestTimber',object:timber.id} as const
    reject(planted,action,'not-ready',timber.ready!-1)
    const offline=timber.ready!+seasonLength
    const parsed=parseSave(JSON.stringify(reconcile(planted,offline)))
    if(!('game' in parsed)) throw Error('Timber save failed to reopen')
    const reopened=parsed.game
    reject(reopened,action,'materials-full',offline)
    const sold=apply(reopened,{type:'sell',item:'wood',count:tree.yield},offline)
    game=apply(sold,action)
    expect(game.stock.wood).toBe(99)
    expect(obstruction(game,at,1)).toBeUndefined()
    reject(game,action,'unknown')
  }
  expect(game.stats.woodGathered).toBe(37)
  expect(stockUsed(game)).toBe(80)
})
