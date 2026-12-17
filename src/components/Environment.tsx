import type { GraphicsTier } from '../game/renderer/quality'
import { memo, useEffect, useState, type CSSProperties } from 'react'
import { setFarmWeather } from '../game/audio'
import { type ClimateEvent } from '../game/core/climate'

export function nightAt(time:number){
  const date=new Date(time)
  const hour=date.getHours()+date.getMinutes()/60+date.getSeconds()/3600
  return Math.max(0,Math.min(1,(7-hour)/2),Math.min(1,(hour-17)/2))
}

const particleStyle=(index:number,slow:boolean)=>({
  '--drift-x':((index*47+11)%116-8)+'%',
  '--drift-delay':-((index*19)%113)/11+'s',
  '--drift-duration':(slow?5+index%6:.53+(index%7)*.075)+'s',
  '--drift-size':(slow?2+index%4:1+index%2)+'px',
} as CSSProperties)

export const Environment=memo(function Environment({dayNight,enabled,tier,reduced,event}:{
  dayNight:boolean;enabled:boolean;tier:GraphicsTier;reduced:boolean;event:ClimateEvent
}){
  const [lightTime,setLightTime]=useState(Date.now)
  const [visible,setVisible]=useState(()=>!document.hidden)
  useEffect(()=>{
    const refresh=()=>{
      setVisible(!document.hidden)
      if(dayNight&&!document.hidden) setLightTime(Date.now())
    }
    refresh()
    document.addEventListener('visibilitychange',refresh)
    const timer=dayNight?window.setInterval(refresh,60_000):undefined
    return ()=>{
      document.removeEventListener('visibilitychange',refresh)
      clearInterval(timer)
    }
  },[dayNight])
  useEffect(()=>{
    setFarmWeather(enabled?event:undefined)
  },[enabled,event])
  useEffect(()=>()=>setFarmWeather(undefined),[])
  if(!dayNight&&!enabled) return null
  const weather=event.weather
  const snow=weather==='snow'||weather==='heavySnow'
  const rain=weather==='rain'||weather==='drizzle'||weather==='storm'
  const particles=enabled&&visible&&!reduced&&(rain||snow)
  const low=tier==='low'
  const count=tier==='medium'?(weather==='drizzle'?12:snow?24:30):low?(weather==='drizzle'?6:12):weather==='drizzle'?16:snow?32:42
  return <div className="farm-environment" aria-hidden="true"
    data-season={enabled?event.season:undefined} data-weather={enabled?weather:undefined}
    data-rain={enabled&&rain} data-low={low} data-active={visible&&!reduced}>
    {enabled&&<span className="climate-wash"/>}
    {enabled&&(weather==='fog'||weather==='cloudy'||weather==='storm')&&<span className="climate-cloud"/>}
    {dayNight&&<span className="farm-night" style={{opacity:nightAt(lightTime)*.38}}/>}
    {enabled&&weather==='rainbow'&&<span className="climate-rainbow"/>}
    {particles&&<span className="climate-particles" data-kind={snow?'snow':'rain'}>
      {Array.from({length:count},(_,i)=><i key={i} style={particleStyle(i,snow)}/>)}
    </span>}
    {particles&&rain&&weather!=='drizzle'&&!low&&<span className="weather-splashes">
      {Array.from({length:tier==='medium'?3:6},(_,i)=><i key={i} style={{left:(12+i*15)+'%',top:(40+(i*13)%38)+'%',animationDelay:-i*.29+'s'}}/>)}
    </span>}
  </div>
})
