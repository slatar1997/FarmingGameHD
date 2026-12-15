import { publicAsset } from '../publicAsset'
import type { Preferences } from '../storage/preferences'
import type { Action } from './core/actions'

type Mixer = Pick<Preferences,'muted'|'volume'|'effectsVolume'|'musicVolume'|'ambienceVolume'>
type Cue = Action['type']|'tap'|'invalid'|'level'|'ready'
type Tone = [frequency:number, at:number, endPitch?:number]
type Score = {tones:Tone[]; sound?:OscillatorType; length?:number; gain?:number}

const plant:Score={tones:[[395,0,300],[528,.08]],sound:'triangle',length:.084,gain:.085}
const harvest:Score={tones:[[540,0],[680,.047],[815,.090]],sound:'triangle',length:.12,gain:.09}
const feed:Score={tones:[[320,0,270],[455,.09,390]],sound:'triangle',gain:.09}
const collect:Score={tones:[[492,0],[660,.055],[740,.112]],length:.15,gain:.12}
const coin:Score={tones:[[741,0],[988,.045]],length:.16,gain:.10}
const place:Score={tones:[[178,0,108],[352,.10]],sound:'triangle',length:.12}
const reward:Score={tones:[[523,0],[659,.065],[784,.13],[1046,.2]],length:.18,gain:.115}
const animalCues:Record<string,Score>={
  chicken:{tones:[[630,0,475],[580,.105,445]],sound:'triangle',length:.10},
  cow:{tones:[[142,0,108],[222,.03,171]],sound:'triangle',length:.31,gain:.06},
  sheep:{tones:[[298,0,250],[326,.085,257]],sound:'triangle',length:.16,gain:.09},
  duck:{tones:[[410,0,290],[348,.11,259]],sound:'triangle',length:.105},
  goat:{tones:[[362,0,300],[391,.13,260]],sound:'triangle',length:.15,gain:.09},
  alpaca:{tones:[[227,0,196]],sound:'triangle',length:.19,gain:.08},
  bee:{tones:[[184,0,223],[390,.02,320]],sound:'triangle',length:.16,gain:.045},
  silkworm:{tones:[[748,0,660],[610,.07,535]],sound:'triangle',length:.042,gain:.045},
  dog:{tones:[[308,0,196],[432,.13,290]],sound:'triangle',length:.095,gain:.09},
  cat:{tones:[[580,0,420],[470,.085,330]],sound:'triangle',length:.16,gain:.07},
  rabbit:{tones:[[595,0,720],[690,.075,590]],length:.10,gain:.07},
  horse:{tones:[[225,0,331],[355,.14,242]],sound:'triangle',length:.14,gain:.075},
}
const cues:Partial<Record<Cue,Score>>={
  castLine:plant,landFish:collect,loadBoat:collect,sendBoat:reward,claimShipment:reward,claimListing:coin,claimPetGift:reward,playPet:feed,buyBait:coin,upgradeRod:coin,
  tap:{tones:[[690,0,580]],length:.037,gain:.05},
  invalid:{tones:[[296,0,233],[230,.088,210]],length:.115,gain:.085},
  plant,harvest,collectFruit:harvest,feed,feedPet:{tones:[[510,0,445],[630,.08,580]],length:.11},
  collectAnimal:collect,collectJob:collect,
  enqueue:{tones:[[261,0,240],[392,.055],[440,.12]],sound:'triangle',length:.10},
  ready:{tones:[[713,0],[872,.125]],length:.19,gain:.075},
  sell:coin,buySeed:coin,buyFeed:coin,buyPet:coin,buyAnimal:coin,
  upgradeQueue:coin,upgradeWarehouse:coin,
  place,move:place,expand:place,order:reward,claimDaily:reward,claimAchievement:reward,
  level:{tones:[[523,0],[659,.07],[784,.14],[1046,.23],[1318,.32]],length:.20,gain:.13},
}

type Track = {
  url:string; gain:GainNode; desired:number; retryAt?:number; loading?:Promise<void>; buffer?:AudioBuffer; source?:AudioBufferSourceNode
}
type AudioSession = {
  context:AudioContext; master:GainNode; effects:GainNode; music:Track; ambience:Track; rain:Track; fetches:AbortController
}
let session:AudioSession|undefined
let mixer:Mixer={muted:false,volume:.45,musicVolume:.38,effectsVolume:.8,ambienceVolume:.30}
let interrupted=false
let raining=false
let voices=0
let lastAction=-Infinity
const lastCue=new Map<Cue,number>()

function bus(context:AudioContext,target:AudioNode){
  const gain=context.createGain()
  gain.gain.value=0
  gain.connect(target)
  return gain
}

function reconcileTrack(active:AudioSession,track:Track,volume:number){
  const {context}=active
  track.desired=volume
  track.gain.gain.setTargetAtTime(volume,context.currentTime,.065)
  if(!volume || mixer.muted || !mixer.volume || context.state!=='running' || interrupted) return
  if(track.source) return
  if(!track.buffer){
    if(track.retryAt && performance.now()<track.retryAt) return
    track.loading??=fetch(publicAsset(track.url),{signal:active.fetches.signal})
      .then(response=>{
        if(!response.ok) throw Error('Loop unavailable')
        return response.arrayBuffer()
      })
      .then(bytes=>context.decodeAudioData(bytes))
      .then(buffer=>{
        track.buffer=buffer
        if(session===active) reconcileTrack(active,track,track.desired)
      })
      .catch(()=>{track.retryAt=performance.now()+5000})
      .finally(()=>{track.loading=undefined})
    return
  }
  const source=context.createBufferSource()
  source.buffer=track.buffer
  source.loop=true
  source.connect(track.gain)
  source.start()
  track.source=source
}

