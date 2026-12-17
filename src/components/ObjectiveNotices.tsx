import { useEffect, useMemo, useRef, useState } from 'react'
import { achievementIndex, customerIndex, dailyIndex, goodIndex, missionIndex } from '../data/catalogue'
import { challengeProgress, localDay } from '../game/core/challenges'
import { questPrize, questProgress, questTemplates } from '../game/core/generalQuests'
import { achievementWood, dailyWood, hasStock, optionalWood, quantity, type Game } from '../game/core/state'
import type { Action } from '../game/core/actions'
import { playCue } from '../game/audio'
import { observeTime, useFarm } from '../store/farm'
import { commitObjective } from '../storage/saves'
import type { Preferences } from '../storage/preferences'
import { label, tr, type Locale } from './labels'
import { Icon } from './icons'
import { Sheet, SpriteIcon } from './GameUI'

export type ObjectiveTarget={tab:'missions'|'daily'|'awards'|'general'|'orders';id:string}
type Objective={
  key:string; target:ObjectiveTarget; title:string; progress:number; threshold:number; coins:number;xp:number;wood?:number
  ready:boolean; sprite?:string; action?:Action; items?:{id:string;have:number;need:number}[]
}

function isQuest(entry:Objective){return entry.target.tab==='general'||entry.target.tab==='orders'}

function objectives(game:Game,lang:Locale,now:number):Objective[]{
  const result:Objective[]=[]
  const daily=game.daily
  if(daily?.date===localDay(now)) for(const id of daily.tasks){
    const goal=dailyIndex[id],progress=challengeProgress(game,goal.stat,true)
    if(progress>=goal.threshold&&!daily.claimed.includes(id))
      result.push({...goal,wood:optionalWood(game,dailyWood(id)),key:'daily:'+daily.date+':'+id,target:{tab:'daily',id},title:label(lang,goal.name),progress,ready:true,action:{type:'claimDaily',id}})
  }
  for(const goal of Object.values(achievementIndex)){
    const progress=challengeProgress(game,goal.stat,false)
    if(progress>=goal.threshold&&!game.achievements.includes(goal.id))
      result.push({...goal,wood:optionalWood(game,achievementWood(goal.id)),key:'award:'+goal.id,target:{tab:'awards',id:goal.id},title:label(lang,goal.name),progress,ready:true,action:{type:'claimAchievement',id:goal.id}})
  }
  for(const [slot,entry] of (game.quests??[]).entries()){
    if(!entry.goal) continue
    const goal=entry.goal,prize=questPrize(goal),template=questTemplates[goal.kind]
    const progress=questProgress(game,goal)
    result.push({...prize,wood:optionalWood(game,prize.wood),key:'quest:'+slot+':'+entry.revision,target:{tab:'general',id:String(slot)},title:label(lang,template.name),
      progress,ready:progress>=prize.threshold,sprite:template.sprite,action:{type:'claimQuest',slot,revision:entry.revision}})
  }
  for(const [slot,entry] of game.orders.entries()){
    const order=entry.order
    if(!order) continue
    const items=Object.entries(order.lines).map(([id,need])=>({id,need,have:quantity(game,id)}))
    result.push({key:'order:'+slot+':'+entry.refillAt,target:{tab:'orders',id:String(slot)},
      title:order.customer&&customerIndex[order.customer]?label(lang,customerIndex[order.customer].name):tr(lang,'Order ','ออเดอร์ ')+(slot+1),
      progress:items.filter(item=>item.have>=item.need).length,threshold:items.length,coins:order.coins,xp:order.xp,
      ready:hasStock(game,order.lines),action:{type:'order',slot},sprite:'ui-orders',items})
  }
  return result
}

const noticeLimit=240

function readSeen(key:string){
  try{
    const value:unknown=JSON.parse(localStorage.getItem(key)??'[]')
    return new Set(Array.isArray(value)?value.filter((id):id is string=>typeof id==='string').slice(-noticeLimit):[])
  }catch{return new Set<string>()}
}

