import { animals, cropIndex, customers, goodIndex, goods, orchards, recipeIndex } from '../../data/catalogue'
import { capacity, type Game, type Order, type Stock } from './state'

function random(game: Game) {
  game.rng = (Math.imul(game.rng,1664525)+1013904223) >>> 0
  return game.rng / 4294967296
}

export function obtainable(game: Game, id: string, seen = new Set<string>()): boolean {
  const good = goodIndex[id]
  if (!good || good.level > game.level || seen.has(id)) return false
  if (cropIndex[id]) return true
  if (orchards.some(orchard=>orchard.id===id && game.objects.some(object=>object.definition===orchard.building))) return true
  const next = new Set(seen).add(id)
  const recipe = recipeIndex[id]
  if (recipe && game.level >= recipe.level && game.objects.some(object => object.definition === recipe.building)
    && Object.keys(recipe.inputs).every(input => obtainable(game,input,next))) return true
  return animals.some(animal => animal.product === id && animal.level <= game.level &&
    game.herd.some(owned => owned.species === animal.id) && (animal.feed === 'chicken_feed' || obtainable(game,animal.feed,next)))
}

export function reward(lines: Stock): Pick<Order,'coins'|'xp'> {
  const value = Object.entries(lines).reduce((sum,[id,units]) => sum+goodIndex[id].price*units,0)
  return { coins: Math.ceil(value*135/100), xp: Math.max(5,Math.ceil(value/4)) }
}

export function refreshOrders(game: Game, now: number) {
  let choices: string[] | undefined
  for (let i=0; i<game.orders.length; i++) {
    const slot = game.orders[i]
    if (slot.order || slot.refillAt > now) continue
    choices ??= goods.filter(good=>obtainable(game,good.id)).map(good=>good.id)
    if (!choices.length) continue
    const pool = [...choices]
    const possible = customers.filter(customer=>customer.likes.some(item=>pool.includes(item)))
    const customer = possible[Math.floor(random(game)*possible.length)]
    const count = Math.min(pool.length,1+Math.floor(random(game)*3))
    const budget = Math.max(3,Math.floor(capacity(game)/3))
    let lines: Stock = {}
    for (let attempt=0; attempt<6; attempt++) {
      lines = {}
      const candidates = [...pool]
      let remaining = budget
      for (let line=0; line<count; line++) {
        const preferred=line===0 ? candidates.filter(item=>customer?.likes.includes(item)) : []
        const index=preferred.length?candidates.indexOf(preferred[Math.floor(random(game)*preferred.length)]):Math.floor(random(game)*candidates.length)
        const [id] = candidates.splice(index,1)
        const quantity = 1+Math.floor(random(game)*Math.min(6,remaining-(count-line-1)))
        lines[id] = quantity
        remaining -= quantity
      }
      const duplicate = game.orders.some(other => other.order &&
        Object.keys(other.order.lines).length === count && Object.entries(lines).every(([id,n])=>other.order?.lines[id] === n))
      if (!duplicate) break
    }
    slot.order = { lines,...reward(lines),customer:customer?.id }
  }
}