export function setFarmAudio(next:Mixer){
  mixer=next
  const active=session
  if(!active) return
  const at=active.context.currentTime
  active.master.gain.setTargetAtTime(mixer.muted?0:mixer.volume,at,.050)
  active.effects.gain.setTargetAtTime(mixer.effectsVolume,at,.03)
  reconcileTrack(active,active.music,mixer.musicVolume*.62)
  reconcileTrack(active,active.ambience,raining?0:mixer.ambienceVolume*.55)
  reconcileTrack(active,active.rain,raining?mixer.ambienceVolume*.70:0)
}

export function setFarmWeather(next:boolean){
  if(raining===next) return
  raining=next
  setFarmAudio(mixer)
}

export function startFarmAudio(){
  const orientation=matchMedia('(orientation: portrait)')
  function restore(){
    const active=session
    if(!active || interrupted) return
    if(active.context.state==='running') setFarmAudio(mixer)
    else void active.context.resume().then(()=>{
      if(session!==active) return
      if(interrupted) void active.context.suspend().catch(()=>{})
      else setFarmAudio(mixer)
    }).catch(()=>{})
  }
  function unlock(event:Event){
    if(!event.isTrusted || document.hidden || orientation.matches) return
    interrupted=false
    try{
      if(!session){
        const context=new AudioContext()
        const master=bus(context,context.destination)
        session={
          context,master,effects:bus(context,master),fetches:new AbortController(),
          music:{url:'/audio/meadow-music.wav',gain:bus(context,master),desired:0},
          ambience:{url:'/audio/meadow-air.wav',gain:bus(context,master),desired:0},
          rain:{url:'/audio/cove-rain.wav',gain:bus(context,master),desired:0},
        }
      }
      restore()
    }catch{ /* Audio is optional on browsers that cannot create a context. */ }
  }
  function suspend(){
    interrupted=true
    if(session) void session.context.suspend().catch(()=>{})
  }
  function visibility(){
    if(document.hidden||orientation.matches) suspend()
    else{interrupted=false;restore()}
  }
  function buttonCue(event:MouseEvent){
    if(!event.isTrusted || !(event.target instanceof Element) || !event.target.closest('button:not(:disabled)')) return
    // Let a gameplay cue from the same activation take precedence over the click.
    queueMicrotask(()=>playCue('tap'))
  }

  document.addEventListener('pointerup',unlock,true)
  document.addEventListener('keydown',unlock,true)
  document.addEventListener('click',buttonCue,true)
  document.addEventListener('visibilitychange',visibility)
  orientation.addEventListener('change',visibility)
  window.addEventListener('pagehide',suspend)
  window.addEventListener('pageshow',visibility)
  return ()=>{
    document.removeEventListener('pointerup',unlock,true)
    document.removeEventListener('keydown',unlock,true)
    document.removeEventListener('click',buttonCue,true)
    document.removeEventListener('visibilitychange',visibility)
    orientation.removeEventListener('change',visibility)
    window.removeEventListener('pagehide',suspend)
    window.removeEventListener('pageshow',visibility)
    const active=session
    session=undefined
    active?.fetches.abort()
    if(active) void active.context.close().catch(()=>{})
    voices=0
    lastCue.clear()
    lastAction=-Infinity
  }
}

export function playCue(type:Cue,species?:string){
  const active=session
  if(!active || active.context.state!=='running' || interrupted || document.hidden ||
    mixer.muted || !mixer.volume || !mixer.effectsVolume) return
  const time=performance.now()
  if(time-(lastCue.get(type)??-Infinity)<(type==='invalid'?480:125)) return
  if(type==='tap' && time-lastAction<120) return
  if(type!=='tap' && type!=='level' && type!=='invalid' && time-lastAction<70) return
  const score=(species&&(type==='feed'||type==='feedPet')?animalCues[species]:undefined)??cues[type]??plant
  if(voices+score.tones.length>10) return
  lastCue.set(type,time)
  if(type!=='tap') lastAction=time
  const {context}=active
  const start=context.currentTime+.004
  for(const [frequency,delay,endPitch] of score.tones){
    const oscillator=context.createOscillator()
    const envelope=context.createGain()
    const at=start+delay
    const length=score.length??.12
    oscillator.type=score.sound??'sine'
    oscillator.frequency.setValueAtTime(frequency,at)
    if(endPitch) oscillator.frequency.exponentialRampToValueAtTime(endPitch,at+length)
    envelope.gain.setValueAtTime(.0001,at)
    envelope.gain.linearRampToValueAtTime(score.gain??.10,at+.014)
    envelope.gain.exponentialRampToValueAtTime(.0001,at+length)
    oscillator.connect(envelope).connect(active.effects)
    oscillator.start(at)
    oscillator.stop(at+length+.004)
    voices++
    oscillator.onended=()=>{
      oscillator.disconnect()
      envelope.disconnect()
      if(session===active) voices--
    }
  }
}
