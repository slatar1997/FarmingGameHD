import { timberTrees } from '../src/data/timber'
import { listingPrice } from '../src/game/core/coast'
import { materialCosts, materialLevels, materialTiers, upgradeQuote, woodPrice } from '../src/game/core/upgrades'
import { pathToFileURL } from 'node:url'
import { achievements, animals, buildingIndex, buildings, coast, crops, dailyTasks, goodIndex, goods, levels, maxLevel, missions, orchards, recipeIndex, recipes, seedPrice, starterFeedPrice, validateCatalogue } from '../src/data/catalogue'
import { obtainable, orderLineLimit, refreshOrders, reward } from '../src/game/core/orders'
import { cycleXP } from '../src/game/core/production'
import { climateAt, climateEpoch, seasonLength, weatherEffects, workRate } from '../src/game/core/climate'
import { naturalTrees, woodYield } from '../src/game/core/trees'
import { createGame, expansionCosts, expansionLevels, queueCosts, queueLevels, warehouseCosts, warehouseLevels, warehouseTiers, type Stock } from '../src/game/core/state'

const value = (stock: Stock) => Object.entries(stock).reduce((sum,[id,count]) => sum + goodIndex[id].price*count,0)
const rate = (net:number,seconds:number) => net*60/seconds
const payback = (investment:number,net:number,seconds:number) => net>0?Math.ceil(investment/net)*seconds/60:null
const ownership = (level:number) => {
  const game=createGame(0)
  game.level=level
  const rod=coast.rods.filter(row=>row.level<=level).length-1
  if(rod>=0) game.coast={fishing:{rod,cooldown:0}}
  game.objects=buildings.filter(row=>row.level<=level).map(row=>({id:row.id,definition:row.id,x:0,y:0,jobs:[],queueTier:0}))
  game.herd=animals.filter(row=>row.level<=level).map(row=>({id:row.id,species:row.id,shelter:row.shelter}))
  return game
}

