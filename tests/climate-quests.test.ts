import { expect, it } from 'vitest'
import { act, reconcile, type Action } from '../src/game/core/actions'
import { animalYield, climateAt, climateEpoch, climateReady, climateXP, cropYield, seasonLength, seasons, weatherRules, workRate, type ClimateEvent, type Weather } from '../src/game/core/climate'
import { questPrize, questProgress } from '../src/game/core/generalQuests'
import { recipeReady } from '../src/game/core/production'
import { createGame, type Game } from '../src/game/core/state'
import { naturalTrees, woodYield } from '../src/game/core/trees'
import { checkSave } from '../src/storage/validate'

function apply(game:Game,action:Action,time:number){
  const result=act(game,action,time)
  expect(result.ok,result.ok?'':result.error).toBe(true)
  return result.game
}

const events:ClimateEvent[]=[]
for(let time=climateEpoch;time<climateEpoch+seasonLength*4*12;){
  const event=climateAt(time)
  events.push(event)
  time=event.end
}
const find=(id:Weather)=>events.find(event=>event.weather===id)!

it('tiles the 16-hour season cycle with fixed-duration events and legal transitions',()=>{
  expect(seasonLength).toBe(4*3_600_000)
  for(const [index,season] of seasons.entries()){
    const boundary=climateEpoch+(index+1)*seasonLength
    expect(climateAt(boundary-1)).toMatchObject({season,seasonEnd:boundary})
    expect(climateAt(boundary).season).toBe(seasons[(index+1)%seasons.length])
  }
  expect(seasons.map((_,i)=>climateAt(climateEpoch+i*seasonLength).season)).toEqual(seasons)
  expect(climateAt(climateEpoch+4*seasonLength).season).toBe('spring')
  expect(new Set(events.map(event=>event.weather))).toEqual(new Set(Object.keys(weatherRules)))
  for(const [index,event] of events.entries()){
    expect(event.end-event.start).toBe(weatherRules[event.weather].minutes*60_000)
    expect(event.end).toBeLessThanOrEqual(event.seasonEnd)
    expect(climateAt(event.end-1)).toEqual(event)
    if(events[index+1]) expect(events[index+1].start).toBe(event.end)
    if(event.season==='winter') expect(['rain','drizzle','storm']).not.toContain(event.weather)
    if(event.weather==='rainbow') expect(['rain','storm']).toContain(events[index-1]?.weather)
    if(event.weather==='storm'||event.weather==='heavySnow'){
      expect(events.slice(index+1,index+3).every(next=>!['storm','heavySnow'].includes(next.weather))).toBe(true)
    }
  }
  expect(climateAt(find('storm').start+1000)).toEqual(find('storm'))
})

it('integrates work across weather boundaries and caps combined speed and XP',()=>{
  const snow=find('snow')
  const heavy=find('heavySnow')
  const drizzle=events.find(event=>event.season==='spring'&&event.weather==='drizzle')!
  const summer=events.find(event=>event.season==='summer')!
  expect(workRate(drizzle,'crop')).toBe(1.25)
  expect(workRate(summer,'orchard')).toBe(1.10)
  expect(workRate(heavy,'food')).toBe(1.25)
  expect(workRate(snow,'animal')).toBe(.95)
  expect(workRate(heavy,'animal')).toBe(.90)
  expect(climateReady(heavy.start,45000,'food')).toBe(heavy.start+36000)
  expect(recipeReady({building:'textile_workshop',id:'fabric',seconds:45},heavy.start)).toBe(heavy.start+45000)
  const start=drizzle.end-1000
  const rate=workRate(climateAt(drizzle.end),'crop')
  expect(climateReady(start,3000,'crop')).toBe(drizzle.end+Math.ceil(1750/rate))
  const storm=events.find(event=>event.season==='autumn'&&event.weather==='storm')!
  expect(climateXP(100,{ready:storm.start,climate:1},'harvest','x')).toBe(140)
  const autumnRainbow=events.find(event=>event.season==='autumn'&&event.weather==='rainbow')!
  expect(climateXP(100,{ready:autumnRainbow.start,climate:1},'harvest','x')).toBe(200)
  expect(climateXP(100,{ready:find('cloudy').start,climate:1},'production','x')).toBe(110)
})