export function useObjectiveNotices(game:Game,preferences:Preferences,slotId:string,eligible:boolean,now:number){
  const lang=preferences.lang
  const seenKey='farm-village/objective-notices:'+slotId
  const [seen]=useState(()=>readSeen(seenKey))
  const day=localDay(now)
  const entries=useMemo(()=>objectives(game,lang,now),[game,lang,day])
  const initialOrders=useRef(new Set(entries.filter(entry=>entry.ready&&entry.target.tab==='orders').map(entry=>entry.key)))
  useEffect(()=>{
    for(const key of initialOrders.current){
      if(!entries.some(entry=>entry.key===key&&entry.ready)) initialOrders.current.delete(key)
    }
  },[entries])
  const before=useRef(game.missions)
  const [milestoneIds,setMilestoneIds]=useState<Game['missions']>([])
  const [foreground,setForeground]=useState(()=>!document.hidden)
  useEffect(()=>{
    const update=()=>setForeground(!document.hidden)
    document.addEventListener('visibilitychange',update)
    return ()=>document.removeEventListener('visibilitychange',update)
  },[])
  const milestones=milestoneIds.map((id):Objective=>{
    const mission=missionIndex[id]
    return {...mission,key:'mission:'+id,target:{tab:'missions',id},title:label(lang,mission.name),progress:1,threshold:1,ready:true}
  })
  const [active,setActive]=useState<string>()
  useEffect(()=>{
    const added=game.missions.filter(id=>!before.current.includes(id))
    before.current=game.missions
    if(!added.length||!preferences.missionNotices) return
    setMilestoneIds(current=>[...current,...added])
  },[game.missions,preferences.missionNotices])
  const allowed=(entry:Objective)=>isQuest(entry)?preferences.questNotices:
    entry.target.tab==='awards'?preferences.achievementNotices:preferences.missionNotices
  const current=[...milestones,...entries].find(entry=>entry.key===active&&allowed(entry))
  const queued=[...milestones,...entries].filter(entry=>entry.ready&&allowed(entry)&&!seen.has(entry.key)&&!initialOrders.current.has(entry.key))
  const nextKey=queued[0]?.key
  useEffect(()=>{
    if(!eligible||!foreground||current||!nextKey) return
    const timer=window.setTimeout(()=>{
      if(seen.size>=noticeLimit) seen.delete(seen.values().next().value!)
      seen.add(nextKey)
      try{localStorage.setItem(seenKey,JSON.stringify([...seen]))}catch{ /* Keep session dismissal. */ }
      setActive(nextKey)
      if(preferences.notificationSounds) playCue('ready')
    },140)
    return ()=>window.clearTimeout(timer)
  },[eligible,foreground,current?.key,nextKey,seen,seenKey,preferences.notificationSounds])
  function dismiss(){
    setMilestoneIds(items=>items.filter(id=>'mission:'+id!==active))
    setActive(value=>value===active?undefined:value)
  }
  return {entry:eligible&&foreground?current:undefined,dismiss,queued:queued.length,
    missionCount:entries.filter(entry=>entry.ready&&entry.target.tab!=='orders').length,
    orderCount:entries.filter(entry=>entry.ready&&entry.target.tab==='orders').length}
}

