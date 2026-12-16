import { tileHeight, tileWidth, unproject, type Cell } from '../core/grid'

export function sampleSwipe(from:Cell,to:Cell,spacing:number,visit:(point:Cell)=>void){
  const steps=Math.max(1,Math.ceil(Math.hypot(to.x-from.x,to.y-from.y)/spacing))
  for(let step=1;step<=steps;step++) visit(along(from,to,step/steps))
}

function along(from:Cell,to:Cell,fraction:number):Cell{
  return {x:from.x+(to.x-from.x)*fraction,y:from.y+(to.y-from.y)*fraction}
}

// In inverse isometric coordinates, each diamond is an axis-aligned square.
export function crossedTiles(from:Cell,to:Cell,visit:(tile:Cell)=>void){
  const crossings=[0,1]
  for(const direction of [1,-1]){
    const start=from.x/tileWidth+direction*from.y/tileHeight+.5
    const end=to.x/tileWidth+direction*to.y/tileHeight+.5
    const min=Math.min(start,end), max=Math.max(start,end)
    for(let boundary=Math.floor(min)+1;boundary<max;boundary++)
      crossings.push((boundary-start)/(end-start))
  }
  crossings.sort((a,b)=>a-b)
  for(let i=1;i<crossings.length;i++){
    if(crossings[i]-crossings[i-1]>1e-9) visit(unproject(along(from,to,(crossings[i]+crossings[i-1])/2)))
  }
  visit(unproject(to))
}

export type FarmTarget = {type:'feed'|'feedPet'|'collectAnimal'|'collect'; id:string}
export const targetIntent=(target:FarmTarget)=>target.type==='feed'||target.type==='feedPet'?'feed':'collect'
