import { achievementIndex, dailyIndex, dailyTasks, recipeIndex } from '../../data/catalogue'
import { addXP, earn, type Game } from './state'

export function localDay(time:number) {
  const date=new Date(time)
  return [date.getFullYear(),date.getMonth()+1,date.getDate()].map(n=>String(n).padStart(2,'0')).join('-')
}
export function refreshDaily(game:Game,now:number) {
  const date=localDay(now)
  if(game.daily && game.daily.date>=date) return
  const eligible=dailyTasks.filter(row=>{
    if(row.stat==='fed'||row.stat==='collected') return game.herd.some(animal=>animal.ready!==undefined)||Object.keys(game.stock).some(id=>recipeIndex[id]?.building==='feed')||game.coins>=10
    if(row.stat==='crafted') return game.objects.some(object=>object.definition==='feed')
    if(row.stat==='orders') return game.orders.some(slot=>slot.order)
    return true
  })
  let seed=Number(date.replaceAll('-',''))^game.rng
  const tasks:string[]=[]
  for(let i=0;i<3 && eligible.length;i++){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0
    const [task]=eligible.splice(seed%eligible.length,1)
    tasks.push(task.id)
  }
  game.daily={date,tasks,baseline:{...game.stats},claimed:[]}
}
export type ChallengeAction={type:'claimDaily'|'claimAchievement';id:string}
export function challenge(game:Game,action:ChallengeAction):string | undefined {
  const daily=action.type==='claimDaily'
  const goal=(daily?dailyIndex:achievementIndex)[action.id]
  const claimed=daily?game.daily?.claimed:game.achievements
  if(!goal||!claimed||daily&&!game.daily?.tasks.includes(action.id)) return 'unknown'
  if(claimed.includes(action.id)) return 'claimed'
  const progress=(game.stats[goal.stat]??0)-(daily?(game.daily?.baseline[goal.stat]??0):0)
  if(progress<goal.threshold) return 'not-ready'
  claimed.push(goal.id)
  earn(game,goal.coins)
  addXP(game,goal.xp)
}
