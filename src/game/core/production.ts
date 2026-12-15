import { animalIndex, cropIndex, orchardIndex, petIndex, recipeIndex } from '../../data/catalogue'
import { addXP, adjustStock, capacity, hasStock, mission, stat, stockUsed, type Game } from './state'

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

export function production(game: Game, action: ProductionAction, now: number): string | undefined {
  switch (action.type) {
    case 'collectFruit': {
      const object=game.objects.find(row=>row.id===action.object)
      const orchard=object && orchardIndex[object.definition]
      if(!object || !orchard) return 'unknown'
      if(object.ready===undefined || object.ready>now) return 'not-ready'
      if(stockUsed(game)+2>capacity(game)) return 'full'
      adjustStock(game,{[orchard.id]:2},1)
      object.ready=now+orchard.seconds*1000
      stat(game,'harvested')
      addXP(game,cycleXP(orchard.seconds,orchard.level,1))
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
      plot.plant = { crop: crop.id, planted: now, ready: now+crop.seconds*1000 }
      stat(game,'planted')
      mission(game,'plant')
      return
    }
    case 'harvest': {
      const plot = game.objects.find(item => item.id === action.plot)
      if (!plot?.plant || now < plot.plant.ready) return 'not-ready'
      if (stockUsed(game)+2 > capacity(game)) return 'full'
      const crop=cropIndex[plot.plant.crop]
      adjustStock(game, { [crop.id]: 2 }, 1)
      delete plot.plant
      addXP(game,cycleXP(crop.seconds,crop.level,1))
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
        animal.ready = now+species.seconds*1000
        stat(game,'fed')
        mission(game,'feed')
        return
      }
      if (animal.ready === undefined || animal.ready > now) return 'not-ready'
      if (stockUsed(game)+1 > capacity(game)) return 'full'
      adjustStock(game, { [species.product]: 1 }, 1)
      delete animal.ready
      addXP(game,cycleXP(species.seconds,species.level,2))
      stat(game,'collected')
      if (species.product === 'egg') mission(game,'egg')
      return
    }
    case 'enqueue': {
      const building = game.objects.find(item => item.id === action.machine)
      const recipe = recipeIndex[action.recipe]
      if (!building || !recipe || recipe.building !== building.definition) return 'unknown'
      if (recipe.level > game.level) return 'locked'
      if (building.jobs.length >= 2+building.queueTier) return 'queue-full'
      if (!hasStock(game,recipe.inputs)) return 'no-stock'
      const start = Math.max(now,building.jobs.at(-1)?.end ?? now)
      adjustStock(game,recipe.inputs,-1)
      building.jobs.push({ recipe:recipe.id, start, end:start+recipe.seconds*1000 })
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
      addXP(game,cycleXP(recipe.seconds,recipe.level,2))
      stat(game,'crafted')
      if (recipe.id === 'bread') mission(game,'bread')
      return
    }
  }
}
