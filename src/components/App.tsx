import { useEffect, useMemo, useRef, useState } from 'react'
import { buildingIndex, crops, cropIndex, maxLevel } from '../data/catalogue'
import { playCue } from '../game/audio'
import { loadPreferences, savePreferences } from '../storage/preferences'
import { useSaves } from '../storage/saves'
import { Settings } from './Settings'
import { type Action } from '../game/core/actions'
import { cellKey, inMap, zoneOf, type Cell } from '../game/core/grid'
import { capacity, clock, objectAt, obstruction, readySince, stockUsed, xpToNext } from '../game/core/state'
import { type MapSprite, type FarmMap } from '../game/renderer/map'
import { observeTime, useFarm } from '../store/farm'
import { FarmCanvas } from './FarmCanvas'
import { Icon } from './icons'
import { errors, label, tr, type Locale } from './labels'
import { Build, Context, Inventory, Land, Market, Missions, Orders, Sheet } from './Panels'

type Panel = 'shop'|'inventory'|'build'|'orders'|'missions'|'context'|'settings'|'land'
type Placement = { definition:string; object?:string; at?:Cell }
const panelInfo = {
  shop:['Market','ตลาด'], inventory:['Warehouse','โกดัง'], build:['Build','ก่อสร้าง'],
  orders:['Orders','ออเดอร์'], missions:['Missions','ภารกิจ'],
}
const tutorial = [
  ['Plant wheat in a garden plot.','ปลูกข้าวสาลีในแปลง'],
  ['Harvest a ripe crop.','เก็บพืชที่สุกแล้ว'],
  ['Open the coop and feed a chicken.','เปิดเล้าไก่และให้อาหารไก่'],
  ['Sell one item from the warehouse.','ขายสินค้าหนึ่งชิ้นจากโกดัง'],
  ['Complete a delivery on the order board.','ส่งออเดอร์บนกระดาน'],
] as const
const tutorialActions=['plant','harvest','feed','sell','order']
const decoration: MapSprite[] = [
  { id:'scenic-pine',x:20,y:22,sprite:'pine' },{ id:'scenic-tree',x:28,y:28,sprite:'tree' },
  { id:'scenic-flowers',x:23,y:28,sprite:'flower' },
  { id:'scenic-pine-west',x:20,y:29,sprite:'pine' },{ id:'scenic-flower-east',x:29,y:26,sprite:'flower' },
  { id:'scenic-pine-north',x:23,y:20,sprite:'pine' },
]
export function App() {
  const game = useFarm(state=>state.game)
  const error = useFarm(state=>state.error)
  const notice = useFarm(state=>state.notice)
  const command = useFarm(state=>state.command)
  const saveStatus = useSaves(state=>state.status)
  const returned = useSaves(state=>state.returned)
  const [delivery,setDelivery]=useState(0)
  const [preferences,setPreferences]=useState(loadPreferences)
  const lang:Locale=preferences.lang
  function send(action:Action){
    const ok=command(action)
    if(ok){
      if(action.type==='order' && !preferences.reduced) setDelivery(id=>id+1)
      playCue(action.type,preferences.volume,preferences.muted)
      if(tutorialActions[preferences.tutorialStep]===action.type) setPreferences(current=>({...current,tutorialStep:current.tutorialStep+1}))
    }
    return ok
  }
  const [now,setNow]=useState(Date.now)
  const [panel,setPanel]=useState<Panel>()
  const [selection,select]=useState<string>()
  const [landZone,setLandZone]=useState<number>()
  const [mode,setMode]=useState<'browse'|'plant'|'harvest'>('browse')
  const [seed,setSeed]=useState('wheat')
  const [placement,setPlacement]=useState<Placement>()
  const [portrait,setPortrait]=useState(matchMedia('(orientation: portrait)').matches)
  const [feedback,showFeedback]=useState(false)
  const map=useRef<FarmMap | undefined>(undefined)
  const time=clock(game,now)
  const selected=game.objects.find(row=>row.id===selection)
  const view=useMemo(()=> {
    const sprites: MapSprite[] = [...decoration.filter(tree=>!objectAt(game,tree))]
    const shelters=new Map<string,typeof game.herd>()
    for(const animal of game.herd){
      const occupants=shelters.get(animal.shelter)
      if(occupants) occupants.push(animal)
      else shelters.set(animal.shelter,[animal])
    }
    for(const object of game.objects){
      const row=buildingIndex[object.definition]
      const named=row.kind!=='plot' && row.kind!=='decoration'
      sprites.push({id:object.id,x:object.x,y:object.y,size:row.size,sprite:row.sprite,
        label:named?label(lang,row.name):undefined,signAction:named?tr(lang,'Inspect ','ดูอาคาร ')+label(lang,row.name):undefined,pen:row.kind==='shelter'||row.kind==='pet_shelter',ready:(object.jobs[0]?.end??Infinity)<=time || (object.ready??Infinity)<=time})
      if(object.plant){
        const plant=object.plant
        const stage=time>=plant.ready?2:time>=plant.planted+(plant.ready-plant.planted)*.33?1:0
        sprites.push({id:object.id+'-crop',x:object.x,y:object.y,sprite:plant.crop+'-'+stage,ready:stage===2})
      }
      const herd=shelters.get(object.id)??[]
      herd.forEach((animal,index)=>sprites.push({
        id:animal.id,x:object.x+row.size-1,y:object.y+row.size-1,
        sprite:animal.species+'-0',animalSlot:index,
        ready:animal.ready!==undefined && animal.ready<=time,
      }))
    }
    return sprites
  },[game,lang,time])
  const placementError=placement?.at ? obstruction(game,placement.at,buildingIndex[placement.definition].size,placement.object) : undefined
  useEffect(()=>{
    const media=matchMedia('(orientation: portrait)')
    const orient=()=>{setPortrait(media.matches);map.current?.cancelGesture()}
    media.addEventListener('change',orient)
    let away:number|undefined
    const tick=()=>{ if(!document.hidden){setNow(observeTime());useFarm.getState().refresh()} }
    const visibility=()=>{
      if(document.hidden){away=observeTime();return}
      if(away!==undefined){
        const count=readySince(useFarm.getState().game,away,observeTime())
        if(count) useSaves.setState({returned:count})
        away=undefined
      }
      tick()
    }
    const interval=window.setInterval(tick,1000)
    document.addEventListener('visibilitychange',visibility)
    return ()=>{
      media.removeEventListener('change',orient)
      clearInterval(interval)
      document.removeEventListener('visibilitychange',visibility)
    }
  },[])
  useEffect(()=>{document.documentElement.lang=lang;savePreferences(preferences)},[lang,preferences])
  useEffect(()=>{
    if(!notice) return
    showFeedback(true)
    const timer=window.setTimeout(()=>showFeedback(false),2200)
    return ()=>clearTimeout(timer)
  },[notice])

  function beginBuild(definition:string,object?:string) {
    setPanel(undefined)
    setMode('browse')
    setPlacement({ definition, object })
  }
  function tap(cell:Cell){
    if(!inMap(cell)) return
    if(placement){setPlacement({...placement,at:cell});return}
    const zone=zoneOf(cell)
    if(!game.zones.includes(zone)){setLandZone(zone);setPanel('land');return}
    const object=objectAt(game,cell)
    select(object?.id)
    setPanel(object?'context':undefined)
  }
  function sweep(cell:Cell){
    const latest=useFarm.getState().game
    const object=objectAt(latest,cell)
    if(object?.definition!=='plot') return
    if(mode==='plant' && !object.plant) send({type:'plant',plot:object.id,crop:seed})
    if(mode==='harvest' && object.plant && object.plant.ready<=clock(latest,Date.now())) send({type:'harvest',plot:object.id})
  }
  function confirmPlacement(){
    if(!placement?.at || placementError) return
    const action:Action=placement.object?{type:'move',object:placement.object,at:placement.at}:{type:'place',definition:placement.definition,at:placement.at}
    if(send(action)) setPlacement(undefined)
  }
  function selectPanel(next:Panel){
    setPlacement(undefined)
    setMode('browse')
    setPanel(panel===next?undefined:next)
  }
  const row=selected && buildingIndex[selected.definition]
  const preview=placement?.at ? {...placement.at,id:'pending',size:buildingIndex[placement.definition].size,sprite:buildingIndex[placement.definition].sprite,valid:!placementError} : undefined
  const props={game,lang,now,send}
  const title=panel==='context' && row ? label(lang,row.name) : panel==='settings'?tr(lang,'Settings','การตั้งค่า'):panel==='land'?tr(lang,'Expand land','ขยายที่ดิน'):panel && panel!=='context' ? label(lang,panelInfo[panel]) : ''
  const nextXP=xpToNext(game.level)
  const zoneSelected = placement?.at && zoneOf(placement.at)
  return <main className="game" data-reduced={preferences.reduced}>
    <div className="landscape" inert={portrait}>
      <FarmCanvas quality={preferences.quality} reduced={preferences.reduced} frame={{zones:game.zones,objects:view,pauseMotion:panel==='settings',signs:mode==='browse'&&!placement&&!portrait,selected:row && selected && {id:selected.id,x:selected.x,y:selected.y,size:row.size,sprite:row.sprite},preview}}
        options={{
          mode:()=>portrait?'blocked':placement?'place':mode!=='browse'?'sweep':'browse',
          select:tap,sweep,hold:cell=>{const object=objectAt(game,cell);if(object) beginBuild(object.definition,object.id)},
        }} controls={value=>{map.current=value}}/>
      <header className="map-hud">
        <div className="brand"><Icon name="farm"/><strong>Farm Village</strong></div>
        <div className="hud-chip level"><span>{tr(lang,'Level','ระดับ')} {game.level}</span><progress aria-label="XP" value={game.level===maxLevel?nextXP:game.xp} max={nextXP}/></div>
        <div className="hud-chip"><Icon name="coin"/><strong>{game.coins.toLocaleString(lang)}</strong></div>
        <button className="hud-chip" aria-label={tr(lang,'Open warehouse','เปิดโกดัง')} onClick={()=>selectPanel('inventory')}><Icon name="inventory"/>{stockUsed(game)}/{capacity(game)}</button>
        <button className="hud-chip language" onClick={()=>setPreferences({...preferences,lang:lang==='en'?'th':'en'})} aria-label={tr(lang,'Switch language','เปลี่ยนภาษา')}>{lang==='en'?'ไทย':'EN'}</button>
        <button className="hud-chip" onClick={()=>selectPanel('settings')} aria-label={tr(lang,'Settings','การตั้งค่า')}><Icon name="settings"/></button>
      </header>
      {(returned>0 || !['ready','loading'].includes(saveStatus)) && <aside className="save-banner" role="status">
        {saveStatus==='read-only'?tr(lang,'This farm is open in another tab.','ฟาร์มนี้เปิดอยู่ในแท็บอื่น'):
         saveStatus==='corrupt'?tr(lang,'Save could not be opened. Export recovery data in Settings.','เปิดเซฟไม่ได้ ส่งออกข้อมูลกู้คืนได้ในการตั้งค่า'):
         saveStatus==='backup'?tr(lang,'Recovered the last good backup.','กู้คืนข้อมูลสำรองล่าสุดแล้ว'):
         saveStatus==='error'?tr(lang,'Could not save to this device.','บันทึกลงอุปกรณ์ไม่ได้'):
         tr(lang,'Ready since your last visit: ','พร้อมเก็บตั้งแต่ครั้งก่อน: ')+returned}
        {returned>0 && <button aria-label={tr(lang,'Dismiss summary','ปิดสรุป')} onClick={()=>useSaves.setState({returned:0})}><Icon name="close"/></button>}
      </aside>}
      {preferences.tutorialStep<5 && !placement && <aside className="tutorial">
        <Icon name="plant"/><span>{label(lang,tutorial[preferences.tutorialStep])}</span>
        <button aria-label={tr(lang,'Skip tutorial','ข้ามบทสอน')} onClick={()=>setPreferences({...preferences,tutorialStep:5})}><Icon name="close"/></button>
      </aside>}
      <span className="sr-only" data-selection>{row?label(lang,row.name):tr(lang,'Village map','แผนที่หมู่บ้าน')}</span>
      <nav className="map-controls" aria-label={tr(lang,'Map controls','ควบคุมแผนที่')}>
        <button onClick={()=>map.current?.zoomBy(1.2)} aria-label={tr(lang,'Zoom in','ซูมเข้า')}>+</button>
        <button onClick={()=>map.current?.zoomBy(1/1.2)} aria-label={tr(lang,'Zoom out','ซูมออก')}>−</button>
        <button onClick={()=>map.current?.recenter()} aria-label={tr(lang,'Center','จัดกึ่งกลาง')}><Icon name="center"/></button>
      </nav>
      <nav className="farm-tools" aria-label={tr(lang,'Farm tools','เครื่องมือฟาร์ม')}>
        <button aria-pressed={mode==='plant'} onClick={()=>{setPanel(undefined);setPlacement(undefined);setMode(mode==='plant'?'browse':'plant')}}><Icon name="plant"/><span>{tr(lang,'Plant','ปลูก')}</span></button>
        <button aria-pressed={mode==='harvest'} onClick={()=>{setPanel(undefined);setPlacement(undefined);setMode(mode==='harvest'?'browse':'harvest')}}><Icon name="harvest"/><span>{tr(lang,'Harvest','เก็บเกี่ยว')}</span></button>
        {mode==='plant' && <select aria-label={tr(lang,'Seed type','ชนิดเมล็ด')} value={seed} onChange={event=>setSeed(event.target.value)}>
          {crops.filter(crop=>crop.level<=game.level).map(crop=><option key={crop.id} value={crop.id}>{label(lang,cropIndex[crop.id].name)}</option>)}
        </select>}
      </nav>
      <nav className="farm-dock" aria-label={tr(lang,'Farm menu','เมนูฟาร์ม')}>
        {(Object.keys(panelInfo) as Array<keyof typeof panelInfo>).map(id=>
          <button key={id} aria-pressed={panel===id} onClick={()=>selectPanel(id)}><Icon name={id}/><span>{label(lang,panelInfo[id])}</span></button>)}
      </nav>
      {panel && title && <Sheet key={title} title={title} lang={lang} close={()=>setPanel(undefined)}>
        {panel==='settings' && <Settings value={preferences} change={setPreferences}/>}
        {panel==='shop' && <Market {...props}/>}
        {panel==='inventory' && <Inventory {...props}/>}
        {panel==='build' && <Build {...props} choose={beginBuild} land={()=>{setLandZone(undefined);setPanel('land')}}/>}
        {panel==='land' && <Land {...props} highlight={landZone}/>}
        {panel==='orders' && <Orders {...props}/>}
        {panel==='missions' && <Missions {...props}/>}
        {panel==='context' && selected && <Context {...props} object={selected} move={()=>beginBuild(selected.definition,selected.id)}/>}
      </Sheet>}
      {placement && <aside className="placement">
        <strong>{label(lang,buildingIndex[placement.definition].name)}</strong>
        <span>{placementError?label(lang,errors[placementError]):placement.at?tr(lang,'Ready to place','วางได้'):tr(lang,'Tap a tile','แตะช่องบนแผนที่')}</span>
        <button disabled={!placement.at || !!placementError} onClick={confirmPlacement}>{tr(lang,'Confirm','ยืนยัน')}</button>
        <button className="secondary" onClick={()=>setPlacement(undefined)}>{tr(lang,'Cancel','ยกเลิก')}</button>
        {zoneSelected!==undefined && <span className="sr-only">{cellKey(placement.at!)}</span>}
      </aside>}
      {delivery>0 && <div className="truck-departure" key={delivery} aria-hidden="true" onAnimationEnd={()=>setDelivery(0)}>
        <span className="truck-box"/><span className="truck-cab"/><span className="truck-wheel"/><span className="truck-wheel rear"/>
      </div>}
      <div className="notice" aria-live="polite" data-visible={feedback}>{feedback && (error?label(lang,errors[error]??errors.unknown):tr(lang,'Done','สำเร็จ'))}</div>
    </div>
    <section className="rotate"><Icon name="farm"/><h1>{tr(lang,'Turn your device','หมุนอุปกรณ์')}</h1><p>{tr(lang,'Farm Village is played in landscape.','Farm Village เล่นในแนวนอน')}</p></section>
  </main>
}
