import { machineQueueCapacity, objectLevel, sharedLevel, speedDuration } from './upgrades'
import { animalIndex, baitIndex, cropIndex, orchardIndex, petIndex, recipeIndex } from '../../data/catalogue'
import { animalYield, climateAt, climateReady, cropYield } from './climate'
import { addXP, awardActivityXP, adjustStock, capacity, hasStock, mission, stat, stockUsed, type Game } from './state'

export type ProductionAction =
  | { type: 'plant'; plot: string; crop: string }
  | { type: 'harvest'; plot: string }
  | { type: 'feed' | 'collectAnimal'; animal: string }
  | { type: 'enqueue'; machine: string; recipe: string }
  | { type: 'collectJob'; machine: string }
  | { type: 'collectFruit'; object: string }
  | { type: 'feedPet'; animal: string }

export function cycleXP(seconds:number,level:number,minimum:number) {
  return Math.max(minimum,Math.floor(seconds*(60+level)/2700))
}

export function recipeReady(recipe:{id:string;building:string;seconds:number},start:number,seasonLength?:number,upgrade=1){
  const time=speedDuration(recipe.seconds*1000,upgrade)
  const nonFood=['feed','loom','textile_workshop'].includes(recipe.building)||baitIndex[recipe.id]
  return nonFood ? start+time : climateReady(start,time,'food',seasonLength)
}

export function production(game: Game, action: ProductionAction, now: number): string | undefined {
  switch (action.type) {
    case 'collectFruit': {
      const object=game.objects.find(row=>row.id===action.object)
      const orchard=object && orchardIndex[object.definition]
      if(!object || !orchard) return 'unknown'
      if(object.ready===undefined || object.ready>now) return 'not-ready'
      if(stockUsed(game)+2>capacity(game)) return 'full'
      adjustStock(game,{[orchard.id]:2},1)
      awardActivityXP(game,cycleXP(orchard.seconds,orchard.level,1),object,'harvest',object.id)
      const season=climateAt(object.ready).season
      if(season==='spring'||season==='summer') stat(game,'warmHarvest')
      object.ready=climateReady(now,speedDuration(orchard.seconds*1000,sharedLevel(game,'orchard')),'orchard')
      object.climate=1
      stat(game,'harvested')
      return
    }
    case 'feedPet': {
      const animal=game.herd.find(row=>row.id===action.animal)
      const pet=animal&&petIndex[animal.species]
      if(!animal||!pet) return 'unknown'
      if(animal.petFed!==undefined&&animal.petFed+21600000>now) return 'not-ready'
      if(!hasStock(game,{[pet.food]:1})) return 'no-stock'
      adjustStock(game,{[pet.food]:1},-1)
      animal.petFed=now
      animal.bond=(animal.bond??0)+2
      addXP(game,5)
      return
    }
    case 'plant': {
      const plot = game.objects.find(item => item.id === action.plot && item.definition === 'plot')
      const crop = cropIndex[action.crop]
      if (!plot || !crop) return 'unknown'
      if (crop.level > game.level) return 'locked'
      if (plot.plant) return 'occupied'
      if (!hasStock(game, { [crop.id]: 1 })) return 'no-stock'
      adjustStock(game, { [crop.id]: 1 }, -1)
      const upgrade=sharedLevel(game,'plot')
      plot.plant = { ...(upgrade>1&&{upgrade}),crop: crop.id, planted: now, ready:climateReady(now,speedDuration(crop.seconds*1000,upgrade),'crop'),climate:1 }
      stat(game,'planted')
      const weather=climateAt(now).weather
      if(weather==='sunny'||weather==='mild') stat(game,'sunnyPlant')
      mission(game,'plant')
      return
    }
    case 'harvest': {
      const plot = game.objects.find(item => item.id === action.plot)
      if (!plot?.plant || now < plot.plant.ready) return 'not-ready'
      const amount=cropYield(plot.plant,plot.id)
      if (stockUsed(game)+amount > capacity(game)) return 'full'
      const crop=cropIndex[plot.plant.crop]
      adjustStock(game, { [crop.id]: amount }, 1)
      awardActivityXP(game,cycleXP(crop.seconds,crop.level,1),plot.plant,'harvest',plot.id)
      const season=climateAt(plot.plant.ready).season
      if(season==='spring'||season==='summer') stat(game,'warmHarvest')
      delete plot.plant
      stat(game,'harvested')
      mission(game,'harvest')
      return
    }
    case 'feed':
    case 'collectAnimal': {
      const animal = game.herd.find(item => item.id === action.animal)
      if (!animal) return 'unknown'
      const species = animalIndex[animal.species]
      if (!species) return 'unknown'
      if (action.type === 'feed') {
        if (animal.ready !== undefined) return 'occupied'
        if (!hasStock(game, { [species.feed]: 1 })) return 'no-stock'
        adjustStock(game, { [species.feed]: 1 }, -1)
        animal.ready = climateReady(now,species.seconds*1000,'animal')
        animal.climate=1
        stat(game,'fed')
        mission(game,'feed')
        return
      }
      if (animal.ready === undefined || animal.ready > now) return 'not-ready'
      const amount=animalYield(animal)
      if (stockUsed(game)+amount > capacity(game)) return 'full'
      adjustStock(game, { [species.product]: amount }, 1)
      awardActivityXP(game,cycleXP(species.seconds,species.level,2),animal,'production',animal.id)
      delete animal.ready
      delete animal.climate
      stat(game,'collected')
      if (species.product === 'egg') mission(game,'egg')
      return
    }
    case 'enqueue': {
      const building = game.objects.find(item => item.id === action.machine)
      const recipe = recipeIndex[action.recipe]
      if (!building || !recipe || recipe.building !== building.definition) return 'unknown'
      if (recipe.level > game.level) return 'locked'
      if (building.jobs.length >= machineQueueCapacity(objectLevel(building),building.queueTier)) return 'queue-full'
      if (!hasStock(game,recipe.inputs)) return 'no-stock'
      const start = Math.max(now,building.jobs.at(-1)?.end ?? now)
      adjustStock(game,recipe.inputs,-1)
      const upgrade=objectLevel(building)
      building.jobs.push({recipe:recipe.id,start,end:recipeReady(recipe,start,undefined,upgrade),climate:1,...(upgrade>1&&{upgrade})})
      return
    }
    case 'collectJob': {
      const building = game.objects.find(item => item.id === action.machine)
      const job = building?.jobs[0]
      if (!building || !job || job.end > now) return 'not-ready'
      const recipe = recipeIndex[job.recipe]
      if (stockUsed(game)+recipe.amount > capacity(game)) return 'full'
      building.jobs.shift()
      adjustStock(game,{ [recipe.id]:recipe.amount },1)
      awardActivityXP(game,cycleXP(recipe.seconds,recipe.level,2),{ready:job.end,climate:job.climate},'production',building.id)
      stat(game,'crafted')
      if (recipe.id === 'bread') mission(game,'bread')
      return
    }
  }
}
