import { coastalAction, isCoastAction, nextCoastUpdate, refreshCoast, type CoastAction } from './coast'
import { challenge, localDay, refreshDaily, type ChallengeAction } from './challenges'
import { management, type ManagementAction } from './management'
import { refreshOrders } from './orders'
import { production, type ProductionAction } from './production'
import { maxLevel } from '../../data/catalogue'
import { addXP, clock, xpToNext, type Game } from './state'

export type Action = ProductionAction | ManagementAction | ChallengeAction | CoastAction
export type Result = { ok: true; game: Game } | { ok: false; game: Game; error: string }
const productionTypes = new Set(['plant','harvest','feed','collectAnimal','enqueue','collectJob','collectFruit','feedPet'])
export function act(game: Game, action: Action, observed: number): Result {
  const now = clock(game,observed)
  const next = structuredClone(game)
  refreshDaily(next,now)
  refreshCoast(next,now)
  let error:string|undefined
  if(isCoastAction(action)) error=coastalAction(next,action,now)
  else if(action.type==='claimDaily'||action.type==='claimAchievement') error=challenge(next,action)
  else if(productionTypes.has(action.type)) error=production(next,action as ProductionAction,now)
  else error=management(next,action as ManagementAction,now)
  if (error) return { ok:false, game, error }
  next.lastTime = now
  if(nextCoastUpdate(next)<=now) refreshCoast(next,now)
  refreshOrders(next,now)
  return { ok:true, game:next }
}
export function reconcile(game: Game, observed: number): Game {
  const now = clock(game,observed)
  const carryXP=game.level<maxLevel && game.xp>=xpToNext(game.level)
  if (!carryXP && nextCoastUpdate(game)>now && game.daily && game.daily.date>=localDay(now) && !game.orders.some(slot=>!slot.order && slot.refillAt<=now)) return game
  const next = structuredClone(game)
  if(carryXP) addXP(next,0)
  refreshCoast(next,now)
  refreshOrders(next,now)
  refreshDaily(next,now)
  next.lastTime = now
  return next
}
