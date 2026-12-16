import type { Cell } from '../core/grid'
import type { Tint } from './canvasMap'

export type FarmEffect = 'plant'|'harvest'|'feed'|'collect'|'place'|'expand'|'chop'
export type WorldEffect = {cell:Cell;start:number;until:number;kind:FarmEffect; fallen?:string}
export const effectDuration=330
export const feedingDuration=820
const dust:Tint=[1,.90,.73,.80]
const leaf:Tint=[.94,1,.87,.80]
const grain:Tint=[1,.95,.72,.92]
const glow:Tint=[1,.91,.63,.90]
export const effectStyle:Record<FarmEffect,{image:string;tint:Tint;height:number}> = {
  plant:{image:'fx-dust',tint:dust,height:7},
  chop:{image:'fx-leaf',tint:leaf,height:24},
  harvest:{image:'fx-leaf',tint:leaf,height:14},
  feed:{image:'fx-feed',tint:grain,height:9},
  collect:{image:'fx-glint',tint:glow,height:14},
  place:{image:'fx-dust',tint:dust,height:12},
  expand:{image:'fx-glint',tint:glow,height:16},
}

type Vent = {kind:'sails'|'steam'|'glint';x:number;y:number}
export const machineMotion:Record<string,Vent>={
  mill:{kind:'sails',x:-30,y:-72},
  bakery:{kind:'steam',x:-4,y:-77},
  dairy:{kind:'steam',x:17,y:-56},
  sugar:{kind:'steam',x:0,y:-129},
  loom:{kind:'glint',x:-22,y:-44},
  jam:{kind:'steam',x:-11,y:-62},
  juicer:{kind:'glint',x:1,y:-38},
  oil_press:{kind:'glint',x:17,y:-47},
  rice_mill:{kind:'glint',x:16,y:-57},
  coffee_roaster:{kind:'steam',x:0,y:-129},
  tea_house:{kind:'steam',x:-12,y:-76},
  salad_kitchen:{kind:'glint',x:-11,y:-43},
  confectionery:{kind:'steam',x:-15,y:-72},
  textile_workshop:{kind:'glint',x:2,y:-45},
  preserve_kitchen:{kind:'steam',x:-12,y:-80},
}
