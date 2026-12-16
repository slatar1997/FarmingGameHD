const minute=60_000
export const seasonLength=4*60*minute
export const legacySeasonLength=12*60*minute
export const climateEpoch=Date.UTC(2026,0,1)

export const seasons=['spring','summer','autumn','winter'] as const
export type Season=typeof seasons[number]
export const weatherRules={
  sunny:{minutes:30},
  mild:{minutes:25,crop:10},
  cloudy:{minutes:20,productionXP:.10},
  drizzle:{minutes:10,crop:15},
  rain:{minutes:8,cropBonus:.15,wet:true},
  storm:{minutes:3,harvestXP:.25,severe:true,wet:true},
  rainbow:{minutes:5,allXP:1},
  fog:{minutes:15,rareFish:.25},
  snow:{minutes:10,animal:-5,animalBonus:.15},
  heavySnow:{minutes:5,animal:-10,food:15,severe:true},
} as const
export type Weather=keyof typeof weatherRules
type Effects=Partial<Record<'crop'|'orchard'|'animal'|'food'|'productionXP'|'harvestXP'|'allXP'|'cropBonus'|'animalBonus'|'rareFish',number>>
type TimedWeather=Effects & {minutes:number;wet?:boolean;severe?:boolean}
export function weatherEffects(id:Weather):Effects{
  const rule:TimedWeather=weatherRules[id]
  return rule
}
export const seasonRules:Record<Season,Effects>={
  spring:{crop:10},summer:{orchard:10},autumn:{harvestXP:.15},winter:{food:10},
}

const weights:Record<Season,Partial<Record<Weather,number>>>={
  spring:{sunny:20,mild:35,cloudy:20,drizzle:17,rain:11,storm:3,rainbow:17,fog:9},
  summer:{sunny:45,mild:22,cloudy:12,drizzle:8,rain:8,storm:4,rainbow:18,fog:4},
  autumn:{sunny:19,mild:14,cloudy:32,drizzle:16,rain:12,storm:4,rainbow:14,fog:17},
  winter:{sunny:16,mild:12,cloudy:25,fog:15,snow:26,heavySnow:7},
}

export type ClimateEvent={season:Season;weather:Weather;start:number;end:number;seasonEnd:number}

/** Independent of the farm RNG, so querying a forecast never changes other outcomes. */
function chance(key:string){
  let hash=2166136261
  for(let i=0;i<key.length;i++) hash=Math.imul(hash^key.charCodeAt(i),16777619)
  hash=Math.imul(hash^(hash>>>16),0x45d9f3b)
  hash=Math.imul(hash^(hash>>>16),0x45d9f3b)
  return ((hash^(hash>>>16))>>>0)/0x100000000
}

type Choice={id:Weather;minutes:number;wet:boolean;severe:boolean;weight:number}
const choicesBySeason=new Map<Season,(remaining:number,wet:boolean,cooldown:number)=>Choice[]>()
function eligibleFor(season:Season){
  const cached=choicesBySeason.get(season)
  if(cached) return cached
  const choices=(Object.keys(weights[season]) as Weather[]).map(id=>{
    const rule=weatherRules[id]
    return {id,minutes:rule.minutes,wet:'wet' in rule,severe:'severe' in rule,weight:weights[season][id]!}
  })
  // Find valid tilings of the remaining time so events always retain their full duration.
  const memo=new Map<number,Choice[]>()
  const eligible=(remaining:number,wet:boolean,cooldown:number):Choice[]=>{
    const key=remaining*6+Number(wet)*3+cooldown
    const saved=memo.get(key)
    if(saved) return saved
    const valid=choices.filter(choice=>{
      if(choice.minutes>remaining || choice.id==='rainbow'&&!wet) return false
      // Leave a minimum calm interval before the next season, whose schedule is independent.
      if(choice.severe && (cooldown>0 || remaining-choice.minutes<30)) return false
      return choice.minutes===remaining ||
        eligible(remaining-choice.minutes,choice.wet,choice.severe?2:Math.max(0,cooldown-1)).length>0
    })
    memo.set(key,valid)
    return valid
  }
  choicesBySeason.set(season,eligible)
  return eligible
}

