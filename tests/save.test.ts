import { expect, it } from 'vitest'
import { act, reconcile } from '../src/game/core/actions'
import { createGame } from '../src/game/core/state'
import { checkSave, parseSave } from '../src/storage/validate'
import { previousXPToNext } from '../src/data/catalogue'

it('round trips a real farm snapshot with orders and an unclaimed queue', () => {
  const now=100000
  const game=reconcile(createGame(now),now)
  const queued=act(game,{type:'enqueue',machine:'starter-mill',recipe:'chicken_feed'},now)
  expect(queued.ok).toBe(true)
  expect(parseSave(JSON.stringify(queued.game))).toEqual({game:queued.game})
})
it('rejects invalid imports without replacing the original save', () => {
  const game=createGame(0)
  for(const invalid of [
    {...game,coins:-1},{...game,stock:{wheat:81}},{...game,stock:{unknown:1}},
    {...game,objects:[...game.objects,game.objects[0]]},{...game,objects:[...game.objects,{...game.objects[0],id:'overlap'}]},
    {...game,zones:[12,1]},{...game,herd:[{...game.herd[0],shelter:'home'}]},
  ]) expect(checkSave(invalid)).toEqual({error:'invalid'})
  expect(parseSave('{')).toEqual({error:'invalid'})
  expect(checkSave({...game,schemaVersion:99})).toEqual({error:'version'})
})

it('preserves legacy quotes, timestamps, warehouse tiers and accrued XP through the balance update',()=>{
  const now=1000
  const old={...createGame(now),level:35,xp:previousXPToNext(35)-1,warehouseTier:5,stock:{tomato_pie:1},missions:['order' as const]}
  old.orders[0].order={lines:{tomato_pie:1},coins:122,xp:23}
  old.objects.push({id:'legacy-bakery',definition:'bakery',x:23,y:22,queueTier:0,jobs:[{recipe:'tomato_pie',start:now,end:301000}]},
    {id:'legacy-silkworm-shelter',definition:'silkworm_shelter',x:25,y:20,queueTier:0,jobs:[]})
  old.herd.push({id:'legacy-silkworm',species:'silkworm',shelter:'legacy-silkworm-shelter',ready:1801000})
  expect(parseSave(JSON.stringify(old))).toEqual({game:old})
  const forged=structuredClone(old)
  forged.orders[0].order!.coins++
  expect(checkSave(forged)).toEqual({error:'invalid'})
  const loaded=reconcile(old,now)
  expect(loaded).toMatchObject({level:36,xp:3749,coins:1220,warehouseTier:5})
  expect(reconcile(loaded,now)).toBe(loaded)
  expect(loaded.objects).toEqual(old.objects)
  expect(loaded.herd).toEqual(old.herd)
  expect(loaded.orders[0]).toEqual(old.orders[0])
  const delivered=act(loaded,{type:'order',slot:0},now)
  expect(delivered.game).toMatchObject({coins:1342,xp:3772})
  expect(act(delivered.game,{type:'collectJob',machine:'legacy-bakery'},301000).game.stock.tomato_pie).toBe(1)
  expect(act(loaded,{type:'collectAnimal',animal:'legacy-silkworm'},1501000).ok).toBe(false)
  expect(act(loaded,{type:'collectAnimal',animal:'legacy-silkworm'},1801000).game.stock.silk).toBe(1)
})
