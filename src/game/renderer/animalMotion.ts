import { project, type Cell } from '../core/grid'

export function animalOffset(slot: number, time: number, reduced: boolean): Cell {
  const column = slot % 2
  const row = slot < 2 ? 1 - column : column
  const phase = time / (690 + slot * 62) + slot * 1.83
  return project({
    x: -.84 + column * .69 + (reduced ? 0 : Math.cos(phase) * .19),
    y: -.87 + row * .68 + (reduced ? 0 : Math.sin(phase) * .20),
  })
}

type Perch = readonly [x: number, y: number]
type ChickenRoute = readonly [start: Perch, forage: Perch, end: Perch]
const routes: readonly ChickenRoute[] = [
  [[-1.25, -.13], [-.51, -.31], [-.83, -.66]],
  [[-.13, -1.25], [-.31, -.51], [-.66, -.83]],
  [[-1.22, -.93], [-.89, -1.19], [-1.03, -1.04]],
  [[-.60, -.17], [-.20, -.60], [-.26, -.26]],
]
const walkMs=1200
const peckMs=640
const watchMs=680
const cycleMs=walkMs*3+peckMs*2+watchMs
const gait=['1','2','3','4','5','6'] as const
const pecks=[1,2,3,1,2,3,0]

function between(a:Perch,b:Perch,ratio:number):Cell {
  return project({x:a[0]+(b[0]-a[0])*ratio,y:a[1]+(b[1]-a[1])*ratio})
}

function facing(from:Perch,to:Perch) {
  return (to[0]-to[1]) < (from[0]-from[1]) ? 'left' : 'right'
}

export function chickenPose(slot:number,time:number,reduced:boolean) {
  const [start,forage,end]=routes[slot%routes.length]
  if(reduced) return {offset:between(start,start,0),frame:'chicken-0'}
  // Different offsets keep the flock from walking or pecking in sync.
  let at=(time+slot*1370+270)%cycleMs
  function walk(from:Perch,to:Perch,elapsed:number){
    const t=elapsed/walkMs
    // Brief weight shifts at the beginning and end of each leg.
    const progress=t*t*(3-2*t)
    const step=gait[Math.floor(progress*14)%gait.length]
    return {offset:between(from,to,progress),frame:'chicken-walk-'+facing(from,to)+'-'+step}
  }
  function peck(point:Perch,from:Perch,elapsed:number){
    const frame=pecks[Math.floor(elapsed/peckMs*pecks.length)]
    return {offset:between(point,point,0),frame:'chicken-peck-'+facing(from,point)+'-'+frame}
  }
  if(at<walkMs) return walk(start,forage,at)
  at-=walkMs
  if(at<peckMs) return peck(forage,start,at)
  at-=peckMs
  if(at<walkMs) return walk(forage,end,at)
  at-=walkMs
  if(at<peckMs) return peck(end,forage,at)
  at-=peckMs
  if(at<watchMs) return {offset:between(end,end,0),frame:'chicken-peck-'+facing(end,start)+'-0'}
  return walk(end,start,at-watchMs)
}
