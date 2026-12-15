import { expect, it } from 'vitest'
import { act } from '../src/game/core/actions'
import { addXP, createGame, expansionCosts, warehouseCosts, xpToNext } from '../src/game/core/state'
import { animals, buildings, crops, recipes } from '../src/data/catalogue'

it('retains the full initial crop, livestock, machine and recipe tables',()=>{
  expect(crops.slice(0,10).map(item=>item.id)).toEqual(['wheat','corn','carrot','soybean','potato','tomato','sugarcane','strawberry','pumpkin','watermelon'])
  expect(animals.slice(0,4).map(item=>item.id)).toEqual(['chicken','cow','sheep','bee'])
  expect(buildings.filter(item=>item.kind==='machine').slice(0,6).map(item=>item.id)).toEqual(['feed','bakery','dairy','sugar','loom','jam'])
  expect(recipes.filter(recipe=>['feed','bakery','dairy','sugar','loom','jam'].includes(recipe.building)).slice(0,25)).toHaveLength(25)
})
it('carries XP into the next level and lets only valid adjacent land unlock at the listed price',()=>{
  const game=createGame(0)
  addXP(game,xpToNext(1)+xpToNext(2)+xpToNext(3)+15)
  expect(game.level).toBe(4)
  expect(game.xp).toBe(15)
  game.coins=1200
  expect(act(game,{type:'expand',zone:18},0)).toMatchObject({ok:false,error:'locked-land'})
  const expanded=act(game,{type:'expand',zone:13},0)
  expect(expanded.ok).toBe(true)
  expect(expanded.game.coins).toBe(game.coins-expansionCosts[0]+20)
  expect(expanded.game.zones).toEqual([12,13])
  expect(act(expanded.game,{type:'place',definition:'plot',at:{x:30,y:22}},1).ok).toBe(true)
})

it('keeps the early thresholds and unlocks the second capacity tier at level 4',()=>{
  expect(xpToNext(10)).toBe(1850)
  expect(xpToNext(35)).toBe(15850)
  const starter={...createGame(0),coins:5000}
  const first=act(starter,{type:'upgradeWarehouse'},0)
  expect(first.ok).toBe(true)
  expect(act(first.game,{type:'upgradeWarehouse'},0)).toMatchObject({ok:false,error:'locked'})
  const later={...first.game,level:4}
  const second=act(later,{type:'upgradeWarehouse'},0)
  expect(second.game).toMatchObject({warehouseTier:2,coins:later.coins-warehouseCosts[1]})
})
