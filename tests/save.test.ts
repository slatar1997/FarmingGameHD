import { expect, it } from 'vitest'
import { act, reconcile } from '../src/game/core/actions'
import { createGame } from '../src/game/core/state'
import { checkSave, parseSave } from '../src/storage/validate'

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