export function ObjectiveNotice({entry,lang,dismiss,open,fallbackFocus,queued}:{
  entry:Objective;lang:Locale;queued:number;dismiss:()=>void;open:(target:ObjectiveTarget)=>void;fallbackFocus:()=>HTMLElement|null
}){
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState(false)
  const running=useRef(false)
  const surface=useRef<HTMLElement|null>(null)
  const closing=useRef(false)
  function closeNotice(){
    if(closing.current) return
    closing.current=true
    const node=surface.current
    if(!node?.isConnected||!node.animate||node.closest('.game')?.getAttribute('data-reduced')==='true'||
      matchMedia('(prefers-reduced-motion: reduce)').matches){dismiss();return}
    const animation=node.animate([{opacity:1},{opacity:0}],{duration:110,fill:'forwards'})
    void animation.finished.then(dismiss,dismiss)
  }
  const quest=isQuest(entry)
  async function submit(){
    if(running.current||closing.current||!entry.action) return
    const latest=objectives(useFarm.getState().game,lang,observeTime()).find(item=>item.key===entry.key)
    if(!latest?.ready||!latest.action){setError(true);return}
    running.current=true
    setBusy(true)
    setError(false)
    try{
      if(await commitObjective(latest.action)){setError(true);return}
      playCue(latest.action.type)
      closeNotice()
    }finally{running.current=false;setBusy(false)}
  }
  const rewards=<span className="objective-reward"><SpriteIcon sprite="ui-coin"/> +{entry.coins} {tr(lang,'coins','เหรียญ')} · +{entry.xp} XP{(entry.wood??0)>0&&<> · <SpriteIcon sprite={goodIndex.wood.sprite}/> +{entry.wood} {label(lang,goodIndex.wood.name)}</>}</span>
  const progress=<span>{entry.progress}/{entry.threshold}</span>
  const feedback=error&&<small role="status">{tr(lang,'Could not submit. Check progress and try again.','ส่งหรือรับรางวัลไม่ได้ ตรวจความคืบหน้าแล้วลองใหม่')}</small>
  if(quest) return <div ref={node=>{surface.current=node}} className="update-overlay">
    <Sheet lang={lang} title={tr(lang,'Quest ready to submit','เควสต์พร้อมส่ง')} icon="missions" modal locked={busy}
      close={closeNotice} fallbackFocus={fallbackFocus} footer={<div className="actions">
        <button className="secondary" disabled={busy} onClick={closeNotice}>{tr(lang,'Later','ไว้ทีหลัง')}</button>
        <button disabled={!entry.ready||busy} onClick={()=>void submit()}>{tr(lang,'Submit Quest','ส่งเควสต์')}</button>
      </div>}>
      <p><strong>{entry.title}</strong> · {progress}</p>
      {entry.items&&<ul className="objective-items">{entry.items.map(({id,have,need})=><li key={id} data-short={have<need}>
        <SpriteIcon sprite={goodIndex[id].sprite}/> {label(lang,goodIndex[id].name)} <b>{have}/{need}</b>
      </li>)}</ul>}
      {rewards}
      {!entry.ready&&<p role="status">{tr(lang,'Requirements are no longer met.','ยังไม่ครบตามเงื่อนไข')}</p>}
      {feedback}
    </Sheet>
  </div>
  return <aside ref={node=>{surface.current=node}} className="objective-toast" aria-live="polite" aria-label={tr(lang,'Objective completed','ทำภารกิจสำเร็จ')}>
    <button className="secondary objective-detail" onClick={()=>{open(entry.target);dismiss()}}>
      <strong>{entry.target.tab==='awards'?tr(lang,'Achievement unlocked','ปลดล็อกความสำเร็จ'):tr(lang,'Mission completed','ทำภารกิจสำเร็จ')}</strong>
      <span>{entry.title} · {progress}</span>{rewards}
      {queued>0&&<small>{queued} {tr(lang,'more ready','รายการพร้อมรับเพิ่มเติม')}</small>}
    </button>
    {entry.action?<button disabled={busy} onClick={()=>void submit()}>{tr(lang,'Claim Reward','รับรางวัล')}</button>:
      <small>{tr(lang,'Reward received','ได้รับรางวัลแล้ว')}</small>}
    <button className="secondary icon-button" disabled={busy} aria-label={tr(lang,'Dismiss','ปิดแจ้งเตือน')} onClick={closeNotice}><Icon name="close"/></button>
    {feedback}
  </aside>
}
