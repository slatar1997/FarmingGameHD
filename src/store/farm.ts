import { create } from 'zustand'
import { act, reconcile, type Action } from '../game/core/actions'
import { createGame, type Game } from '../game/core/state'

let observed=Date.now()
export function observeTime() {
  observed=Math.max(Date.now(),observed)
  return observed
}
type Session = {
  game:Game
  error?:string
  notice:number
  writable:boolean
  command:(action:Action)=>boolean
  refresh:()=>void
  load:(game:Game)=>void
}
export const useFarm = create<Session>((set,get)=>({
  game:reconcile(createGame(Date.now()),Date.now()),
  notice:0,
  writable:false,
  command(action) {
    const session = get()
    if (!session.writable) {
      set({error:'read-only',notice:session.notice+1})
      return false
    }
    const result = act(session.game,action,observeTime())
    set({ game:result.game, error:result.ok?undefined:result.error, notice:session.notice+1 })
    return result.ok
  },
  refresh() {
    const current = get()
    if (!current.writable) return
    const next = reconcile(current.game,observeTime())
    if (next!==current.game) set({game:next})
  },
  load(game) { observed=Math.max(game.lastTime,Date.now());set({game:reconcile(game,observed),error:undefined}) },
}))
