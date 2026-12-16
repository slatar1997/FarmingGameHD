import { climateXP, cropYield } from '../src/game/core/climate'
import { expect, it } from 'vitest'
import { buildingIndex, recipeIndex } from '../src/data/catalogue'
import { reward } from '../src/game/core/orders'
import { act, type Action } from '../src/game/core/actions'
import { createGame, type Game } from '../src/game/core/state'
import { auditEconomy } from '../tools/audit-economy'

function apply(game:Game,action:Action,now:number) {
  const result=act(game,action,now)
  expect(result.ok,JSON.stringify(action)).toBe(true)
  return result.game
}

it('audits all prices, dependency chains and profitable machine investments at unlock',()=>{
  const audit=auditEconomy()
  expect(audit.issues).toEqual([])
  expect(audit.machines.every(row=>row.unlockRecoveryMinutes!<=650)).toBe(true)
  expect(audit.recipes.find(row=>row.id==='tomato_pie')).toMatchObject({inputCost:113,revenue:140,net:27,profitPerMinute:5.4})
  expect(reward({tomato_pie:1})).toEqual({coins:189,xp:35})
  expect(audit.milestones.map(row=>row.availableRecipes)).toEqual([1,25,55,84,84])
  expect(audit.milestones.map(row=>row.warehouseCapacity)).toEqual([120,250,500,800,1000])
})

it('executes a profitable timed route at levels 1, 10, 20, 35 and 50',()=>{
  const audits=auditEconomy().recipes
  const routes=[[1,'chicken_feed'],[10,'strawberry_jam'],[20,'milk_coffee'],[35,'tomato_sauce'],[50,'silk_cloth']] as const
  for(const [level,id] of routes){
    const recipe=recipeIndex[id]
    const audit=audits.find(row=>row.id===id)!
    expect(recipe.level).toBeLessThanOrEqual(level)
    const now=100000
    const game:Game={...createGame(now),level,stock:{...recipe.inputs},missions:['sell','bread']}
    game.coins+=buildingIndex[recipe.building].cost
    const initial=recipe.building==='feed'?game:
      apply(game,{type:'place',definition:recipe.building,at:{x:23,y:22}},now)
    const machine=initial.objects.find(object=>object.definition===recipe.building)!.id
    const queued=apply(initial,{type:'enqueue',machine,recipe:id},now)
    expect(queued.stock).toEqual({})
    const job=queued.objects.find(object=>object.id===machine)!.jobs[0]
    const ready=job.end
    expect(act(queued,{type:'collectJob',machine},ready-1).ok).toBe(false)
    const collected=apply(queued,{type:'collectJob',machine},ready)
    expect(collected.stock[id]).toBe(recipe.amount)
    expect(collected.xp).toBe(level===50?0:climateXP(audit.xp,{ready,climate:job.climate},'production',machine))
    const sale=apply(collected,{type:'sell',item:id,count:recipe.amount},ready)
    expect(sale.coins-initial.coins).toBe(audit.revenue)
    expect(audit.revenue-audit.inputCost).toBeGreaterThan(0)
  }
})

it('restarts from zero with no seed or feed, and cannot claim recovery while another reward is ready',()=>{
  const bare:Game={...createGame(0),stock:{},coins:0,missions:['plant','harvest','feed','egg','sell']}
  const eligible={...bare,stats:{planted:5}}
  expect(act(eligible,{type:'recoverSeeds'},0)).toMatchObject({ok:false,error:'recovery-unavailable',game:eligible})
  expect(apply(eligible,{type:'claimAchievement',id:'planted_1'},0).coins).toBe(40)
  let game=apply(bare,{type:'recoverSeeds'},0)
  expect(act(game,{type:'recoverSeeds'},0).ok).toBe(false)
  game=apply(game,{type:'plant',plot:'plot-1',crop:'wheat'},0)
  game=apply(game,{type:'plant',plot:'plot-2',crop:'corn'},0)
  const wheat=cropYield(game.objects.find(row=>row.id==='plot-1')!.plant!,'plot-1')
  game=apply(game,{type:'harvest',plot:'plot-1'},30000)
  game=apply(game,{type:'harvest',plot:'plot-2'},60000)
  game=apply(game,{type:'enqueue',machine:'starter-mill',recipe:'chicken_feed'},60000)
  game=apply(game,{type:'collectJob',machine:'starter-mill'},90000)
  game=apply(game,{type:'feed',animal:'hen-1'},90000)
  game=apply(game,{type:'collectAnimal',animal:'hen-1'},210000)
  game=apply(game,{type:'sell',item:'egg',count:1},210000)
  expect(game).toMatchObject({coins:12,stock:{wheat,corn:2,chicken_feed:2}})
  expect(apply(game,{type:'buyFeed',count:1},210000).coins).toBe(2)
})

it('allows an older imported inventory to free full storage even if the item unlock is above the farm level',()=>{
  const bare={...createGame(0),stock:{silk_cloth:80},coins:0}
  expect(act(bare,{type:'recoverSeeds'},0)).toMatchObject({ok:false,error:'recovery-unavailable'})
  const sold=apply(bare,{type:'sell',item:'silk_cloth',count:3},0)
  expect(sold.stock.silk_cloth).toBe(77)
  expect(apply(sold,{type:'buySeed',item:'wheat',count:1},0).stock.wheat).toBe(1)
})
