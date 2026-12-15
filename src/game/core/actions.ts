import { challenge, localDay, refreshDaily, type ChallengeAction } from './challenges'
import { management, type ManagementAction } from './management'
import { refreshOrders } from './orders'
import { production, type ProductionAction } from './production'
import { maxLevel } from '../../data/catalogue'
import { addXP, clock, xpToNext, type Game } from './state'

export type Action = ProductionAction | ManagementAction | ChallengeAction
export type Result = { ok: true; game: Game } | { ok: false; game: Game; error: string }
const productionTypes = new Set(['plant','harvest','feed','collectAnimal','enqueue','collectJob','collectFruit','feedPet'])
export function act(game: Game, action: Action, observed: number): Result {
  const now = clock(game,observed)
  const next = structuredClone(game)
  refreshDaily(next,now)
  const error = action.type==='claimDaily'||action.type==='claimAchievement' ? challenge(next,action) : productionTypes.has(action.type) ? production(next,action as ProductionAction,now) : management(next,action as ManagementAction,now)
  if (error) return { ok:false, game, error }
  next.lastTime = now
  refreshOrders(next,now)
  return { ok:true, game:next }
}
export function reconcile(game: Game, observed: number): Game {
  const now = clock(game,observed)
  const carryXP=game.level<maxLevel && game.xp>=xpToNext(game.level)
  if (!carryXP && game.daily && game.daily.date>=localDay(now) && !game.orders.some(slot=>!slot.order && slot.refillAt<=now)) return game
  const next = structuredClone(game)
  if(carryXP) addXP(next,0)
  refreshOrders(next,now)
  refreshDaily(next,now)
  next.lastTime = now
  return next
}
