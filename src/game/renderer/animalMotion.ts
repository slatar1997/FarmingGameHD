import { project, type Cell } from '../core/grid'

export type AnimalMood = 'hungry'|'producing'|'ready'|'pet'|'settled'

const gaits:Record<string,{period:number;stride:number;range:number}> = {
  cow:{period:6600,stride:15,range:.17},
  sheep:{period:5200,stride:11,range:.19},
  duck:{period:4300,stride:9,range:.19},
  goat:{period:4500,stride:11,range:.21},
  alpaca:{period:6400,stride:15,range:.16},
  silkworm:{period:7800,stride:6,range:.09},
  dog:{period:4800,stride:12,range:.20},
  cat:{period:6300,stride:10,range:.16},
  rabbit:{period:4100,stride:10,range:.16},
  horse:{period:6100,stride:16,range:.19},
}
const pets=new Set(['dog','cat','rabbit','horse'])
const steps=[0,1,0,2]
const ease=(ratio:number)=>ratio*ratio*(3-2*ratio)

export function animalPose(species:string,slot:number,size:number,phase:number,time:number,mood:AnimalMood,reduced:boolean,feeding?:number){
  const column=slot%2
  const row=slot<2?1-column:column
  // The same lanes remain valid when a pen is relocated. Larger pens spread the animals apart.
  const step=size>=3?.99:.78
  const inner=size>=3?1.27:.98
  const center={x:-inner+column*step,y:-inner+row*step}
  if(reduced) return {offset:project(center),frame:species+'-0',sx:1,sy:1}

  if(species==='bee'){
    const angle=time/860+phase*.004+slot*1.6
    return {
      offset:project({x:center.x+Math.cos(angle)*.16,y:center.y+Math.sin(angle)*.14}),
      frame:'bee-'+Math.floor(time/84+slot)%3+(-Math.sin(angle)-Math.cos(angle)<0?'-left':''),
      sx:1,sy:1+.025*Math.sin(angle*2),
    }
  }

  const gait=gaits[species]??gaits.goat
  const eating=feeding!==undefined && feeding<820
  if(pets.has(species) && mood==='settled' && !eating){
    return {offset:project(center),frame:species+(slot%2?'-rest-left':'-rest'),sx:1,sy:1+.009*Math.sin(time/600+slot)}
  }
  const release=eating ? ease(Math.max(0,(feeding-520)/300)) : 1
  const gaitTime=time-(eating?feeding*(1-release):0)
  const cycle=((gaitTime+phase+slot*607)%gait.period+gait.period)%gait.period/gait.period
  const forward=cycle<.5
  const elapsed=(cycle% .5)*2
  const moving=elapsed<.68
  const progress=ease(Math.min(1,elapsed/.68))
  const position=(forward?progress:1-progress)*2-1
  const offset=project({x:center.x+position*gait.range,y:center.y-position*gait.range*.56})
  const distance=Math.hypot(gait.range*1.56*48,gait.range*.44*24)*2*progress
  const stride=distance/gait.stride
  const stepFrame=moving?steps[Math.floor(stride*steps.length)%steps.length]:0
  const squash=moving?Math.sin(stride*Math.PI*2):0
  const turn=elapsed>.82?1-.34*ease((elapsed-.82)/.18):elapsed<.16?.66+.34*ease(elapsed/.16):1
  const facing=forward?'':'-left'
  const isPet=pets.has(species)
  const resting=!moving && elapsed<.84 && (mood==='ready'||mood==='settled'||(isPet&&!forward))
  const grazing=!moving && mood==='hungry' && elapsed<.83
  const frame=eating&&isPet&&feeding<665 ? species+'-eat'+facing : resting&&isPet ? species+'-rest'+facing : species+'-'+stepFrame+facing
  const dip=eating?Math.sin(Math.PI*Math.min(1,feeding/820))*.12:grazing?.035*Math.sin(elapsed*Math.PI):resting&&!isPet?.03:0
  const bounce=species==='rabbit'?Math.abs(squash)*.07:squash*.022
  return {offset,frame,sx:turn,sy:1+bounce-dip}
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
