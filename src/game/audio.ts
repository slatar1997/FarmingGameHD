import { climateAt, type ClimateEvent, type Weather } from './core/climate'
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
  clearTree:{tones:[[245,0,92],[175,.12,55]],sound:'triangle',length:.14,gain:.13},
  place,move:place,expand:place,order:reward,claimDaily:reward,claimAchievement:reward,
  level:{tones:[[523,0],[659,.07],[784,.14],[1046,.23],[1318,.32]],length:.20,gain:.13},
}

type Track = {
  url:string; gain:GainNode; desired:number; retryAt?:number; loading?:Promise<void>; buffer?:AudioBuffer; source?:AudioBufferSourceNode
}
type AudioSession = {
  context:AudioContext; master:GainNode; effects:GainNode; music:Track; beds:Map<string,Track>; bed?:Track; retiring?:Track;
  thunderTimer?:number; thunder?:AudioBufferSourceNode; fetches:AbortController
}
let session:AudioSession|undefined
let mixer:Mixer={muted:false,volume:.45,musicVolume:.38,effectsVolume:.8,ambienceVolume:.30}
let interrupted=false
let weather:ClimateEvent|undefined
const tracks:Record<Weather,string>={
  sunny:'meadow-air.wav',mild:'meadow-air.wav',cloudy:'weather-wind.mp3',fog:'weather-wind.mp3',
  drizzle:'weather-drizzle.mp3',rain:'cove-rain.wav',storm:'weather-storm.mp3',rainbow:'meadow-air.wav',
  snow:'weather-snow.mp3',heavySnow:'weather-winter.mp3',
}
// Match the imported rain bed's level while keeping calm and snowy conditions quieter.
const bedTrim:Record<string,number>={
  'weather-wind.mp3':.21,'weather-drizzle.mp3':.25,'weather-heavy-rain.mp3':.40,
  'weather-storm.mp3':.37,'weather-winter.mp3':.26,'weather-snow.mp3':.18,
}
const fadeTime=1.65
let voices=0
let lastAction=-Infinity
const lastCue=new Map<Cue,number>()

function bus(context:AudioContext,target:AudioNode){
  const gain=context.createGain()
  gain.gain.value=0
  gain.connect(target)
  return gain
}

function loadTrack(active:AudioSession,track:Track,onReady:()=>void){
  if(track.retryAt && performance.now()<track.retryAt) return
  track.loading??=fetch(publicAsset(track.url),{signal:active.fetches.signal})
    .then(response=>{
      if(!response.ok) throw Error('Loop unavailable')
      return response.arrayBuffer()
    })
    .then(bytes=>active.context.decodeAudioData(bytes))
    .then(buffer=>{
      track.buffer=buffer
      if(session===active) onReady()
    })
    .catch(()=>{track.retryAt=performance.now()+5000})
    .finally(()=>{track.loading=undefined})
}

function startLoop(active:AudioSession,track:Track){
  const source=active.context.createBufferSource()
  source.buffer=track.buffer!
  source.loop=true
  source.connect(track.gain)
  source.start()
  source.onended=()=>{
    source.disconnect()
    if(track.source===source) track.source=undefined
    if(active.retiring===track && !track.source) active.retiring=undefined
  }
  track.source=source
}

function stopTrack(track:Track,at?:number){
  if(!track.source) return
  track.source.stop(at)
  if(at===undefined){
    track.source.disconnect()
    track.source=undefined
  }
}

function bedTrack(active:AudioSession,name:string){
  const track=active.beds.get(name)??{url:'/audio/'+name,gain:bus(active.context,active.master),desired:0}
  active.beds.set(name,track)
  return track
}

function fade(track:Track,value:number,at:number){
  const gain=track.gain.gain
  gain.cancelScheduledValues(at)
  gain.setValueAtTime(gain.value,at)
  gain.linearRampToValueAtTime(value,at+fadeTime)
}

function clearThunder(active:AudioSession){
  clearTimeout(active.thunderTimer)
  active.thunderTimer=undefined
  active.thunder?.stop()
  active.thunder=undefined
}

function scheduleThunder(active:AudioSession){
  if(active.thunderTimer!==undefined || active.thunder) return
  const track=bedTrack(active,'weather-thunder.mp3')
  if(!track.buffer){loadTrack(active,track,()=>setFarmAudio(mixer));return}
  active.thunderTimer=window.setTimeout(()=>{
    active.thunderTimer=undefined
    if(session!==active||interrupted||!stormNow()||mixer.muted||!mixer.ambienceVolume) return
    const source=active.context.createBufferSource()
    source.buffer=track.buffer!
    source.connect(track.gain)
    track.gain.gain.value=mixer.ambienceVolume*.27
    active.thunder=source
    source.onended=()=>{
      source.disconnect()
      if(active.thunder===source){
        active.thunder=undefined
        if(stormNow()&&!interrupted&&session===active) scheduleThunder(active)
      }
    }
    source.start()
  },8500+Math.random()*14_000)
}

