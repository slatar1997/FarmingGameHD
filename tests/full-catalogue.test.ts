import { expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { achievements, animals, buildings, crops, customers, goodIndex, maxLevel, orchardIndex, orchards, originalRecipes, pets, recipes, validateCatalogue } from '../src/data/catalogue'
import { act, reconcile, type Action } from '../src/game/core/actions'
import { addXP, createGame, expansionCosts, expansionLevels, xpToNext, type Game } from '../src/game/core/state'
import { checkSave } from '../src/storage/validate'

function apply(game:Game,command:Action,now:number) {
  const result=act(game,command,now)
  expect(result.ok,JSON.stringify(command)).toBe(true)
  return result.game
}
it('retains 25 canonical recipes and prices the 51 expansion goods at a 20% or greater margin',()=>{
  const gdd=readFileSync('GDD.md','utf8')
  const canonical=[...gdd.matchAll(/^- (\w+) \| (\w+):(\d+) \| (.+?) \|(\d+)\|(\d+)\|(\d+)$/gm)]
  expect(canonical).toHaveLength(25)
  for(const [,building,id,amount,inputs,seconds,level,price] of canonical){
    expect(recipes.find(recipe=>recipe.id===id)).toEqual({
      id,building,amount:Number(amount),seconds:Number(seconds),level:Number(level),
      inputs:Object.fromEntries(inputs.split(' ').map(token=>{const [ingredient,n]=token.split(':');return [ingredient,Number(n)]})),
    })
    const balancedPrices:Record<string,number>={tomato_pie:140,cake:80,strawberry_pie:150}
    expect(goodIndex[id].price).toBe(balancedPrices[id]??Number(price))
  }
  const canonicalIds=new Set(canonical.map(row=>row[2]))
  const later=originalRecipes.filter(recipe=>!canonicalIds.has(recipe.id)&&recipe.building!=='feed')
  expect(later).toHaveLength(51)
  for(const recipe of later){
    const cost=Object.entries(recipe.inputs).reduce((sum,[id,n])=>sum+goodIndex[id].price*n,0)
    expect(goodIndex[recipe.id].price*recipe.amount).toBeGreaterThanOrEqual(Math.ceil(cost*1.2))
    expect(recipe.seconds).toBeGreaterThanOrEqual(120)
    expect(recipe.seconds).toBeLessThanOrEqual(1200)
  }
  expect(validateCatalogue).not.toThrow()
  expect([crops.length,orchards.length,animals.length,pets.length,recipes.length,customers.length,achievements.length,maxLevel]).toEqual([25,8,8,4,84,20,50,50])
})
it('renews orchard fruit explicitly and enforces a pet feeding cooldown',()=>{
  const time=10000
  const original={...createGame(time),level:50,coins:12000,stock:{bread:4}}
  const orchard=orchardIndex.orchard_apple
  const planted=apply(original,{type:'place',definition:orchard.building,at:{x:21,y:24}},time)
  const object=planted.objects.find(row=>row.definition===orchard.building)!
  const ready=time+orchard.seconds*1000
  expect(act(planted,{type:'collectFruit',object:object.id},ready-1).ok).toBe(false)
  const picked=apply(planted,{type:'collectFruit',object:object.id},ready+86400000)
  expect(picked.stock.apple).toBe(2)
  expect(act(picked,{type:'collectFruit',object:object.id},ready+86400000).ok).toBe(false)
  const shelter=apply(picked,{type:'place',definition:'pet_shelter',at:{x:26,y:27}},ready+86400000)
  const pet=apply(shelter,{type:'buyPet',species:'dog',shelter:shelter.objects.at(-1)!.id},ready+86400000)
  const fed=apply(pet,{type:'feedPet',animal:pet.herd.at(-1)!.id},ready+86400000)
  expect(fed.stock.bread).toBe(3)
  expect(act(fed,{type:'feedPet',animal:pet.herd.at(-1)!.id},ready+86400000+21599999).ok).toBe(false)
  expect(checkSave(fed)).toEqual({game:fed})
})
it('keeps daily selections through reload, rolls at the local date and pays rewards once',()=>{
  const time=new Date(2026,5,24,12).getTime()
  const day=reconcile(createGame(time),time)
  expect(new Set(day.daily?.tasks).size).toBe(3)
  expect(reconcile(structuredClone(day),time+2*3600000).daily).toEqual(day.daily)
  const daily=day.daily!.tasks[0] as keyof Game['stats']
  const statsDone={...day,stats:{...day.stats,[daily]:1000,planted:1000}}
  const claimed=apply(statsDone,{type:'claimDaily',id:daily},time+1)
  expect(act(claimed,{type:'claimDaily',id:daily},time+2).ok).toBe(false)
  const award=apply(claimed,{type:'claimAchievement',id:'planted_1'},time+2)
  expect(act(award,{type:'claimAchievement',id:'planted_1'},time+3).ok).toBe(false)
  const tomorrow=reconcile(award,new Date(2026,5,25,12).getTime())
  expect(tomorrow.daily?.date).toBe('2026-06-25')
  expect(tomorrow.daily?.claimed).toEqual([])
  expect(tomorrow.achievements).toContain('planted_1')
})
it('supports all 24 purchases, the level cap and the final warehouse tier',()=>{
  let game={...createGame(0),coins:2_000_000}
  addXP(game,Array.from({length:49},(_,i)=>xpToNext(i+1)).reduce((a,b)=>a+b,0)+10)
  expect(game.level).toBe(50)
  expect(game.xp).toBe(0)
  expect(expansionCosts).toHaveLength(24)
  expect(expansionCosts.slice(8)).toEqual(Array.from({length:16},(_,i)=>14500+i*1750))
  expect(expansionLevels.at(-1)).toBe(50)
  const path=[13,14,9,4,3,2,1,0,5,6,7,8,11,10,15,16,17,18,19,24,23,22,21,20]
  for(const zone of path) game=apply(game,{type:'expand',zone},0)
  expect(game.zones).toHaveLength(25)
  for(let i=0;i<8;i++) game=apply(game,{type:'upgradeWarehouse'},0)
  expect(game.warehouseTier).toBe(8)
  expect(checkSave(game)).toEqual({game})
})
