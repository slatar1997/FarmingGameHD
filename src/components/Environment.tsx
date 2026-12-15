import { memo, useEffect, useState } from 'react'
import { setFarmWeather } from '../game/audio'

export function weatherAt(time:number) {
  const date=new Date(time)
  const hour=date.getHours()+date.getMinutes()/60+date.getSeconds()/3600
  const night=Math.max(0,Math.min(1,(7-hour)/2))
  const dusk=Math.max(0,Math.min(1,(hour-17)/2))
  return {night:Math.max(night,dusk),rain:Math.floor(time/900000)%4===1}
}

export const Environment=memo(function Environment({dayNight,weather,low}:{dayNight:boolean;weather:boolean;low:boolean}){
  const [time,setTime]=useState(Date.now)
  const [visible,setVisible]=useState(()=>!document.hidden)
  const info=weatherAt(time)
  const rain=weather&&visible&&info.rain
  useEffect(()=>{
    if(!dayNight&&!weather) return
    const update=()=>{if(!document.hidden) setTime(Date.now())}
    const visibility=()=>{setVisible(!document.hidden);update()}
    visibility()
    const id=window.setInterval(update,15000)
    document.addEventListener('visibilitychange',visibility)
    return ()=>{window.clearInterval(id);document.removeEventListener('visibilitychange',visibility)}
  },[dayNight,weather])
  useEffect(()=>{
    setFarmWeather(rain)
    return ()=>setFarmWeather(false)
  },[rain])
  if(!dayNight&&!weather) return null
  return <div className="farm-environment" aria-hidden="true" data-rain={rain} data-low={low}>
    {dayNight&&<span className="farm-night" style={{opacity:info.night*.43}}/>}
    {rain&&<span className="farm-rain"/>}
  </div>
})
