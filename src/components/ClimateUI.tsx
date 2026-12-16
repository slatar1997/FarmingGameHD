import { useEffect, useState } from 'react'
import { seasonLength, seasonRules, weatherEffects, type ClimateEvent, type Season, type Weather } from '../game/core/climate'
import { observeTime } from '../store/farm'
import { label, tr, type Locale } from './labels'

const weatherNames:Record<Weather,readonly [string,string]>={
  sunny:['Sunny','แดดจัด'],mild:['Mild sunshine','แดดอ่อน'],cloudy:['Cloudy','เมฆมาก'],drizzle:['Drizzle','ฝนปรอย'],
  rain:['Rain','ฝนตก'],storm:['Thunderstorm','พายุฝนฟ้าคะนอง'],rainbow:['Rainbow','รุ้งกินน้ำ'],
  fog:['Fog','หมอก'],snow:['Snow','หิมะ'],heavySnow:['Heavy snow','หิมะตกหนัก'],
}
const seasonNames:Record<Season,readonly [string,string]>={
  spring:['Spring','ใบไม้ผลิ'],summer:['Summer','ฤดูร้อน'],autumn:['Autumn','ใบไม้ร่วง'],winter:['Winter','ฤดูหนาว'],
}
export const climateName=(lang:Locale,event:ClimateEvent)=>label(lang,seasonNames[event.season])+' · '+label(lang,weatherNames[event.weather])

function WeatherIcon({weather}:{weather:Weather}){
  const snow=weather==='snow'||weather==='heavySnow'
  const rain=weather==='drizzle'||weather==='rain'||weather==='storm'
  return <svg aria-hidden="true" className="climate-icon" viewBox="0 0 36 36">
    {(weather==='sunny'||weather==='mild')&&<>
      <circle cx="17" cy="16" r={weather==='mild'?8:10} fill="#ffc957" stroke="#956122" strokeWidth="2"/>
      <path d="M17 2v3m0 22v4M3 16h3m22 0h4M6 5l3 3m17 17 3 3m0-23-3 3M8 25l-3 3" stroke="#b8752d" strokeWidth="2" strokeLinecap="round"/>
    </>}
    {weather==='rainbow'?<path d="M4 27a14 14 0 0 1 28 0M8 27a10 10 0 0 1 20 0M12 27a6 6 0 0 1 12 0" fill="none" stroke="#b65848" strokeWidth="2.8" strokeLinecap="round"/>:
      weather!=='sunny'&&<path d="M7 23a5 5 0 0 1 0-10 8 8 0 0 1 15-2 6 6 0 0 1 1 12Z" transform={weather==='mild'?'translate(5 6) scale(.85)':''}
        fill={weather==='storm'?'#838aa0':'#f5f8f2'} stroke="#597779" strokeWidth="2"/>}
    {rain&&<path d="m9 26-2 5m8-5-2 5m10-4-2 5" stroke="#528eac" strokeWidth="2.4" strokeLinecap="round"/>}
    {weather==='storm'&&<path d="m25 18-7 9h5l-3 7 10-10h-6l3-6" fill="#f4c360"/>}
    {snow&&<path d="M9 27v6m-3-3h6m7-3v6m-3-3h6m7-3v6m-3-3h6" stroke="#659cac" strokeWidth="2" strokeLinecap="round"/>}
    {weather==='fog'&&<path d="M5 27h24m-20 5h16" stroke="#84a1a3" strokeWidth="2.3" strokeLinecap="round"/>}
  </svg>
}

function useCountdown(){
  const [time,setTime]=useState(observeTime)
  useEffect(()=>{
    const update=()=>{if(!document.hidden) setTime(observeTime())}
    const interval=window.setInterval(update,1000)
    document.addEventListener('visibilitychange',update)
    return ()=>{clearInterval(interval);document.removeEventListener('visibilitychange',update)}
  },[])
  return time
}
function remaining(time:number,end:number){
  const seconds=Math.max(0,Math.ceil((end-time)/1000))
  const minute=String(Math.floor(seconds/60)%60).padStart(2,'0')
  const rest=minute+':'+String(seconds%60).padStart(2,'0')
  return seconds>=3600?Math.floor(seconds/3600)+':'+rest:rest
}