export function auditEconomy() {
  validateCatalogue()
  const issues:string[]=[]
  const cropRows=crops.map(crop=>{
    const {id,level,seconds,price}=crop
    const purchasedSeedCost=seedPrice(crop)
    return {id,level,seconds,harvestValue:2*price,purchasedSeedCost,retainedSeedCost:price,
      purchasedNet:2*price-purchasedSeedCost,net:price,profitPerMinute:rate(price,seconds),xp:cycleXP(seconds,level,1)}
  })
  const fishRows=coast.fish.map(fish=>{
    const bait=coast.bait.find(row=>row.id===fish.bait)!
    const seconds=bait.seconds+bait.rest
    const net=fish.price-bait.cost
    if(net<=0) issues.push(`Unprofitable catch: ${fish.id}`)
    return {...fish,seconds,baitCost:bait.cost,net,profitPerMinute:rate(net,seconds)}
  })
  const orchardRows=orchards.map(({id,building,level,seconds})=>{
    const investment=buildingIndex[building].cost
    const net=2*goodIndex[id].price
    return {id,level,investment,seconds,net,profitPerMinute:rate(net,seconds),recoveryMinutes:payback(investment,net,seconds),xp:cycleXP(seconds,level,1)}
  })
  const animalRows=animals.map(({id,shelter,level,cost,seconds,feed,product})=>{
    const recipe=recipeIndex[feed]
    const feedCost=goodIndex[feed].price
    const revenue=goodIndex[product].price
    const net=revenue-feedCost
    const shelterCost=buildingIndex[shelter].cost
    const firstCost=cost+shelterCost
    return {id,level,seconds,animalCost:cost,shelterCost,feedCost,feedInputCostPerUnit:value(recipe.inputs)/recipe.amount,
      revenue,net,marketFeedNet:id==='chicken'?revenue-starterFeedPrice:null,xp:cycleXP(seconds,level,2),
      profitPerMinute:rate(net,seconds),recoveryMinutes:payback(firstCost,net,seconds),
      fullShelterRecoveryMinutes:payback(shelterCost+cost*4,net*4,seconds)}
  })
  const recipeRows=recipes.map(({id,building,level,inputs,amount,seconds})=>{
    const inputCost=value(inputs)
    const revenue=goodIndex[id].price*amount
    const net=revenue-inputCost
    return {id,building,level,inputs,amount,seconds,inputCost,revenue,net,profitPerMinute:rate(net,seconds),
      xp:cycleXP(seconds,level,2),orderNet:reward({[id]:amount}).coins-inputCost,
      recoveryMinutes:payback(buildingIndex[building].cost,net,seconds)}
  })
  const machineRows=buildings.filter(row=>row.kind==='machine').map(({id,level,cost})=>{
    const positive=recipeRows.filter(recipe=>recipe.building===id&&recipe.recoveryMinutes!==null)
    const rank=(a:typeof positive[number],b:typeof positive[number])=>a.recoveryMinutes!-b.recoveryMinutes!
    const atUnlock=positive.filter(recipe=>recipe.level<=level).sort(rank)[0]
    const best=positive.sort(rank)[0]
    if(!atUnlock) issues.push(`No profitable recipe at machine unlock: ${id}`)
    return {id,level,cost,atUnlock:atUnlock?.id,unlockRecoveryMinutes:atUnlock?.recoveryMinutes,
      best:best?.id,bestRecoveryMinutes:best?.recoveryMinutes}
  })
  for(const row of [...animalRows,...recipeRows]) if(row.net<=0) issues.push(`Unprofitable: ${row.id} (${row.net})`)
  for(const row of cropRows) {
    if(row.purchasedNet<0) issues.push(`Cannot break even after purchasing seed: ${row.id}`)
    if(reward({[row.id]:1}).coins>row.purchasedSeedCost) issues.push(`Direct order arbitrage: ${row.id}`)
  }
  if(reward({chicken_feed:1}).coins>starterFeedPrice || animalRows.find(row=>row.id==='chicken')!.marketFeedNet!<=0)
    issues.push('Invalid starter feed purchase margin')
  const unlocked=new Map(levels.map(({level})=>[level,ownership(level)]))
  for(const row of goods) {
    if(row.id!=='wood'&&!obtainable(unlocked.get(row.level)!,row.id)) issues.push(`Unavailable or cyclic at unlock: ${row.id}`)
  }
  const milestones=[1,10,20,35,50].map(level=>{
    const game=unlocked.get(level)!
    refreshOrders(game,0)
    for(const {order} of game.orders) {
      if(!order || Object.entries(order.lines).some(([item,n])=>!obtainable(game,item)||n>orderLineLimit(item)) || order.coins<=value(order.lines)
        || Object.values(order.lines).reduce((sum,n)=>sum+n,0)>warehouseTiers[0]) issues.push(`Unviable order at level ${level}`)
    }
    return {level,xpToNext:level<maxLevel?levels[level-1].nextXP:0,
      cumulativeXP:levels.slice(0,level-1).reduce((sum,row)=>sum+row.nextXP,0),
      availableGoods:goods.filter(row=>obtainable(game,row.id)).length,
      availableRecipes:recipeRows.filter(row=>row.level<=level).length,
      landCostAtLevel:expansionCosts.filter((_,index)=>expansionLevels[index]<=level).at(-1)??0,
      warehouseCapacity:warehouseTiers[warehouseLevels.filter(unlock=>unlock<=level).length]}
  })
  const sampleMs=seasonLength*4*16
  const effects={cropWork:0,bonusCropWork:0,animalWork:0,bonusAnimalWork:0,foodWork:0}
  for(let time=climateEpoch;time<climateEpoch+sampleMs;){
    const event=climateAt(time)
    const fraction=(event.end-time)/sampleMs
    const bonus=weatherEffects(event.weather)
    const crops=workRate(event,'crop')*fraction
    const animals=workRate(event,'animal')*fraction
    effects.cropWork+=crops
    effects.bonusCropWork+=crops*(bonus.cropBonus??0)
    effects.animalWork+=animals
    effects.bonusAnimalWork+=animals*(bonus.animalBonus??0)
    effects.foodWork+=workRate(event,'food')*fraction
    time=event.end
  }
  const climate={cropNetMultiplier:effects.cropWork+2*effects.bonusCropWork,
    animalRevenueMultiplier:effects.animalWork+effects.bonusAnimalWork,
    foodThroughputMultiplier:effects.foodWork,
    totalWood:naturalTrees.reduce((sum,tree)=>sum+woodYield(tree),0)}
  if(climate.cropNetMultiplier>1.25 || climate.animalRevenueMultiplier>1.10 || climate.foodThroughputMultiplier>1.10)
    issues.push('Climate pushes multi-season throughput above the economy budget')
  const timber=timberTrees.map(tree=>({id:tree.id,level:tree.level,minutes:tree.minutes,wood:tree.yield,
    coinsPerWood:tree.cost/tree.yield,marketNet:tree.yield*goodIndex.wood.price-tree.cost,
    roadsideNet:tree.yield*listingPrice('wood').max-tree.cost}))
  for(const row of timber) if(row.coinsPerWood>=woodPrice||row.marketNet>=0||row.roadsideNet>=0)
    issues.push('Timber supply or resale margin out of range: '+row.id)
  if(listingPrice('wood').max>=woodPrice) issues.push('Direct wood resale arbitrage')
  const upgradeFarm=ownership(maxLevel)
  upgradeFarm.coast!.boat={arrives:0}
  upgradeFarm.coast!.shop=[]
  const targets=['farmhouse','feed','coop','plot','orchard','fish','boat','shop']
  const buildingUpgrades=targets.map(target=>{
    const quotes=Array.from({length:4},(_,index)=>{
      const level=index+1
      const object=upgradeFarm.objects.find(row=>row.id===target&&['farmhouse','feed','coop'].includes(target))
      if(object) object.level=level
      else upgradeFarm.upgrades={...upgradeFarm.upgrades,[target]:level}
      return upgradeQuote(upgradeFarm,target)!
    })
    if(quotes.some((quote,index)=>!quote||!quote.coins||!quote.wood||quote.required>maxLevel||
      (index>0&&quote.coins<=quotes[index-1].coins))) issues.push('Invalid building upgrade ladder: '+target)
    return {target,firstLevel:quotes[0].required,firstCoins:quotes[0].coins,
      firstWithMarketWood:quotes[0].coins+quotes[0].wood*woodPrice,
      totalCoins:quotes.reduce((n,q)=>n+q.coins,0),totalWood:quotes.reduce((n,q)=>n+q.wood,0)}
  })
  return {issues,climate,timber,buildingUpgrades,materials:{materialTiers,materialCosts,materialLevels,woodPrice},crops:cropRows,orchards:orchardRows,animals:animalRows,recipes:recipeRows,fish:fishRows,machines:machineRows,milestones,levels,
    upgrades:{expansionCosts,expansionLevels,queueCosts,queueLevels,warehouseCosts,warehouseLevels,warehouseTiers},
    rewardTables:{missions,dailies:dailyTasks,achievements}}
}

if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
  const audit=auditEconomy()
  if(process.argv.includes('--json')) console.log(JSON.stringify(audit,null,2))
  else {
    console.log(`Checked ${audit.crops.length} crops, ${audit.orchards.length} orchards, ${audit.animals.length} livestock, ${audit.machines.length} machines and ${audit.recipes.length} recipes and ${audit.fish.length} fish.`)
    console.table(audit.milestones)
    console.log('Climate audit over 16 complete cycles',audit.climate)
    console.table(audit.timber)
    console.table(audit.buildingUpgrades)
    for(const issue of audit.issues) console.error(issue)
  }
  process.exitCode=audit.issues.length?1:0
}
