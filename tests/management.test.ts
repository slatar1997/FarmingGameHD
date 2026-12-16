import { expect, it } from 'vitest'
import { act, reconcile } from '../src/game/core/actions'
import { createGame } from '../src/game/core/state'
import { obtainable, reward } from '../src/game/core/orders'

it('generates six deterministic obtainable orders and enforces a fixed refill delay', () => {
  const game=reconcile(createGame(0),0)
  expect(game.orders).toEqual(reconcile(createGame(0),0).orders)
  expect(game.orders.every(slot=>slot.order)).toBe(true)
  for (const {order} of game.orders) {
    expect({...reward(order!.lines)}).toMatchObject({coins:order!.coins,xp:order!.xp})
    expect(Object.keys(order!.lines).every(id=>obtainable(game,id))).toBe(true)
  }
  const rejected=act(game,{type:'rejectOrder',slot:0},500)
  expect(rejected.ok).toBe(true)
  expect(reconcile(rejected.game,60499).orders[0].order).toBeUndefined()
  expect(reconcile(rejected.game,60500).orders[0].order).toBeDefined()
  const given={...game,stock:{...game.orders[0].order!.lines}}
  const delivered=act(given,{type:'order',slot:0},0)
  expect(delivered.ok).toBe(true)
  expect(delivered.game.stock).toEqual({})
  expect(delivered.game.stats.orders).toBe(1)
})
it('checks build bounds and collisions and keeps queue state during a move', () => {
  const base=createGame(0)
  expect(act(base,{type:'place',definition:'bakery',at:{x:23,y:23}},0).ok).toBe(false)
  expect(act(base,{type:'place',definition:'plot',at:{x:24,y:25}},0)).toMatchObject({ok:false,error:'occupied',game:base})
  expect(act(base,{type:'place',definition:'plot',at:{x:19,y:25}},0)).toMatchObject({ok:false,error:'locked-land'})
  const queued=act(base,{type:'enqueue',machine:'starter-mill',recipe:'chicken_feed'},0).game
  const moved=act(queued,{type:'move',object:'starter-mill',at:{x:21,y:24}},1)
  expect(moved.ok).toBe(true)
  expect(moved.game.objects.find(row=>row.id==='starter-mill')?.jobs).toEqual([{recipe:'chicken_feed',start:0,end:30000,climate:1}])
})
it('recovers seeds only if no pending output, sale, seeds or purchase can restart the farm', () => {
  const bare={...createGame(0),stock:{},coins:0}
  expect(act({...bare,coins:6},{type:'recoverSeeds'},0).ok).toBe(false)
  expect(act({...bare,stock:{egg:1}},{type:'recoverSeeds'},0).ok).toBe(false)
  expect(act({...bare,herd:[{...bare.herd[0],ready:120000}]},{type:'recoverSeeds'},0).ok).toBe(false)
  const recovery=act(bare,{type:'recoverSeeds'},0)
  expect(recovery.game.stock).toEqual({wheat:2,corn:2})
  expect(act(recovery.game,{type:'recoverSeeds'},0).ok).toBe(false)
})