export function ClimateBadge({event,lang,open}:{event:ClimateEvent;lang:Locale;open:()=>void}){
  const time=useCountdown()
  return <button className="hud-chip climate-badge" onClick={open} aria-label={tr(lang,'Weather and seasons','อากาศและฤดูกาล')}
    aria-description={climateName(lang,event)+' · '+remaining(time,event.end)}>
    <WeatherIcon weather={event.weather}/>
    <span><small>{label(lang,seasonNames[event.season])}</small><strong>{remaining(time,event.end)}</strong></span>
  </button>
}

export function ClimateDetails({event,lang}:{event:ClimateEvent;lang:Locale}){
  const time=useCountdown()
  const season=seasonRules[event.season]
  const weather=weatherEffects(event.weather)
  const effect=(value:number|undefined,en:string,th:string)=>value?
    <li>{tr(lang,en,th)} {value>0?'+':''}{value}%</li>:null
  return <div className="climate-details">
    <div className="section-caption"><h3><WeatherIcon weather={event.weather}/> {label(lang,weatherNames[event.weather])}</h3><b>{remaining(time,event.end)}</b></div>
    <ul>
      {effect(weather.crop,'Crop growth speed','ความเร็วการโตของพืช')}
      {effect(weather.productionXP&&weather.productionXP*100,'Production XP','XP การผลิต')}
      {effect(weather.harvestXP&&weather.harvestXP*100,'Harvest XP','XP เก็บเกี่ยว')}
      {effect(weather.cropBonus&&weather.cropBonus*100,'Chance to double crop yield','โอกาสได้พืชผลสองเท่า')}
      {effect(weather.rareFish&&weather.rareFish*100,'Weight of eligible rare fish','โอกาสสัมพัทธ์ของปลาหายาก')}
      {effect(weather.animal,'Animal production speed','ความเร็วการผลิตของสัตว์')}
      {effect(weather.animalBonus&&weather.animalBonus*100,'Chance of an extra animal product','โอกาสได้ผลผลิตสัตว์เพิ่มหนึ่งชิ้น')}
      {effect(weather.food,'Food processing speed','ความเร็วการแปรรูปอาหาร')}
      {weather.allXP&&<li>{tr(lang,'Eligible farm XP ×2','XP จากกิจกรรมที่เข้าร่วม ×2')}</li>}
      {event.weather==='sunny'&&<li>{tr(lang,'Normal production and harvest','ผลิตและเก็บเกี่ยวตามปกติ')}</li>}
    </ul>
    <div className="section-caption"><h3>{label(lang,seasonNames[event.season])}</h3><b>{remaining(time,event.seasonEnd)}</b></div>
    <ul>
      {effect(season.crop,'Crop growth speed','ความเร็วการโตของพืช')}
      {effect(season.orchard,'Orchard growth speed','ความเร็วการโตของไม้ผล')}
      {effect(season.harvestXP&&season.harvestXP*100,'Harvest XP','XP เก็บเกี่ยว')}
      {effect(season.food,'Food processing speed','ความเร็วการแปรรูปอาหาร')}
    </ul>
    <p className="empty">{tr(lang,'Each season lasts ','แต่ละฤดูยาว ')}{seasonLength/3_600_000}{tr(lang,' real-time hours.',' ชั่วโมงตามเวลาจริง')}</p>
    <p className="empty">{tr(lang,'Harvest and production rewards use the weather when the output became ready.','รางวัลอ้างอิงอากาศตอนที่ผลผลิตพร้อมเก็บ')}</p>
  </div>
}