function currentWeather(){
  const time=Date.now()
  return weather && (time>=weather.end||time<weather.start) ? climateAt(time) : weather
}
function weatherBed(){
  const event=currentWeather()
  if(!event) return 'meadow-air.wav'
  if(event.weather==='rain'&&Math.floor(event.start/60000)%2===0) return 'weather-heavy-rain.mp3'
  return tracks[event.weather]
}
const stormNow=()=>currentWeather()?.weather==='storm'

function reconcileBed(active:AudioSession){
  const at=active.context.currentTime
  const playing=!mixer.muted && mixer.volume>0 && active.context.state==='running' && !interrupted
  const name=weatherBed()
  const volume=mixer.ambienceVolume*.58*(bedTrim[name]??1)
  const requested=bedTrack(active,name)
  if(!playing||!volume){
    if(active.bed?.desired){active.bed.desired=0;fade(active.bed,0,at)}
    clearThunder(active)
    return
  }
  if(stormNow()) scheduleThunder(active)
  else clearThunder(active)
  if(!requested.buffer){loadTrack(active,requested,()=>setFarmAudio(mixer));return}
  if(active.bed===requested && requested.source){
    if(requested.desired!==volume){
      requested.desired=volume
      fade(requested,volume,at)
    }
    return
  }
  if(active.retiring) stopTrack(active.retiring)
  const previous=active.bed
  if(previous && previous!==requested && previous.source){
    fade(previous,0,at)
    stopTrack(previous,at+fadeTime+.03)
    active.retiring=previous
  }else active.retiring=undefined
  requested.gain.gain.cancelScheduledValues(at)
  requested.gain.gain.setValueAtTime(0,at)
  requested.desired=volume
  startLoop(active,requested)
  fade(requested,volume,at)
  active.bed=requested
}

export function setFarmAudio(next:Mixer){
  mixer=next
  const active=session
  if(!active) return
  const at=active.context.currentTime
  active.master.gain.setTargetAtTime(mixer.muted?0:mixer.volume,at,.050)
  active.effects.gain.setTargetAtTime(mixer.effectsVolume,at,.03)
  const music=active.music
  music.gain.gain.setTargetAtTime(mixer.musicVolume*.62,at,.065)
  if(!music.source&&mixer.musicVolume&&!mixer.muted&&active.context.state==='running'&&!interrupted){
    if(music.buffer) startLoop(active,music)
    else loadTrack(active,music,()=>setFarmAudio(mixer))
  }
  reconcileBed(active)
}

export function setFarmWeather(next:ClimateEvent|undefined){
  if(weather===next) return
  weather=next
  setFarmAudio(mixer)
}

export function startFarmAudio(blockPortrait:()=>boolean){
  const orientation=matchMedia('(orientation: portrait)')
  function restore(){
    const active=session
    if(!active || interrupted) return
    if(active.bed && active.bed.url!=='/audio/'+weatherBed()){
      stopTrack(active.bed)
      active.bed=undefined
    }
    if(active.context.state==='running') setFarmAudio(mixer)
    else void active.context.resume().then(()=>{
      if(session!==active) return
      if(interrupted) void active.context.suspend().catch(()=>{})
      else setFarmAudio(mixer)
    }).catch(()=>{})
  }
  function unlock(event:Event){
    if(!event.isTrusted || document.hidden || (orientation.matches&&blockPortrait())) return
    interrupted=false
    try{
      if(!session){
        const context=new AudioContext()
        const master=bus(context,context.destination)
        session={
          context,master,effects:bus(context,master),fetches:new AbortController(),
          music:{url:'/audio/meadow-music.wav',gain:bus(context,master),desired:0},
          beds:new Map(),
        }
      }
      restore()
    }catch{ /* Audio is optional on browsers that cannot create a context. */ }
  }
  function suspend(){
    interrupted=true
    if(session){
      clearThunder(session)
      if(session.retiring) stopTrack(session.retiring)
      session.retiring=undefined
      void session.context.suspend().catch(()=>{})
    }
  }
  function visibility(){
    if(document.hidden||(orientation.matches&&blockPortrait())) suspend()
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
    if(active) clearThunder(active)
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
