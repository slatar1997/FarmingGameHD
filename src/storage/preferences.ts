import { cropIndex } from '../data/catalogue'
import type { Locale } from '../components/labels'
export type Preferences={ lang:Locale; quality:'auto'|'low'|'high'; muted:boolean; volume:number; reduced:boolean; tutorialStep:number; seed?:string }
const defaults:Preferences={lang:'en',quality:'auto',muted:false,volume:.45,reduced:false,tutorialStep:0}
export function loadPreferences():Preferences{
  try{
    const value=JSON.parse(localStorage.getItem('farm-village/preferences')??'{}') as Partial<Preferences>
    return {
      lang:value.lang==='th'?'th':'en',quality:value.quality==='low'||value.quality==='high'?value.quality:'auto',
      muted:value.muted===true,volume:typeof value.volume==='number'&&value.volume>=0&&value.volume<=1?value.volume:defaults.volume,
      seed:typeof value.seed==='string' && cropIndex[value.seed] ? value.seed : undefined,
      reduced:value.reduced===true,tutorialStep:Number.isInteger(value.tutorialStep)&&value.tutorialStep!>=0&&value.tutorialStep!<=5?value.tutorialStep!:0,
    }
  }catch{return defaults}
}
export function savePreferences(settings:Preferences){
  try{localStorage.setItem('farm-village/preferences',JSON.stringify(settings))}catch{ /* Play remains available. */ }
}
