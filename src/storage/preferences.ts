import { cropIndex } from '../data/catalogue'
import type { Locale } from '../components/labels'
import { defaultUiSize,loadUiSize,type UiSize } from './uiSizing'
export type Preferences={ lang:Locale; autoFullscreen:boolean; autoLandscape:boolean; quality:'auto'|'low'|'medium'|'high'; automaticMaintenance:boolean; muted:boolean; volume:number; musicVolume:number; effectsVolume:number; ambienceVolume:number; reduced:boolean; dayNight:boolean; weather:boolean; missionNotices:boolean; questNotices:boolean; achievementNotices:boolean; notificationSounds:boolean; tutorialStep:number; seed?:string; uiSize:UiSize }
const defaults:Preferences={lang:'en',autoFullscreen:true,autoLandscape:true,quality:'auto',automaticMaintenance:true,muted:false,volume:.45,musicVolume:.38,effectsVolume:.8,ambienceVolume:.30,reduced:false,dayNight:true,weather:true,missionNotices:true,questNotices:true,achievementNotices:true,notificationSounds:true,tutorialStep:0,uiSize:defaultUiSize}
function volume(value:unknown,fallback:number){
  return typeof value==='number' && value>=0 && value<=1?value:fallback
}
export function loadPreferences():Preferences{
  try{
    const value=JSON.parse(localStorage.getItem('farm-village/preferences')??'{}') as Partial<Preferences>
    return {
      lang:value.lang==='th'?'th':'en',quality:value.quality==='low'||value.quality==='medium'||value.quality==='high'?value.quality:'auto',
      automaticMaintenance:value.automaticMaintenance!==false,
      muted:value.muted===true,volume:volume(value.volume,defaults.volume),
      musicVolume:volume(value.musicVolume,defaults.musicVolume),
      effectsVolume:volume(value.effectsVolume,defaults.effectsVolume),
      ambienceVolume:volume(value.ambienceVolume,defaults.ambienceVolume),
      seed:typeof value.seed==='string' && cropIndex[value.seed] ? value.seed : undefined,
      uiSize:loadUiSize(value.uiSize),
      autoFullscreen:value.autoFullscreen!==false,autoLandscape:value.autoLandscape!==false,
      missionNotices:value.missionNotices!==false,questNotices:value.questNotices!==false,
      achievementNotices:value.achievementNotices!==false,notificationSounds:value.notificationSounds!==false,
      dayNight:value.dayNight!==false,weather:value.weather!==false,
      reduced:value.reduced===true,tutorialStep:Number.isInteger(value.tutorialStep)&&value.tutorialStep!>=0&&value.tutorialStep!<=5?value.tutorialStep!:0,
    }
  }catch{return defaults}
}
export function savePreferences(settings:Preferences){
  try{localStorage.setItem('farm-village/preferences',JSON.stringify(settings))}catch{ /* Play remains available. */ }
}
