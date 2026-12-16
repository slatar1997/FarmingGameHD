import { cropYield } from '../src/game/core/climate'
import { expect, it } from 'vitest'
import { act, type Action } from '../src/game/core/actions'
import { createGame, type Game } from '../src/game/core/state'

function apply(game: Game, action: Action, time = 0) {
  const result = act(game,action,time)
  expect(result.ok, JSON.stringify(result)).toBe(true)
  return result.game
}
it('plants and harvests once, enforcing unlocks, time and inventory capacity', () => {
  const initial = createGame(0)
  expect(act(initial,{type:'plant',plot:'plot-1',crop:'carrot'},0)).toMatchObject({ ok:false, error:'locked', game:initial })
  const planted = apply(initial,{type:'plant',plot:'plot-1',crop:'wheat'})
  expect(planted.stock.wheat).toBe(5)
  const crop=planted.objects.find(row=>row.id==='plot-1')!.plant!
  expect(act(planted,{type:'harvest',plot:'plot-1'},crop.ready-1).ok).toBe(false)
  const full = {...planted, stock:{wheat:80}}
  expect(act(full,{type:'harvest',plot:'plot-1'},crop.ready)).toMatchObject({ ok:false,error:'full',game:full })
  const harvested = apply(planted,{type:'harvest',plot:'plot-1'},crop.ready)
  expect(harvested.stock.wheat).toBe(5+cropYield(crop,'plot-1'))
  expect(act(harvested,{type:'harvest',plot:'plot-1'},30001).ok).toBe(false)
})
it('holds ready animal products without automatically restarting', () => {
  const fed = apply(createGame(0),{type:'feed',animal:'hen-1'})
  expect(fed.stock.chicken_feed).toBe(1)
  expect(act(fed,{type:'feed',animal:'hen-1'},100).ok).toBe(false)
  expect(act(fed,{type:'collectAnimal',animal:'hen-1'},119999).ok).toBe(false)
  const collected = apply(fed,{type:'collectAnimal',animal:'hen-1'},120000)
  expect(collected.stock.egg).toBe(1)
  expect(act(collected,{type:'collectAnimal',animal:'hen-1'},1e8).ok).toBe(false)
})
it('serializes jobs, keeps uncollected slots occupied and preserves blocked outputs', () => {
  const enqueue = {type:'enqueue',machine:'starter-mill',recipe:'chicken_feed'} as const
  const collect = {type:'collectJob',machine:'starter-mill'} as const
  const queued = apply(apply(createGame(0),enqueue),enqueue,100)
  expect(queued.objects.find(item=>item.definition==='feed')!.jobs.map(({start,end})=>[start,end])).toEqual([[0,30000],[30000,60000]])
  expect(act(queued,enqueue,500000).ok).toBe(false)
  expect(act({...queued,stock:{corn:80}},collect,500000).ok).toBe(false)
  const collected = apply(apply(queued,collect,60000),collect,1)
  expect(collected.stock.chicken_feed).toBe(8)
  expect(collected.lastTime).toBe(60000)
})