it('preserves a rain harvest when storage is full and resolves the same yield and XP after waiting',()=>{
  const rain=find('rain')
  const time=rain.start+1000
  const game=createGame(time)
  const plant={crop:'wheat',planted:time,ready:climateReady(time,30_000,'crop'),climate:1} as const
  const plot=game.objects.find(row=>row.id==='plot-1')!
  for(let i=0;i<200;i++){
    plot.id='test-plot-'+i
    if(cropYield(plant,plot.id)===4) break
  }
  game.missions.push('plant','harvest')
  const planted=apply(game,{type:'plant',plot:plot.id,crop:'wheat'},time)
  expect(checkSave(JSON.parse(JSON.stringify(planted)))).toHaveProperty('game')
  const harvest={type:'harvest',plot:plot.id} as const
  const full={...planted,stock:{wheat:77}}
  expect(act(full,harvest,plant.ready)).toEqual({ok:false,game:full,error:'full'})
  const a=apply(planted,harvest,plant.ready)
  const b=apply(planted,harvest,find('rainbow').end+seasonLength*5)
  expect(a.stock.wheat).toBe(9)
  expect(a.stock).toEqual(b.stock)
  expect(a.xp).toBe(b.xp)
  expect(act(a,harvest,plant.ready+1).ok).toBe(false)
})

it('keeps legacy cycles readable and preserves a climate batch or bonus animal output until it fits',()=>{
  const snow=find('snow'), time=snow.start+1000
  const old=createGame(time)
  old.objects.find(row=>row.id==='plot-1')!.plant={crop:'wheat',planted:time,ready:time+30000}
  expect(checkSave(old)).toHaveProperty('game')
  const ready=climateReady(time,120000,'animal')
  expect(ready-time).toBe(126316)
  const hen=old.herd[0]
  for(let i=0;i<200;i++){
    hen.id='test-hen-'+i
    if(animalYield({...hen,climate:1,ready})===2) break
  }
  const fed=apply(old,{type:'feed',animal:hen.id},time)
  expect(fed.herd[0].ready).toBe(ready)
  expect(animalYield(fed.herd[0])).toBe(2)
  const full={...fed,stock:{wheat:79}}
  expect(act(full,{type:'collectAnimal',animal:hen.id},ready)).toMatchObject({ok:false,error:'full',game:full})
  expect(apply(fed,{type:'collectAnimal',animal:hen.id},ready).stock.egg).toBe(2)

  const heavy=find('heavySnow')
  const bakery={id:'bakery-test',definition:'bakery',x:21,y:24,queueTier:0,jobs:[]}
  const farm=createGame(heavy.start)
  farm.level=2
  farm.objects.push(bakery)
  const queued=apply(farm,{type:'enqueue',machine:bakery.id,recipe:'bread'},heavy.start)
  expect(queued.objects.at(-1)?.jobs[0].end).toBe(heavy.start+36_000)
  expect(checkSave(queued)).toHaveProperty('game')
  const blocked={...queued,stock:{wheat:80}}
  expect(act(blocked,{type:'collectJob',machine:bakery.id},heavy.end)).toMatchObject({ok:false,error:'full',game:blocked})
})

it('weights only eligible rare catches during fog and keeps the saved catch after a weather change',()=>{
  const fog=find('fog'), sunny=find('sunny')
  // A roll between the normal and fog-adjusted perch thresholds selects the rare carp only in fog.
  let seed=0
  while(true){
    const roll=((Math.imul(seed,1664525)+1013904223)>>>0)/4294967296
    if(roll>.58&&roll<.62) break
    seed++
  }
  function cast(time:number){
    const game=createGame(time,seed)
    game.level=8
    game.coast={fishing:{rod:0,cooldown:0}}
    game.stock.crumb_bait=1
    return apply(game,{type:'castLine',bait:'crumb_bait'},time)
  }
  expect(cast(sunny.start).coast?.fishing?.catch?.fish).toBe('pond_perch')
  const misty=cast(fog.start)
  expect(misty.coast?.fishing?.catch?.fish).toBe('silver_carp')
  const restored=reconcile(misty,fog.end+seasonLength)
  expect(restored.coast?.fishing?.catch).toEqual(misty.coast?.fishing?.catch)
})

