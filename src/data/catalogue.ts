import { timberTrees } from './timber'
import raw from './catalogue.json'
import coastal from './coast.json'
import progression from './progression.json'
import { spritePath } from './spritePaths'

export type Orchard = { id: string; building: string; seconds: number; level: number }
export type Pet = { id: string; name: Name; level: number; cost: number; food: string }
export type Customer = { id: string; name: Name; likes: string[] }
export type Counter = 'planted'|'harvested'|'fed'|'collected'|'crafted'|'orders'|'sold'|'earned'|'spent'|'decorated'|'expanded'
export type Goal = { id: string; stat: Counter; name: Name; threshold: number; coins: number; xp: number }
export type Name = readonly string[]
export type Crop = { id: string; name: Name; seconds: number; price: number; level: number; color: string }
export type Animal = { id: string; name: Name; seconds: number; cost: number; level: number; feed: string; product: string; shelter: string }
export type Building = { id: string; name: Name; kind: string; size: number; cost: number; level: number; sprite: string }
export type Good = { id: string; name: Name; price: number; level: number; sprite: string }
export type Recipe = { id: string; building: string; amount: number; inputs: Record<string, number>; seconds: number; level: number }
export const crops: Crop[] = raw.crops
export const animals: Animal[] = raw.animals
export const buildings: Building[] = [...raw.buildings,...timberTrees.map(tree=>({...tree,kind:'timber',size:1}))]
export const timberIndex=Object.assign(Object.create(null),Object.fromEntries(timberTrees.map(tree=>[tree.id,tree]))) as Record<string,typeof timberTrees[number]>
export const coast = coastal
export type CoastFacility = keyof typeof coast.facilities
export const originalRecipes = raw.recipes as unknown as Recipe[]
export const recipes = [...originalRecipes,...coast.recipes as unknown as Recipe[]]
export const goods: Good[] = [...crops.map(crop => ({ ...crop, sprite: crop.id })), ...raw.goods,...coast.goods, ...[...coast.fish,...coast.bait].map(row=>({ ...row,sprite:row.id }))]
export const orchards: Orchard[] = raw.orchards
export const pets: Pet[] = raw.pets
export const customers: Customer[] = raw.customers
export const achievements = raw.achievements as Goal[]
export const dailyTasks = raw.dailyTasks as Goal[]
export const maxLevel = raw.maxLevel
export const levels = progression.levels
export const missions = progression.missions
export function byId<T extends { id: string }>(rows: T[]): Record<string, T> {
  return Object.assign(Object.create(null), Object.fromEntries(rows.map(row => [row.id, row])))
}
export const fishIndex = byId(coast.fish)
export const baitIndex = byId(coast.bait)
export const cropIndex = byId(crops)
export const buildingIndex = byId(buildings)
export const animalIndex = byId(animals)
export const goodIndex = byId(goods)
export const recipeIndex = byId(recipes)
export const orchardIndex = Object.assign(Object.create(null),Object.fromEntries(orchards.map(row=>[row.building,row]))) as Record<string,Orchard>
export const petIndex = byId(pets)
export const customerIndex = byId(customers)
export const achievementIndex = byId(achievements)
export const dailyIndex = byId(dailyTasks)
export const missionIndex = byId(missions)
export const seedPrice = (crop: Crop) => crop.price*2
export const starterFeedPrice = 10
export const previousXPToNext = (level:number) => 50*level+15*level*(level-1)

