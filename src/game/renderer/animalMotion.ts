import { project, type Cell } from '../core/grid'

export function animalPose(slot: number, time: number, reduced: boolean) {
  const column = slot % 2
  const row = slot < 2 ? 1 - column : column
  const phase = time / (690 + slot * 62) + slot * 1.83
  return {
    offset:project({
      x:-.98+column*.81+(reduced?0:Math.cos(phase)*.13),
      y:-.98+row*.79+(reduced?0:Math.sin(phase)*.15),
    }),
    left:!reduced && -Math.sin(phase)*.13-Math.cos(phase)*.15<0,
    frame:reduced?0:Math.floor(time/260+slot)%3,
  }
}

type Perch = readonly [x: number, y: number]
const routes: ReadonlyArray<readonly [Perch, Perch]> = [
  [[-1.25, -.08], [-.73, -.28]],
  [[-.08, -1.25], [-.28, -.73]],
  [[-1.22, -.85], [-.85, -1.22]],
  [[-.53, -.27], [-.24, -.50]],
]

// One full gait cycle advances 26 atlas pixels, on a chicken drawn at 94% scale.
const stride = 26 * .94
const walkMs = 1280
const peckMs = 980
const turnMs = 480
const visitMs = walkMs + peckMs + turnMs
const peckFrames = [0, 0, 1, 3, 5, 6, 5, 3, 1, 0, 0] as const

function between(a:Perch,b:Perch,ratio:number):Cell {
  return project({x:a[0]+(b[0]-a[0])*ratio,y:a[1]+(b[1]-a[1])*ratio})
}

export function chickenPose(slot:number,time:number,reduced:boolean) {
  const [start,end]=routes[slot%routes.length]
  if(reduced) return {offset:between(start,start,0),frame:'chicken-0'}

  const visit=(time+slot*1537+180)%(visitMs*2)
  const forward=visit<visitMs
  const [from,to]=forward?[start,end]:[end,start]
  const elapsed=visit%visitMs
  const a=between(from,from,0)
  const b=between(to,to,0)
  const direction=b.x>a.x?'right':'left'
  const opposite=direction==='right'?'left':'right'

  if(elapsed<walkMs){
    const t=elapsed/walkMs
    // Ease the first and last 12% of the stride, then travel at a steady pace.
    const ramp=.12
    const progress=(t<ramp?t*t/(2*ramp):t>1-ramp?1-ramp-(1-t)**2/(2*ramp):t-ramp/2)/(1-ramp)
    const travelled=Math.hypot(b.x-a.x,b.y-a.y)*progress
    const step=Math.floor(travelled/stride*12)%12+1
    const entering=t<.045
    const settling=t>.955
    return {
      offset:between(from,to,progress),
      frame:entering||settling?'chicken-peck-'+direction+'-0':'chicken-walk-'+direction+'-'+step,
    }
  }

  if(elapsed<walkMs+peckMs){
    const frame=peckFrames[Math.floor((elapsed-walkMs)/peckMs*peckFrames.length)]
    return {offset:b,frame:'chicken-peck-'+direction+'-'+frame}
  }

  const turn=(elapsed-walkMs-peckMs)/turnMs
  const frames=['chicken-peck-'+direction+'-0','chicken-turn-'+direction,'chicken-turn-front',
    'chicken-turn-'+opposite,'chicken-peck-'+opposite+'-0']
  return {offset:b,frame:frames[Math.floor(turn*frames.length)]}
}