it('gathers finite wood atomically, frees the tile and protects orchard and decorative objects',()=>{
  const tree=naturalTrees[0],time=climateEpoch
  const game={...createGame(time),missions:['sell'] as Game['missions']}
  const place={type:'place',definition:'plot',at:{x:tree.x,y:tree.y}} as const
  const chop={type:'clearTree',tree:tree.id} as const
  expect(act(game,place,time)).toMatchObject({ok:false,error:'tree-block'})
  const full={...game,stock:{wheat:80,wood:100}}
  expect(act(full,chop,time)).toMatchObject({ok:false,error:'materials-full',game:full})
  const cleared=apply(game,chop,time)
  expect(cleared.stock.wood).toBe(woodYield(tree))
  const loaded=JSON.parse(JSON.stringify(cleared)) as Game
  expect(checkSave(loaded)).toHaveProperty('game')
  const later=time+seasonLength*5
  expect(act(loaded,chop,later).ok).toBe(false)
  expect(apply(loaded,place,later).objects.at(-1)).toMatchObject(place.at)
  expect(apply(loaded,{type:'sell',item:'wood',count:1},later).coins).toBe(cleared.coins+3)
  expect(act(loaded,{type:'clearTree',tree:'apple'},later).ok).toBe(false)
  const covered={...game,objects:[...game.objects,{...place.at,id:'decor-test',definition:'decor_oak',jobs:[],queueTier:0}]}
  expect(act(covered,chop,time).ok).toBe(false)
  const retained=apply(covered,{type:'move',object:'decor-test',at:place.at},time)
  expect(retained.clearedTrees).toContain(tree.id)
  const moved=apply(covered,{type:'move',object:'decor-test',at:{x:20,y:24}},time)
  expect(moved.clearedTrees).toContain(tree.id)
})

it('generates three feasible quests deterministically and persists completion and skip timers offline',()=>{
  let time=climateEpoch
  let game=reconcile(createGame(time),time)
  for(let tries=0;tries<20&&!game.quests?.some(slot=>slot.goal?.kind==='planted');tries++){
    time+=60000
    game=reconcile(createGame(time),time)
  }
  expect(game.quests).toHaveLength(3)
  expect(reconcile(createGame(time),time).quests).toEqual(game.quests)
  const index=game.quests!.findIndex(slot=>slot.goal?.kind==='planted')
  expect(index).toBeGreaterThanOrEqual(0)
  const slot=game.quests![index]
  const goal=slot.goal!
  const prize=questPrize(goal)
  expect(game.quests!.some(candidate=>candidate.goal?.kind==='fishCaught')).toBe(false)
  const claim={type:'claimQuest',slot:index,revision:slot.revision} as const
  expect(act(game,claim,time)).toMatchObject({ok:false,error:'not-ready'})
  for(let i=1;i<=prize.threshold;i++) game=apply(game,{type:'plant',plot:'plot-'+i,crop:'wheat'},time)
  expect(questProgress(game,goal)).toBe(prize.threshold)
  const claimed=apply(game,claim,time)
  expect(claimed.coins-game.coins).toBe(prize.coins)
  expect(act(claimed,claim,time).ok).toBe(false)
  expect(checkSave(claimed)).toHaveProperty('game')
  const woodGoal={kind:'woodGathered',level:1,baseline:0}
  const slots=claimed.quests!.map((slot,i)=>i===index?{...slot,goal:woodGoal}:slot)
  expect(checkSave({...claimed,quests:slots})).toHaveProperty('game')
  expect(reconcile(claimed,time+59_999).quests![index].goal).toBeUndefined()
  const next=reconcile(JSON.parse(JSON.stringify(claimed)),time+60_000)
  expect(next.quests![index].goal).toBeDefined()
  expect(act(next,claim,time+60_000).ok).toBe(false)
  const skipped=apply(next,{type:'skipQuest',slot:index,revision:next.quests![index].revision},time+60_000)
  expect(skipped.coins).toBe(next.coins)
  expect(reconcile(skipped,time+179_999).quests![index].goal).toBeUndefined()
  expect(reconcile(skipped,time+180_000).quests![index].goal).toBeDefined()
})