export function validateCatalogue() {
  for (const rows of [crops, animals, buildings, goods, recipes, orchards, pets]) {
    const ids = new Set<string>()
    for (const row of rows) {
      if (!/^[a-z][a-z0-9_]*$/.test(row.id) || ids.has(row.id) || !Number.isInteger(row.level) || row.level < 1 || row.level > maxLevel) {
        throw Error('Invalid catalogue entry: ' + row.id)
      }
      ids.add(row.id)
    }
  }
  for (const recipe of recipes) {
    if (buildingIndex[recipe.building]?.kind !== 'machine' || !goodIndex[recipe.id]
      || recipe.level < Math.max(buildingIndex[recipe.building].level, goodIndex[recipe.id].level)
      || !Number.isInteger(recipe.amount) || recipe.amount < 1 || recipe.seconds <= 0) throw Error('Invalid recipe: ' + recipe.id)
    for (const [id, count] of Object.entries(recipe.inputs)) {
      if (!goodIndex[id] || goodIndex[id].level > recipe.level || !Number.isInteger(count) || count < 1 || recipe.id === id) throw Error('Invalid ingredient: ' + id)
    }
  }
  for (const animal of animals) {
    if (buildingIndex[animal.shelter]?.kind !== 'shelter' || !goodIndex[animal.product] || !recipeIndex[animal.feed]
      || Math.max(buildingIndex[animal.shelter].level, recipeIndex[animal.feed].level) > animal.level) throw Error('Invalid animal: ' + animal.id)
  }
  for (const orchard of orchards) {
    if (buildingIndex[orchard.building]?.kind !== 'orchard' || goodIndex[orchard.id]?.level !== orchard.level
      || buildingIndex[orchard.building].level !== orchard.level || orchard.seconds <= 0) throw Error('Invalid orchard: ' + orchard.id)
  }
  for (const pet of pets) {
    if (!goodIndex[pet.food] || goodIndex[pet.food].level > pet.level) throw Error('Invalid pet food: ' + pet.id)
  }
  for (const customer of customers) {
    if (!customer.likes.length || customer.likes.some(id=>!goodIndex[id])) throw Error('Invalid customer: ' + customer.id)
  }
  for (const goals of [achievements,dailyTasks]) {
    if (new Set(goals.map(goal=>goal.id)).size !== goals.length
      || goals.some(goal=>![goal.threshold,goal.coins,goal.xp].every(n=>Number.isSafeInteger(n)&&n>0))) throw Error('Invalid challenge rewards')
  }
  if (crops.length !== 25 || orchards.length !== 8 || animals.length !== 8 || pets.length !== 4
    || buildings.filter(row=>row.kind==='machine').length !== 15 || buildings.filter(row=>row.kind==='decoration').length !== 60
    || originalRecipes.length !== 80 || coast.recipes.length!==4 || coast.fish.length!==6 || recipes.filter(row=>row.building==='feed').length !== 8
    || customers.length !== 20 || achievements.length !== 50 || maxLevel !== 50) throw Error('Incomplete P2 catalogue')
  if(levels.length!==maxLevel || levels.some((row,index)=>row.level!==index+1 ||
    row.nextXP!==previousXPToNext(row.level)-6*Math.max(0,row.level-10)**2 || row.reward!==20*row.level)) throw Error('Invalid level progression')
  if(missions.length!==10 || Object.keys(missionIndex).length!==10 || missions.some(row=>row.coins!==20||row.xp!==10)) throw Error('Invalid mission reward data')
  for (const entry of [...buildings,...goods]) if(!spritePath(entry.sprite)) throw Error('Unmapped art: ' + entry.id)
  for (const creature of [...animals,...pets]) for (let stage=0;stage<3;stage++) {
    if(!spritePath(creature.id+'-'+stage)) throw Error('Unmapped animated frame: ' + creature.id)
  }
  for(const fish of coast.fish) {
    if(!baitIndex[fish.bait] || !coast.rods[fish.rod] ||
      fish.level<Math.max(coast.rods[fish.rod].level,baitIndex[fish.bait].level) ||
      fish.price<=baitIndex[fish.bait].cost || fish.weight<1) throw Error('Invalid catch: '+fish.id)
  }
  const visited = new Set<string>()
  function visit(id: string, path: Set<string>) {
    if (path.has(id)) throw Error('Recipe dependency cycle: ' + id)
    if (visited.has(id)) return
    const next = new Set(path).add(id)
    for (const ingredient of Object.keys(recipeIndex[id]?.inputs ?? {})) visit(ingredient, next)
    visited.add(id)
  }
  for (const recipe of recipes) visit(recipe.id, new Set())
}
