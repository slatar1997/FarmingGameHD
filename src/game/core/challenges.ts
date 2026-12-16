import { questPrize, questProgress } from './generalQuests'
import { achievementIndex, dailyIndex, dailyTasks, recipeIndex } from '../../data/catalogue'
import { addXP, achievementWood, awardWood, dailyWood, earn, type Game } from './state'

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
export const challengeProgress = (game:Game,stat: keyof Game['stats'],daily:boolean) =>
  (game.stats[stat]??0)-(daily?(game.daily?.baseline[stat]??0):0)

export function hasClaimableReward(game:Game) {
  return Boolean(game.quests?.some(({goal})=>goal&&questProgress(game,goal)>=questPrize(goal).threshold)) || Object.values(achievementIndex).some(goal=>!game.achievements.includes(goal.id)&&challengeProgress(game,goal.stat,false)>=goal.threshold) ||
    Boolean(game.daily?.tasks.some(id=>{
      const goal=dailyIndex[id]
      return !game.daily?.claimed.includes(id)&&challengeProgress(game,goal.stat,true)>=goal.threshold
    }))
}

export function challenge(game:Game,action:ChallengeAction):string | undefined {
  const daily=action.type==='claimDaily'
  const goal=(daily?dailyIndex:achievementIndex)[action.id]
  const claimed=daily?game.daily?.claimed:game.achievements
  if(!goal||!claimed||daily&&!game.daily?.tasks.includes(action.id)) return 'unknown'
  if(claimed.includes(action.id)) return 'claimed'
  if(challengeProgress(game,goal.stat,daily)<goal.threshold) return 'not-ready'
  claimed.push(goal.id)
  earn(game,goal.coins)
  awardWood(game,daily?dailyWood(goal.id):achievementWood(goal.id))
  addXP(game,goal.xp)
}
