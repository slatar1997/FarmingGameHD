import { useEffect, useMemo, useRef, useState } from 'react'
import { buildingIndex, cropIndex, crops, maxLevel } from '../data/catalogue'
import { playCue } from '../game/audio'
import { loadPreferences, savePreferences } from '../storage/preferences'
import { useSaves } from '../storage/saves'
import { Settings } from './Settings'
import { type Action } from '../game/core/actions'
import { cellKey, inMap, zoneOf, type Cell } from '../game/core/grid'
import { capacity, clock, objectAt, obstruction, quantity, readySince, stockUsed, xpToNext } from '../game/core/state'
import { type MapSprite, type FarmMap } from '../game/renderer/map'
import { observeTime, useFarm } from '../store/farm'
import { FarmCanvas } from './FarmCanvas'
import { Icon } from './icons'
import { errors, label, tr, type Locale } from './labels'
import { Build, Context, Inventory, Land, Market, Missions, Orders, Sheet, SpriteIcon } from './Panels'

type Panel = 'menu'|'shop'|'inventory'|'build'|'orders'|'missions'|'context'|'settings'|'land'
type Placement = { definition:string; object?:string; at?:Cell }
const panelInfo = {
  shop:['Market','ตลาด'], inventory:['Warehouse','โกดัง'], build:['Build','ก่อสร้าง'],
  orders:['Orders','ออเดอร์'], missions:['Missions','ภารกิจ'],
}
const tutorial = [
  ['Choose a seed, then drag across empty plots.','เลือกเมล็ดแล้วลากผ่านแปลงว่าง'],
  ['Swipe across ripe crops.','ลากผ่านพืชที่สุกเพื่อเก็บเกี่ยว'],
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
  { id:'scenic-willow',x:21,y:28,sprite:'tree_willow' },{ id:'scenic-stones',x:28,y:21,sprite:'stone' },
  { id:'scenic-shrub',x:26,y:29,sprite:'shrub' },{ id:'scenic-maple',x:29,y:29,sprite:'tree_maple' },
  { id:'scenic-tulips',x:20,y:25,sprite:'tulip_bed' },{ id:'scenic-tree-east',x:29,y:22,sprite:'tree_birch' },
]
const meadow:MapSprite[] = [
  {id:'meadow-pine-west',x:19,y:23,sprite:'pine',scale:.78},
  {id:'meadow-stone-west',x:19,y:26,sprite:'stone',scale:.68},
  {id:'meadow-shrubs-southwest',x:20,y:30,sprite:'shrub',scale:.64},
  {id:'meadow-willow-south',x:23,y:31,sprite:'tree_willow',scale:.77},
  {id:'meadow-stones-south',x:27,y:31,sprite:'stone',scale:.83},
  {id:'meadow-pine-east',x:31,y:24,sprite:'pine',scale:.73},
  {id:'meadow-shrubs-east',x:30,y:27,sprite:'shrub',scale:.63},
  {id:'meadow-flowers-east',x:30,y:29,sprite:'flower',scale:.72},
  {id:'meadow-stones-north',x:22,y:19,sprite:'stone',scale:.75},
  {id:'meadow-birch-north',x:27,y:19,sprite:'tree_birch',scale:.72},
]
const roads:Cell[] = [
  ...Array.from({length:7},(_,i)=>({x:23+i,y:24})),
  {x:23,y:23},{x:23,y:22},{x:23,y:21},{x:24,y:21},
  {x:23,y:25},{x:23,y:26},{x:23,y:27},{x:24,y:27},
  {x:26,y:23},{x:26,y:22},{x:27,y:22},{x:28,y:22},
]
const directions=[[1,0],[0,1],[-1,0],[0,-1]] as const
const dirt=new Set(['path','path_clay'])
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
      if(action.type==='plant') setPreferences(current=>current.seed===action.crop?current:{...current,seed:action.crop})
      if(action.type==='order' && !preferences.reduced) setDelivery(id=>id+1)
      setActionFeedback(action.type==='order'?tr(lang,'Delivery sent','ส่งออเดอร์แล้ว'):
        action.type==='harvest'||action.type==='collectFruit'?tr(lang,'Harvested','เก็บเกี่ยวแล้ว'):
        action.type==='plant'?tr(lang,'Planted','ปลูกแล้ว'):undefined)
      playCue(action.type,preferences.volume,preferences.muted)
      setPreferences(current=>tutorialActions[current.tutorialStep]===action.type?{...current,tutorialStep:current.tutorialStep+1}:current)
    }
    return ok
  }
  const [now,setNow]=useState(Date.now)
  const [panel,setPanel]=useState<Panel>()
  const [selection,select]=useState<string>()
  const [landZone,setLandZone]=useState<number>()
  const [mode,setMode]=useState<'browse'|'plant'>('browse')
  const seed=preferences.seed && cropIndex[preferences.seed].level<=game.level ? preferences.seed : undefined
  const [actionFeedback,setActionFeedback]=useState<string>()
  const [placement,setPlacement]=useState<Placement>()
  const [portrait,setPortrait]=useState(matchMedia('(orientation: portrait)').matches)
  const [feedback,showFeedback]=useState(false)
  const map=useRef<FarmMap | undefined>(undefined)
  const menuButton=useRef<HTMLButtonElement>(null)
  const time=clock(game,now)
  const selected=game.objects.find(row=>row.id===selection)
  const view=useMemo(()=> {
    const sprites:MapSprite[]=meadow.filter(prop=>!objectAt(game,prop))
    sprites.push(...decoration.filter(tree=>game.zones.includes(zoneOf(tree))&&!objectAt(game,tree)))
    const paths=roads.filter(cell=>game.zones.includes(zoneOf(cell))&&!objectAt(game,cell))
    const pathKeys=new Set([...paths,...game.objects.filter(object=>dirt.has(buildingIndex[object.definition].sprite))].map(cellKey))
    const roadSprite=({x,y}:Cell,clay=false)=>{
      const mask=directions.reduce((value,[dx,dy],bit)=>value|(pathKeys.has(cellKey({x:x+dx,y:y+dy}))?1<<bit:0),0)
      return (clay?'clay-road-':'dirt-road-')+mask
    }
    for(const cell of paths) sprites.push({...cell,id:'scenic-road-'+cellKey(cell),sprite:roadSprite(cell),ground:true})
    const shelters=new Map<string,typeof game.herd>()
    for(const animal of game.herd){
      const occupants=shelters.get(animal.shelter)
      if(occupants) occupants.push(animal)
      else shelters.set(animal.shelter,[animal])
    }
    for(const object of game.objects){
      const row=buildingIndex[object.definition]
      const named=!['plot','decoration','orchard'].includes(row.kind)
      const herd=shelters.get(object.id)??[]
      const machineReady=row.kind==='machine' && (object.jobs[0]?.end??Infinity)<=time
      const collectable=machineReady || herd.some(animal=>(animal.ready??Infinity)<=time)
      const status=row.kind==='machine' ? machineReady ? tr(lang,'Ready','พร้อมเก็บ') :
        object.jobs.length ? tr(lang,'Working','กำลังผลิต') : tr(lang,'Idle','ว่าง') :
        row.kind==='shelter' && herd.length ? collectable ? tr(lang,'Ready','พร้อมเก็บ') :
        herd.some(animal=>animal.ready===undefined) ? tr(lang,'Hungry','หิว') : tr(lang,'Working','กำลังผลิต') : undefined
      const pen=row.kind==='shelter'||row.kind==='pet_shelter'
      const orchardRipe=row.kind==='orchard' && (object.ready??Infinity)<=time
      const path=dirt.has(row.sprite)
      const sprite=path?roadSprite(object,row.sprite==='path_clay'):orchardRipe?row.sprite+'-ripe':row.sprite
      sprites.push({id:object.id,x:object.x,y:object.y,size:row.size,sprite,machine:row.kind==='machine',ground:path,
        label:named?label(lang,row.name):undefined,status,signAction:named?tr(lang,'Inspect ','ดูอาคาร ')+label(lang,row.name):undefined,pen,ready:(object.jobs[0]?.end??Infinity)<=time || (object.ready??Infinity)<=time})
      if(pen) sprites.push({id:object.id+'-front',x:object.x,y:object.y,size:row.size,sprite:row.sprite+'-front',front:true})
      if(object.plant){
        const plant=object.plant
        const stage=time>=plant.ready?2:time>=plant.planted+(plant.ready-plant.planted)*.33?1:0
        sprites.push({id:object.id+'-crop',x:object.x,y:object.y,sprite:plant.crop+'-'+stage,ready:stage===2,readyOffset:{x:0,y:-15}})
      }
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
    map.current?.cancelGesture()
    const original=game.objects.find(row=>row.id===object)
    setPlacement({ definition, object, at:original && {x:original.x,y:original.y} })
  }
  function tap(cell:Cell){
    if(!inMap(cell)) return
    if(placement){setPlacement({...placement,at:cell});return}
    const zone=zoneOf(cell)
    if(!game.zones.includes(zone)){setMode('browse');setLandZone(zone);setPanel('land');return}
    if(mode==='plant'){
      const plot=objectAt(useFarm.getState().game,cell)
      if(plot?.plant) inspect(cell)
      else if(plot?.definition==='plot') plant(cell)
      return
    }
    if(harvestAction(cell)){
      harvest(cell)
      return
    }
    inspect(cell)
  }
  function inspect(cell:Cell){
    const object=objectAt(useFarm.getState().game,cell)
    select(object?.id)
    setPanel(object?'context':undefined)
  }
  function harvestAction(cell:Cell):Action|undefined {
    const latest=useFarm.getState().game
    const object=objectAt(latest,cell)
    if(!object) return
    const observed=clock(latest,observeTime())
    if(object.plant && object.plant.ready<=observed) return {type:'harvest',plot:object.id}
    if(buildingIndex[object.definition].kind==='orchard' && (object.ready??Infinity)<=observed) return {type:'collectFruit',object:object.id}
  }
  function harvest(cell:Cell){
    const action=harvestAction(cell)
    if(!action) return
    setPanel(undefined)
    select(undefined)
    if(send(action)) map.current?.pulse(cell,'harvest')
  }
  function plantAction(cell:Cell):Action|undefined {
    if(mode!=='plant' || !seed || panel) return
    const latest=useFarm.getState().game
    const object=objectAt(latest,cell)
    if(object?.definition==='plot' && !object.plant) return {type:'plant',plot:object.id,crop:seed}
  }
  function plant(cell:Cell){
    const action=plantAction(cell)
    if(action?.type==='plant' && quantity(useFarm.getState().game,action.crop)>0 && send(action)) map.current?.pulse(cell,'plant')
  }
  function confirmPlacement(){
    if(!placement?.at || placementError) return
    const action:Action=placement.object?{type:'move',object:placement.object,at:placement.at}:{type:'place',definition:placement.definition,at:placement.at}
    if(send(action)) setPlacement(undefined)
  }
  function selectPanel(next:Panel){
    map.current?.cancelGesture()
    setPlacement(undefined)
    setMode('browse')
    setPanel(panel===next?undefined:next)
  }
  const row=selected && buildingIndex[selected.definition]
  const placementCost=placement && !placement.object ? buildingIndex[placement.definition].cost : 0
  const preview=placement?.at ? {...placement.at,id:'pending',size:buildingIndex[placement.definition].size,sprite:buildingIndex[placement.definition].sprite,valid:!placementError} : undefined
  const props={game,lang,now,send}
  const title=panel==='context' && row ? label(lang,row.name) : panel==='settings'?tr(lang,'Settings','การตั้งค่า'):panel==='land'?tr(lang,'Expand land','ขยายที่ดิน'):panel && panel!=='context' && panel!=='menu' ? label(lang,panelInfo[panel]) : ''
  const nextXP=xpToNext(game.level)
  const zoneSelected = placement?.at && zoneOf(placement.at)
  return <main className="game" data-reduced={preferences.reduced}>
    <div className="landscape" inert={portrait}>
      <FarmCanvas quality={preferences.quality} reduced={preferences.reduced} frame={{zones:game.zones,objects:view,pauseMotion:panel==='settings',signs:mode==='browse'&&!placement&&!portrait&&!panel,selected:row && selected && {id:selected.id,x:selected.x,y:selected.y,size:row.size,sprite:row.sprite},preview}}
        options={{
          mode:()=>portrait||panel==='settings'?'blocked':placement?'place':mode,
          select:tap,inspect,position:cell=>setPlacement(current=>current && (current.at?.x!==cell.x || current.at?.y!==cell.y)?{...current,at:cell}:current),canPlant:cell=>!!plantAction(cell),plant,canHarvest:cell=>!!harvestAction(cell),harvest,hold:cell=>{const object=objectAt(game,cell);if(object) beginBuild(object.definition,object.id)},
        }} controls={value=>{map.current=value}}/>
      <header className="map-hud">
        <div className="brand"><Icon name="farm"/><strong>Farm Village</strong></div>
        <div className="hud-chip level"><span>{tr(lang,'Level','ระดับ')} {game.level}</span><progress aria-label="XP" value={game.level===maxLevel?nextXP:game.xp} max={nextXP}/></div>
        <div className="hud-chip"><Icon name="coin"/><strong>{game.coins.toLocaleString(lang)}</strong></div>
        <button className="hud-chip" aria-label={tr(lang,'Warehouse','โกดัง')} onClick={()=>selectPanel('inventory')}><Icon name="inventory"/>{stockUsed(game)}/{capacity(game)}</button>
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
      {preferences.tutorialStep<5 && !placement && mode!=='plant' && !panel && <aside className="tutorial">
        <Icon name="plant"/><span>{label(lang,tutorial[preferences.tutorialStep])}</span>
        <button aria-label={tr(lang,'Skip tutorial','ข้ามบทสอน')} onClick={()=>setPreferences({...preferences,tutorialStep:5})}><Icon name="close"/></button>
      </aside>}
      <span className="sr-only" data-selection>{row?label(lang,row.name):tr(lang,'Village map','แผนที่หมู่บ้าน')}</span>
      <nav className="map-controls" aria-label={tr(lang,'Map controls','ควบคุมแผนที่')}>
        <button onClick={()=>map.current?.zoomBy(1.2)} aria-label={tr(lang,'Zoom in','ซูมเข้า')}>+</button>
        <button onClick={()=>map.current?.zoomBy(1/1.2)} aria-label={tr(lang,'Zoom out','ซูมออก')}>−</button>
        <button onClick={()=>map.current?.recenter()} aria-label={tr(lang,'Center','จัดกึ่งกลาง')}><Icon name="center"/></button>
      </nav>
      <div className="farm-toolbar">
        <nav className="farm-dock" aria-label={tr(lang,'Farm controls','เครื่องมือฟาร์ม')}>
          <button aria-expanded={mode==='plant'} aria-controls={mode==='plant'?'seed-picker':undefined} onClick={()=>{
            map.current?.cancelGesture()
            setPanel(undefined)
            setPlacement(undefined)
            select(undefined)
            setMode(mode==='plant'?'browse':'plant')
          }}>
            <Icon name="plant"/><span>{tr(lang,'Plant','ปลูก')}</span>
          </button>
          <button aria-pressed={panel==='orders'} onClick={()=>selectPanel('orders')}><Icon name="orders"/><span>{label(lang,panelInfo.orders)}</span></button>
          <button ref={menuButton} aria-expanded={panel==='menu'} aria-controls="farm-more" onClick={()=>selectPanel('menu')}>
            <Icon name="menu"/><span>{tr(lang,'Menu','เมนู')}</span>
          </button>
        </nav>
        {mode==='plant' && <div id="seed-picker" className="seed-picker" role="group" aria-label={tr(lang,'Seeds','เมล็ดพันธุ์')}>
          <p className="seed-hint" role="status">{!seed ? tr(lang,'Choose a seed','เลือกเมล็ด') : quantity(game,seed)>0
            ? tr(lang,'Drag across empty plots','ลากผ่านแปลงว่าง')
            : tr(lang,'Out of this seed','เมล็ดชนิดนี้หมดแล้ว')}</p>
          <div className="seed-list">
            {crops.filter(crop=>crop.level<=game.level).map(crop=>{
              const count=quantity(game,crop.id)
              return <button key={crop.id} aria-label={label(lang,crop.name)} aria-description={tr(lang,count+' available','มี '+count+' เมล็ด')} aria-pressed={seed===crop.id} disabled={count===0}
                onClick={()=>{map.current?.cancelGesture();setPreferences(current=>({...current,seed:crop.id}))}}>
                <SpriteIcon sprite={crop.id+'-2'}/>
                <span>{label(lang,crop.name)}</span><small>{count}</small>
              </button>
            })}
          </div>
        </div>}
      </div>
      {panel==='menu' && <nav id="farm-more" className="farm-more" aria-label={tr(lang,'More farm actions','เมนูเพิ่มเติม')} onKeyDown={event=>{
        if(event.key==='Escape'){setPanel(undefined);menuButton.current?.focus()}
      }}>
        {(['shop','build','missions'] as const).map(id=>
          <button key={id} onClick={()=>selectPanel(id)}><Icon name={id}/><span>{label(lang,panelInfo[id])}</span></button>)}
      </nav>}
      {panel && title && <Sheet key={title} title={title} lang={lang} compact={panel==='context'&&row?.kind==='plot'} close={()=>setPanel(undefined)}>
        {panel==='settings' && <Settings value={preferences} change={setPreferences}/>}
        {panel==='shop' && <Market {...props}/>}
        {panel==='inventory' && <Inventory {...props}/>}
        {panel==='build' && <Build {...props} choose={beginBuild} land={()=>{setLandZone(undefined);setPanel('land')}}/>}
        {panel==='land' && <Land {...props} highlight={landZone}/>}
        {panel==='orders' && <Orders {...props} openSource={source=>{
          if(source==='market'){selectPanel('shop');return}
          const owned=game.objects.find(object=>object.definition===source)
          if(owned){select(owned.id);setPanel('context');map.current?.focus(owned)}
          else selectPanel('build')
        }}/>}
        {panel==='missions' && <Missions {...props}/>}
        {panel==='context' && selected && <Context {...props} object={selected} move={()=>beginBuild(selected.definition,selected.id)}/>}
      </Sheet>}
      {placement && <aside className="placement" onKeyDown={event=>{
        if(event.key==='Escape'){map.current?.cancelGesture();setPlacement(undefined)}
      }}>
        <strong>{label(lang,buildingIndex[placement.definition].name)}</strong>
        <span>{placementError?label(lang,errors[placementError]):placement.at?tr(lang,'Drag preview to position','ลากตัวอย่างเพื่อจัดตำแหน่ง'):tr(lang,'Tap a tile to preview','แตะช่องเพื่อดูตัวอย่าง')}</span>
        {!!placementCost && <span>{placementCost} {tr(lang,'coins','เหรียญ')}</span>}
        <button disabled={!placement.at || !!placementError} onClick={confirmPlacement}>{tr(lang,'Confirm','ยืนยัน')}</button>
        <button className="secondary" onClick={()=>setPlacement(undefined)}>{tr(lang,'Cancel','ยกเลิก')}</button>
        {zoneSelected!==undefined && <span className="sr-only">{cellKey(placement.at!)}</span>}
      </aside>}
      {delivery>0 && <div className="truck-departure" key={delivery} aria-hidden="true" onAnimationEnd={()=>setDelivery(0)}>
        <span className="truck-box"/><span className="truck-cab"/><span className="truck-wheel"/><span className="truck-wheel rear"/>
      </div>}
      <div className="notice" aria-live="polite" data-visible={feedback}>{feedback && (error?label(lang,errors[error]??errors.unknown):(actionFeedback??tr(lang,'Done','สำเร็จ')))}</div>
    </div>
    <section className="rotate"><Icon name="farm"/><h1>{tr(lang,'Turn your device','หมุนอุปกรณ์')}</h1><p>{tr(lang,'Farm Village is played in landscape.','Farm Village เล่นในแนวนอน')}</p></section>
  </main>
}