const schedules=new Map<string,ClimateEvent[]>()
function schedule(index:number,length:number){
  const key=length+':'+index
  const existing=schedules.get(key)
  if(existing) return existing
  const season=seasons[((index%seasons.length)+seasons.length)%seasons.length]
  const eligible=eligibleFor(season)
  const start=climateEpoch+index*length
  const seasonEnd=start+length
  const events:ClimateEvent[]=[]
  let remaining=length/minute, wet=false, cooldown=0
  let last:Weather|undefined
  while(remaining>0){
    const candidates=eligible(remaining,wet,cooldown)
    const weight=(choice:Choice)=>choice.weight*(choice.id===last?0.55:1)
    let roll=chance(`weather-v1:${index}:${remaining}`)*candidates.reduce((sum,next)=>sum+weight(next),0)
    const choice=candidates.find(next=>(roll-=weight(next))<0)??candidates.at(-1)!
    const end=seasonEnd-(remaining-choice.minutes)*minute
    events.push({season,weather:choice.id,start:seasonEnd-remaining*minute,end,seasonEnd})
    remaining-=choice.minutes
    wet=choice.wet
    cooldown=choice.severe?2:Math.max(0,cooldown-1)
    last=choice.id
  }
  if(schedules.size>=16) schedules.delete(schedules.keys().next().value!)
  schedules.set(key,events)
  return events
}

export function climateAt(time:number,length=seasonLength):ClimateEvent{
  const index=Math.floor((time-climateEpoch)/length)
  return schedule(index,length).find(event=>time<event.end)!
}

type Work='crop'|'orchard'|'animal'|'food'
export function workRate(event:ClimateEvent,work:Work){
  const seasonal:Partial<Record<Work,number>>=seasonRules[event.season]
  const weather:Partial<Record<Work,number>>=weatherEffects(event.weather)
  return 1+Math.min(25,(seasonal[work]??0)+(weather[work]??0))/100
}

/** Work is committed as an absolute timestamp, integrating weather/season boundaries in order. */
export function climateReady(start:number,baseMs:number,work:Work,length=seasonLength){
  let remaining=baseMs
  let time=start
  while(remaining>0){
    const event=climateAt(time,length)
    const rate=workRate(event,work)
    const interval=event.end-time
    if(remaining<=interval*rate) return time+Math.ceil(remaining/rate-1e-7)
    remaining-=interval*rate
    time=event.end
  }
  return time
}

export type ClimateVersion=1
type OutputCycle={ready?:number; climate?:ClimateVersion}
export function cropYield(cycle:OutputCycle,key:string){
  const probability=cycle.climate && cycle.ready!==undefined?weatherEffects(climateAt(cycle.ready).weather).cropBonus??0:0
  return chance(`crop:${key}:${cycle.ready}`)<probability?4:2
}
export function animalYield(animal:OutputCycle & {id:string}){
  const probability=animal.climate && animal.ready!==undefined?weatherEffects(climateAt(animal.ready).weather).animalBonus??0:0
  return chance(`animal:${animal.id}:${animal.ready}`)<probability?2:1
}

export function climateXP(base:number,cycle:OutputCycle,activity:'harvest'|'production'|'fishing',key:string){
  if(!cycle.climate || cycle.ready===undefined) return base
  const event=climateAt(cycle.ready)
  const seasonal:Effects=seasonRules[event.season]
  const weather=weatherEffects(event.weather)
  const bonus=(weather.allXP??0)+(activity==='harvest'?(seasonal.harvestXP??0)+(weather.harvestXP??0):
    activity==='production'?weather.productionXP??0:0)
  const total=base*Math.min(2,1+bonus)
  const whole=Math.floor(total)
  return whole+Number(chance(`xp:${activity}:${key}:${cycle.ready}`)<total-whole)
}
