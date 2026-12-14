import { expect, it } from 'vitest'
import { goodIndex, recipes } from '../src/data/catalogue'
import { reward } from '../src/game/core/orders'
import { act } from '../src/game/core/actions'
import { createGame } from '../src/game/core/state'

it('audits recipe opportunity cost and executes a representative profitable route at levels 1, 10, 20, 35 and 50',()=>{
  const audits=recipes.map(recipe=>{
    const price=goodIndex[recipe.id].price*recipe.amount
    const cost=Object.entries(recipe.inputs).reduce((sum,[id,count])=>sum+goodIndex[id].price*count,0)
    return { recipe,margin:price-cost,profitPerMinute:(price-cost)*60/recipe.seconds }
  })
  expect(audits.filter(row=>row.margin<=0).map(row=>[row.recipe.id,row.margin])).toEqual([['tomato_pie',-23]])
  expect(reward({tomato_pie:1}).coins).toBe(122)
  expect(audits.every(row=>Number.isFinite(row.profitPerMinute))).toBe(true)
  const routes=[[1,'chicken_feed'],[10,'strawberry_jam'],[20,'milk_coffee'],[35,'tomato_sauce'],[50,'silk_cloth']] as const
  for(const [level,id] of routes){
    const {recipe,margin}=audits.find(row=>row.recipe.id===id)!
    expect(recipe.level).toBeLessThanOrEqual(level)
    const time=100000
    const game={...createGame(time),level,stock:{...recipe.inputs},coins:100000,missions:['sell','bread'] as const}
    const object={x:23,y:22,id:'audit-machine',definition:recipe.building,jobs:[],queueTier:0}
    const initial={...game,missions:[...game.missions],objects:[...game.objects,object]}
    const queued=act(initial,{type:'enqueue',machine:object.id,recipe:id},time)
    expect(queued.ok,id).toBe(true)
    const ready=time+recipe.seconds*1000
    const collect=act(queued.game,{type:'collectJob',machine:object.id},ready)
    expect(collect.ok,id).toBe(true)
    const sale=act(collect.game,{type:'sell',item:id,count:recipe.amount},ready)
    expect(sale.ok,id).toBe(true)
    expect(sale.game.coins-initial.coins).toBeGreaterThanOrEqual(margin)
  }
})
