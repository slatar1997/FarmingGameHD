import { production, type ProductionAction } from './production'
import { clock, type Game } from './state'

export type Action = ProductionAction
export type Result = { ok: true; game: Game } | { ok: false; game: Game; error: string }
export function act(game: Game, action: Action, observed: number): Result {
  const now = clock(game,observed)
  const next = structuredClone(game)
  const error = production(next,action,now)
  if (error) return { ok:false, game, error }
  next.lastTime = now
  return { ok:true, game:next }
}
