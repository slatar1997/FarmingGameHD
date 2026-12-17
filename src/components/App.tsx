import { useGraphicsStatus } from '../game/renderer/quality'
import { objectLevel, sharedLevel, stage } from '../game/core/upgrades'
import { ObjectiveNotice, useObjectiveNotices, type ObjectiveTarget } from './ObjectiveNotices'
import { useOffline } from '../storage/pwa'
import { animalYield, climateAt, cropYield } from '../game/core/climate'
import { naturalTrees, treeAt, treeById, treePresent, woodYield } from '../game/core/trees'
import { ClimateDetails, climateName } from './ClimateUI'
import type { FarmTarget } from '../game/renderer/swipePath'
import type { MapMarker } from '../game/renderer/buildingSigns'
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { animalIndex, buildingIndex, coast, cropIndex, goodIndex, levels, orchardIndex, petIndex, recipeIndex, timberIndex, type CoastFacility } from '../data/catalogue'
import { playCue, setFarmAudio, startFarmAudio } from '../game/audio'
import { actionVisuals } from '../game/rewardVisuals'
import { RewardFlights } from './RewardFlights'
import { loadPreferences, savePreferences } from '../storage/preferences'
import { playInThisTab, useSaves } from '../storage/saves'
import { CoastPanel } from './CoastPanel'
import { Environment } from './Environment'
import { installedWindow, type useGameFullscreen } from './useGameFullscreen'
import { viewportCoordinates } from '../game/renderer/viewport'
import { Settings, SaveFooter, UpdateNotice, AutosaveNotice, UpdatePopup, useUpdateOffer } from './Settings'
import { type Action } from '../game/core/actions'
import { cellKey, inMap, zoneOf, type Cell } from '../game/core/grid'
import { capacity, clock, objectAt, obstruction, quantity, readySince, stockUsed } from '../game/core/state'
import { type MapFrame, type MapSprite, type FarmMap } from '../game/renderer/map'
import { observeTime, useFarm } from '../store/farm'
import { FarmCanvas } from './FarmCanvas'
import { FarmHud, SeedBag, SeedTray } from './FarmHud'
import { GameIcon, Sheet, SpriteIcon, Status } from './GameUI'
import { Icon } from './icons'
import { errors, label, tr, type Locale } from './labels'
import { Build, Context, Inventory, Land, Market, Missions, Orders, Progression, levelUnlocks } from './Panels'

type Panel = 'menu'|'shop'|'inventory'|'build'|'orders'|'missions'|'context'|'settings'|'land'|'progression'|'coast'|'climate'|'tree'
type Placement = { definition:string; object?:string; at?:Cell }
const panelInfo = {
  climate:['Weather and seasons','อากาศและฤดูกาล'], tree:['Natural tree','ต้นไม้ธรรมชาติ'],
  coast:['Coast & trade','ท่าเรือและค้าขาย'],
  shop:['Market','ตลาด'], inventory:['Warehouse','โกดัง'], build:['Build','ก่อสร้าง'],
  orders:['Orders','ออเดอร์'], missions:['Missions','ภารกิจ'], progression:['Progression','ความก้าวหน้า'],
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
  { id:'scenic-flowers',x:23,y:28,sprite:'flower',sway:true },
  { id:'scenic-flower-east',x:29,y:26,sprite:'flower' },
  { id:'scenic-stones',x:28,y:21,sprite:'stone' },
  { id:'scenic-shrub',x:26,y:29,sprite:'shrub' },
  { id:'scenic-tulips',x:20,y:25,sprite:'tulip_bed' },{ id:'scenic-tree-east',x:29,y:22,sprite:'tree_birch' },
]
const meadow:MapSprite[] = [
  {id:'meadow-stone-west',x:19,y:26,sprite:'stone',scale:.68},
  {id:'meadow-shrubs-southwest',x:20,y:30,sprite:'shrub',scale:.64},
  {id:'meadow-stones-south',x:27,y:31,sprite:'stone',scale:.83},
  {id:'meadow-shrubs-east',x:30,y:27,sprite:'shrub',scale:.63},
  {id:'meadow-flowers-east',x:30,y:29,sprite:'flower',scale:.72},
  {id:'meadow-stones-north',x:22,y:19,sprite:'stone',scale:.75},
]
const roads:Cell[] = [
  ...Array.from({length:7},(_,i)=>({x:23+i,y:24})),
  {x:23,y:23},{x:23,y:22},{x:23,y:21},{x:24,y:21},
  {x:23,y:25},{x:23,y:26},{x:23,y:27},{x:24,y:27},
  {x:26,y:23},{x:26,y:22},{x:27,y:22},{x:28,y:22},
]
const directions=[[1,0],[0,1],[-1,0],[0,-1]] as const
const dirt=new Set(['path','path_clay'])
export function App({fullscreen}:{fullscreen:ReturnType<typeof useGameFullscreen>}) {
  const game = useFarm(state=>state.game)
  const error = useFarm(state=>state.error)
  const notice = useFarm(state=>state.notice)
  const command = useFarm(state=>state.command)
  const saveStatus = useSaves(state=>state.status)
  const returned = useSaves(state=>state.returned)
  const [delivery,setDelivery]=useState(0)
  const [preferences,setPreferences]=useState(loadPreferences)
  const lang:Locale=preferences.lang
  const graphicsTier=useGraphicsStatus(state=>state.tier)
  const enterGame=()=>void fullscreen.enter(preferences.autoFullscreen,preferences.autoLandscape)
  const autoLandscape=useRef(preferences.autoLandscape)
  autoLandscape.current=preferences.autoLandscape
  const [levelUp,setLevelUp]=useState<{from:number;level:number;coins:number}>()
  const [systemReduced,setSystemReduced]=useState(()=>matchMedia('(prefers-reduced-motion: reduce)').matches)
  const reduced=preferences.reduced||systemReduced
  const map=useRef<FarmMap | undefined>(undefined)
  const flightHost=useRef<HTMLDivElement>(null)
  const flights=useRef<RewardFlights|null>(null)
  const send=useCallback((action:Action)=>{
    const before=useFarm.getState().game
    const previous=before.level
    const ok=command(action)
    if(ok){
      const after=useFarm.getState().game
      const level=after.level
      if(level>previous){
        const coins=levels.slice(previous,level).reduce((total,row)=>total+row.reward,0)
        setLevelUp(current=>({from:current?.from??previous,level,coins:coins+(current?.coins??0)}))
      }
      if(action.type==='plant') setPreferences(current=>current.seed===action.crop?current:{...current,seed:action.crop})
      if(action.type==='order' && !reduced) setDelivery(id=>id+1)
      if(!reduced){
        const visual=actionVisuals(action,before,after)
        if(visual.effect) map.current?.effect(visual.effect.cell,visual.effect.kind,visual.effect.animal)
        flights.current?.add(visual.flights,cell=>map.current?.screenPoint(cell))
      }
      setActionFeedback(action.type==='order'?tr(lang,'Delivery sent','ส่งออเดอร์แล้ว'):
        action.type==='castLine'?tr(lang,'Line cast','เหวี่ยงเบ็ดแล้ว'):
        action.type==='landFish'?tr(lang,'Fish caught','จับปลาได้แล้ว'):
        action.type==='sendBoat'?tr(lang,'Boat departed','เรือออกแล้ว'):
        action.type==='listGoods'?tr(lang,'Listed for sale','ลงขายแล้ว'):
        action.type==='claimShipment'||action.type==='claimListing'||action.type==='claimPetGift'?tr(lang,'Reward claimed','รับรางวัลแล้ว'):
        action.type==='harvest'||action.type==='collectFruit'?tr(lang,'Harvested','เก็บเกี่ยวแล้ว'):
        action.type==='clearTree'||action.type==='harvestTimber'?tr(lang,'Wood gathered','เก็บไม้แล้ว'):
        action.type==='claimQuest'?tr(lang,'Reward claimed','รับรางวัลแล้ว'):
        action.type==='plant'?tr(lang,'Planted','ปลูกแล้ว'):
        action.type==='feed'||action.type==='feedPet'?tr(lang,'Fed','ให้อาหารแล้ว'):
        action.type==='collectAnimal'||action.type==='collectJob'?tr(lang,'Collected','เก็บผลผลิตแล้ว'):
        action.type==='enqueue'?tr(lang,'Added to production queue','เพิ่มในคิวผลิตแล้ว'):
        action.type==='place'||action.type==='move'?tr(lang,'Placed','วางแล้ว'):
        action.type==='expand'?tr(lang,'Land unlocked','ปลดล็อกที่ดินแล้ว'):
        action.type==='sell'?tr(lang,'Sold','ขายแล้ว'):
        action.type==='claimDaily'||action.type==='claimAchievement'?tr(lang,'Reward claimed','รับรางวัลแล้ว'):
        action.type==='upgradeBuilding'||action.type==='upgradeMaterials'?tr(lang,'Upgraded','อัปเกรดแล้ว'):
        action.type==='buyWood'||action.type==='buySapling'||action.type==='buySeed'||action.type==='buyAnimal'||action.type==='buyPet'||action.type==='buyFeed'?tr(lang,'Purchased','ซื้อแล้ว'):undefined)
      const species=action.type==='feed'||action.type==='feedPet'?before.herd.find(animal=>animal.id===action.animal)?.species:undefined
      playCue(level>previous?'level':action.type==='harvestTimber'?'clearTree':action.type,species)
      setPreferences(current=>tutorialActions[current.tutorialStep]===action.type?{...current,tutorialStep:current.tutorialStep+1}:current)
    }else playCue('invalid')
    return ok
  },[command,lang,reduced])
  const [now,setNow]=useState(Date.now)
  const [climate,setClimate]=useState(()=>climateAt(observeTime()))
  const lastClimate=useRef(climate)
  const climateClock=useRef(climate)
  const [climateNotice,setClimateNotice]=useState(false)
  useEffect(()=>{
    const previous=lastClimate.current
    lastClimate.current=climate
    if(previous.weather===climate.weather&&previous.season===climate.season) return
    setClimateNotice(true)
    const timer=window.setTimeout(()=>setClimateNotice(false),3300)
    return ()=>{clearTimeout(timer);setClimateNotice(false)}
  },[climate])
  const [sceneNow,setSceneNow]=useState(now)
  const [panel,setPanel]=useState<Panel|undefined>(()=>useSaves.getState().status==='corrupt'?'settings':undefined)
  const [selection,select]=useState<string>()
  const [contextSide,setContextSide]=useState<'left'|'right'>('right')
  const [landZone,setLandZone]=useState<number>()
  const [coastTab,setCoastTab]=useState<CoastFacility>('fish')
  const [mode,setMode]=useState<'browse'|'plant'>('browse')
  const [seedTrayOpen,setSeedTrayOpen]=useState(false)
  const seed=preferences.seed && cropIndex[preferences.seed].level<=game.level ? preferences.seed : undefined
  const uiSize=preferences.uiSize
  useEffect(()=>map.current?.refreshOverlays(),[mode,seed,seedTrayOpen,uiSize])
  const uiStyle={
    '--ui-scale':uiSize.overall/100,
    '--control-scale':uiSize.controls/100,
    '--text-scale':uiSize.text/100,
    '--bubble-scale':uiSize.bubbles/100,
  } as CSSProperties
  const [actionFeedback,setActionFeedback]=useState<string>()
  const [placement,setPlacement]=useState<Placement>()
  const [vertical,setVertical]=useState(matchMedia('(orientation: portrait)').matches)
  const rotated=vertical&&preferences.autoLandscape
  const portrait=vertical&&!rotated
  const [gestureActive,setGestureActive]=useState(false)
  const {offer,later}=useUpdateOffer(!gestureActive&&!portrait&&!panel&&!placement)
  const saveId=useSaves(state=>state.index?.active??'')
  const updatePriority=useOffline(state=>['saving','downloading','applying','restoring','failed','offline','complete'].includes(state.status))
  const objectives=useObjectiveNotices(game,preferences,saveId,!gestureActive&&!portrait&&!panel&&!placement&&!offer&&!updatePriority&&saveStatus==='ready',now)
  const questOpen=objectives.entry?.target.tab==='general'||objectives.entry?.target.tab==='orders'
  const [objectiveTarget,setObjectiveTarget]=useState<ObjectiveTarget>()
  const viewport=useRef<HTMLDivElement>(null)
  const [feedback,showFeedback]=useState(false)
  const menuButton=useRef<HTMLButtonElement>(null)
  const placementCancel=useRef<HTMLButtonElement>(null)
  const sceneTime=clock(game,sceneNow)
  const nextSceneUpdate=useMemo(()=>{
    let next=Infinity
    function schedule(at?:number){
      if(at!==undefined&&at>sceneTime&&at<next) next=at
    }
    for(const object of game.objects){
      schedule(object.ready)
      if(object.timberPlanted!==undefined&&object.ready!==undefined) schedule((object.timberPlanted+object.ready)/2)
      for(const job of object.jobs){schedule(job.start);schedule(job.end)}
      if(object.plant){
        schedule(object.plant.planted+(object.plant.ready-object.plant.planted)*.33)
        schedule(object.plant.ready)
      }
    }
    for(const animal of game.herd){
      schedule(animal.ready)
      if(animal.petFed!==undefined || animal.petPlayed!==undefined)
        schedule(Math.max(animal.petFed??0,animal.petPlayed??0)+coast.tuning.petRest)
    }
    return next
  },[game.objects,game.herd,sceneTime])
  const tickTargets=useRef({nextSceneUpdate,watchPanel:false})
  const orderCountdown=panel==='orders' && game.orders.some(slot=>!slot.order)
  useEffect(()=>{
    tickTargets.current={nextSceneUpdate,watchPanel:orderCountdown||panel==='context'||panel==='coast'||panel==='missions'}
    if(tickTargets.current.watchPanel) setNow(observeTime())
  },[nextSceneUpdate,panel,orderCountdown])
  const selected=game.objects.find(row=>row.id===selection)
  const view=useMemo(()=> {
    const sprites:MapSprite[]=meadow.filter(prop=>!objectAt(game,prop))
    for(const tree of naturalTrees)
      if(treePresent(game,tree.id)&&!objectAt(game,tree)) sprites.push({...tree,size:1,sway:true,naturalTree:game.zones.includes(zoneOf(tree))})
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
      const timber=timberIndex[row.id]
      const timberReady=timber&&(object.ready??Infinity)<=sceneTime
      const timberScale=timber?(timberReady?1:sceneTime>=((object.ready??0)+(object.timberPlanted??0))/2 ? .74 : .45):undefined
      const upgradeStage=stage(row.kind==='plot'||row.kind==='orchard'?sharedLevel(game,row.kind):objectLevel(object))
      const named=!['plot','decoration','orchard','timber'].includes(row.kind)
      const herd=shelters.get(object.id)??[]
      const producing=row.kind==='machine' && object.jobs.some(job=>job.start<=sceneTime&&sceneTime<job.end)
      const machineReady=row.kind==='machine' && (object.jobs[0]?.end??Infinity)<=sceneTime
      const readyAnimals=row.kind==='shelter'?herd.filter(animal=>(animal.ready??Infinity)<=sceneTime):[]
      const status=row.kind==='machine' ? machineReady ? tr(lang,'Ready','พร้อมเก็บ') :
        object.jobs.length ? tr(lang,'Working','กำลังผลิต') : tr(lang,'Idle','ว่าง') :
        row.kind==='shelter' && herd.length ? readyAnimals.length ? tr(lang,'Ready','พร้อมเก็บ') :
        herd.some(animal=>animal.ready===undefined) ? tr(lang,'Hungry','หิว') : tr(lang,'Working','กำลังผลิต') : undefined
      const pen=row.kind==='shelter'||row.kind==='pet_shelter'
      const orchardRipe=row.kind==='orchard' && (object.ready??Infinity)<=sceneTime
      const path=dirt.has(row.sprite)
      const sprite=path?roadSprite(object,row.sprite==='path_clay'):orchardRipe?row.sprite+'-ripe':row.sprite
      const output=new Map<string,number>()
      const addOutput=(id:string,count:number)=>output.set(id,(output.get(id)??0)+count)
      if(machineReady) for(const job of object.jobs){
        if(job.end>sceneTime) break
        addOutput(job.recipe,recipeIndex[job.recipe].amount)
      }
      for(const animal of readyAnimals) addOutput(animalIndex[animal.species].product,animalYield(animal))
      if(timberReady) addOutput('wood',timber.yield)
      if(orchardRipe) addOutput(orchardIndex[object.definition].id,2)
      const markers:MapMarker[]=[]
      if(output.size){
        const contents=[...output]
        const details=contents.map(([id,count])=>label(lang,goodIndex[id].name)+' ×'+count).join(' · ')
        markers.push({
          target:{type:'collect',id:object.id},
          label:row.kind==='shelter'?tr(lang,'Collect from ','เก็บผลผลิตจาก ')+label(lang,row.name):
            tr(lang,'Collect ','เก็บ ')+(contents.length===1?label(lang,goodIndex[contents[0][0]].name):label(lang,row.name)),
          description:details,
          items:contents.map(([id,count])=>({sprite:goodIndex[id].sprite,count})),
        })
      }
      const plant=object.plant
      if(plant && plant.ready<=sceneTime){
        const good=goodIndex[plant.crop]
        const name=label(lang,good.name)
        const count=cropYield(plant,object.id)
        markers.push({
          target:{type:'collect',id:object.id},
          crop:true,
          label:tr(lang,'Harvest ','เก็บเกี่ยว ')+name,
          description:name+' ×'+count,
          items:[{sprite:good.sprite,count}],
        })
      }
      if(row.kind==='shelter') for(const [index,animal] of herd.entries()){
        const feed=animalIndex[animal.species].feed
        if(animal.ready!==undefined || !quantity(game,feed)) continue
        markers.push({
          target:{type:'feed',id:animal.id},
          label:tr(lang,'Feed one in ','ให้อาหารสัตว์หนึ่งตัวใน ')+label(lang,row.name)+(index?' · '+(index+1):''),
          text:index?undefined:tr(lang,'Feed','ให้อาหาร'),
          slot:index,
          items:[{sprite:goodIndex[feed].sprite}],
        })
      }
      sprites.push({id:object.id,x:object.x,y:object.y,size:row.size,sprite,scale:timberScale,upgradeStage,seedable:row.kind==='plot'&&!plant,machine:row.kind==='machine',producing,ground:path,sway:!!timber||row.kind==='orchard'||row.sprite==='flower',
        pickable:row.kind!=='decoration',label:named?label(lang,row.name):undefined,status,markers:markers.length?markers:undefined,signAction:named?tr(lang,'Inspect ','ดูอาคาร ')+label(lang,row.name):undefined,pen,ready:(object.jobs[0]?.end??Infinity)<=sceneTime || (object.ready??Infinity)<=sceneTime})
      if(pen) sprites.push({id:object.id+'-front',x:object.x,y:object.y,size:row.size,sprite:row.sprite+'-front',front:true})
      if(plant){
        const stage=sceneTime>=plant.ready?2:sceneTime>=plant.planted+(plant.ready-plant.planted)*.33?1:0
        sprites.push({id:object.id+'-crop',x:object.x,y:object.y,sprite:plant.crop+'-'+stage,growing:true,ready:stage===2,readyOffset:{x:0,y:-15}})
      }
      herd.forEach((animal,index)=>sprites.push({
        id:animal.id,x:object.x+row.size-1,y:object.y+row.size-1,
        sprite:animal.species+'-0',animalSlot:index,species:animal.species,penSize:row.size,
        animalMood:row.kind==='pet_shelter'?(Math.max(animal.petFed??-Infinity,animal.petPlayed??-Infinity)+coast.tuning.petRest>sceneTime?'settled':'pet'):
          animal.ready===undefined?'hungry':animal.ready<=sceneTime?'ready':'producing',
        ready:animal.ready!==undefined && animal.ready<=sceneTime,
      }))
    }
    return sprites
  },[game,lang,sceneTime])
  const placementError=placement?.at ? obstruction(game,placement.at,buildingIndex[placement.definition].size,placement.object) : undefined
  useEffect(()=>{
    const media=matchMedia('(orientation: portrait)')
    const orient=()=>{
      setVertical(media.matches)
      map.current?.cancelGesture()
      if(media.matches){map.current?.clearEffects();flights.current?.clear();setDelivery(0)}
    }
    media.addEventListener('change',orient)
    let away:number|undefined
    let interval:number|undefined
    const tick=()=>{
      if(document.hidden) return
      const observed=observeTime()
      const current=climateClock.current
      if(observed<current.start||observed>=current.end){
        climateClock.current=climateAt(observed)
        setClimate(climateClock.current)
      }
      if(tickTargets.current.watchPanel) setNow(observed)
      if(observed>=tickTargets.current.nextSceneUpdate) setSceneNow(observed)
      useFarm.getState().refresh()
    }
    const visibility=()=>{
      if(document.hidden){
        clearInterval(interval)
        interval=undefined
        away=observeTime()
        flights.current?.clear()
        setDelivery(0)
        return
      }
      interval??=window.setInterval(tick,1000)
      if(away!==undefined){
        const count=readySince(useFarm.getState().game,away,observeTime())
        if(count) useSaves.setState({returned:count})
        away=undefined
      }
      tick()
    }
    if(!document.hidden) interval=window.setInterval(tick,1000)
    document.addEventListener('visibilitychange',visibility)
    return ()=>{
      media.removeEventListener('change',orient)
      clearInterval(interval)
      document.removeEventListener('visibilitychange',visibility)
    }
  },[])
  useEffect(()=>startFarmAudio(()=>!autoLandscape.current),[])
  useEffect(()=>{map.current?.cancelGesture();map.current?.refreshOverlays();flights.current?.clear()},[rotated,portrait])
  useEffect(()=>{if(!preferences.autoLandscape) fullscreen.releaseLandscape()},[preferences.autoLandscape])
  useEffect(()=>{setFarmAudio(preferences)},[preferences])
  useEffect(()=>{
    const query=matchMedia('(prefers-reduced-motion: reduce)')
    const sync=()=>setSystemReduced(query.matches)
    query.addEventListener('change',sync)
    const animator=new RewardFlights(flightHost.current!)
    flights.current=animator
    return ()=>{query.removeEventListener('change',sync);animator.clear();flights.current=null}
  },[])
  useEffect(()=>{
    if(reduced){flights.current?.clear();setDelivery(0)}
  },[reduced])
  useEffect(()=>{document.documentElement.lang=lang;savePreferences(preferences)},[lang,preferences])
  useEffect(()=>{
    if(!notice) return
    showFeedback(true)
    const timer=window.setTimeout(()=>{showFeedback(false);setLevelUp(undefined)},levelUp?4500:2200)
    return ()=>clearTimeout(timer)
  },[notice,levelUp])

  function beginBuild(definition:string,object?:string) {
    setPanel(undefined)
    setMode('browse')
    map.current?.cancelGesture()
    const original=game.objects.find(row=>row.id===object)
    setPlacement({ definition, object, at:original && {x:original.x,y:original.y} })
    const input=document.activeElement
    if(input instanceof HTMLElement && input.matches(':focus-visible')) requestAnimationFrame(()=>placementCancel.current?.focus({preventScroll:true}))
  }
  function tap(cell:Cell){
    if(!inMap(cell)){
      if(panel) closePanel()
      return
    }
    if(placement){setPlacement({...placement,at:cell});return}
    const zone=zoneOf(cell)
    if(!game.zones.includes(zone)){setMode('browse');setLandZone(zone);setPanel('land');return}
    const plot=objectAt(useFarm.getState().game,cell)
    if(plot?.definition==='plot'&&!plot.plant){
      closePanel()
      setMode('plant')
      setSeedTrayOpen(true)
      return
    }
    if(panel){inspect(cell);return}
    if(harvestAction(cell)){harvest(cell);return}
    if(mode==='plant'&&!plot?.plant) return
    inspect(cell)
  }
  function inspect(cell:Cell){
    const latest=useFarm.getState().game
    const object=objectAt(latest,cell)
    const tree=object?undefined:treeAt(latest,cell)
    const target=object??tree
    if(!target){closePanel();return}
    const point=map.current?.screenPoint(target)
    const view=viewport.current
    setContextSide(point && view && viewportCoordinates(view).local(point.x,point.y).x>view.clientWidth*.61?'left':'right')
    select(target.id)
    setPanel(tree?'tree':'context')
  }
  function harvestAction(cell:Cell):Action|undefined {
    const latest=useFarm.getState().game
    const object=objectAt(latest,cell)
    if(!object) return
    const observed=clock(latest,observeTime())
    if(object.plant && object.plant.ready<=observed) return {type:'harvest',plot:object.id}
    if(timberIndex[object.definition] && (object.ready??Infinity)<=observed) return {type:'harvestTimber',object:object.id}
    if(buildingIndex[object.definition].kind==='orchard' && (object.ready??Infinity)<=observed) return {type:'collectFruit',object:object.id}
  }
  function harvest(cell:Cell){
    const action=harvestAction(cell)
    if(!action) return
    setPanel(undefined)
    select(undefined)
    send(action)
  }
  function plantAction(cell:Cell,crop?:string):Action|undefined {
    if(mode!=='plant' || !crop || panel) return
    const latest=useFarm.getState().game
    const object=objectAt(latest,cell)
    if(object?.definition==='plot' && !object.plant) return {type:'plant',plot:object.id,crop}
  }
  function plant(cell:Cell,crop?:string){
    const action=plantAction(cell,crop)
    if(action?.type!=='plant') return
    if(quantity(useFarm.getState().game,action.crop)>0) send(action)
    else playCue('invalid')
  }
  function activateTarget(target:FarmTarget){
    if(portrait || placement) return
    const latest=useFarm.getState().game
    const time=clock(latest,observeTime())
    if(target.type!=='collect'){
      if(panel && (panel!=='context' || !latest.herd.some(animal=>animal.id===target.id && animal.shelter===selection))) return
      const animal=latest.herd.find(item=>item.id===target.id)
      if(!animal) return
      if(target.type==='collectAnimal'){
        if((animal.ready??Infinity)<=time) send({type:'collectAnimal',animal:target.id})
      }else if(target.type==='feed'){
        if(animal.ready===undefined && quantity(latest,animalIndex[animal.species].feed)) send({type:'feed',animal:target.id})
      }else{
        const pet=petIndex[animal.species]
        if(pet && quantity(latest,pet.food) && (animal.petFed??-Infinity)+21600000<=time) send({type:'feedPet',animal:target.id})
      }
      return
    }
    if(panel) return
    const object=latest.objects.find(item=>item.id===target.id)
    if(!object) return
    const kind=buildingIndex[object.definition].kind
    if(object.plant){
      if(object.plant.ready<=time) send({type:'harvest',plot:object.id})
    }else if(kind==='timber'){
      if((object.ready??Infinity)<=time) send({type:'harvestTimber',object:object.id})
    }else if(kind==='orchard'){
      if((object.ready??Infinity)<=time) send({type:'collectFruit',object:object.id})
    }else if(kind==='machine'){
      let collected=false
      let free=capacity(latest)-stockUsed(latest)
      for(const job of object.jobs){
        if(job.end>time) break
        const amount=recipeIndex[job.recipe].amount
        if(collected && free<amount) break
        if(!send({type:'collectJob',machine:object.id})) break
        collected=true
        free-=amount
      }
    }else if(kind==='shelter'){
      const ready=latest.herd.filter(animal=>animal.shelter===object.id && (animal.ready??Infinity)<=time)
      let free=capacity(latest)-stockUsed(latest)
      let collected=false
      for(const animal of ready){
        const amount=animalYield(animal)
        if(free<amount && collected) continue
        if(send({type:'collectAnimal',animal:animal.id})){
          free-=amount
          collected=true
        }
      }
    }
  }

  function confirmPlacement(){
    if(!placement?.at || placementError) return
    const action:Action=placement.object?{type:'move',object:placement.object,at:placement.at}:{type:'place',definition:placement.definition,at:placement.at}
    if(send(action)) setPlacement(undefined)
  }
  function openObjective(target:ObjectiveTarget){
    selectPanel(target.tab==='orders'?'orders':'missions')
    setObjectiveTarget(target)
  }
  const selectPanel=useCallback((next:Panel)=>{
    setObjectiveTarget(undefined)
    map.current?.cancelGesture()
    setPlacement(undefined)
    setMode('browse')
    select(undefined)
    setPanel(current=>current===next?undefined:next)
  },[])
  const openWarehouse=useCallback(()=>selectPanel('inventory'),[selectPanel])
  const openMarket=useCallback(()=>selectPanel('shop'),[selectPanel])
  const openClimate=useCallback(()=>selectPanel('climate'),[selectPanel])
  const openSettings=useCallback(()=>selectPanel('settings'),[selectPanel])
  const openProgression=useCallback(()=>selectPanel('progression'),[selectPanel])
  const switchLanguage=useCallback(()=>setPreferences(current=>({...current,lang:current.lang==='en'?'th':'en'})),[])
  const rememberSeed=useCallback((id:string)=>setPreferences(current=>current.seed===id?current:{...current,seed:id}),[])
  const pickSeed=useCallback((id:string)=>{
    map.current?.cancelGesture()
    rememberSeed(id)
  },[rememberSeed])
  const toggleSeedTray=useCallback(()=>{
    map.current?.cancelGesture()
    setSeedTrayOpen(current=>!current)
  },[])
  const closePanel=()=>{
    setPanel(undefined)
    select(undefined)
  }
  const cancelPlacement=()=>{
    map.current?.cancelGesture()
    setPlacement(undefined)
    if(placementCancel.current?.matches(':focus-visible')) menuButton.current?.focus({preventScroll:true})
  }
  const row=selected && buildingIndex[selected.definition]
  const placementCost=placement && !placement.object && !timberIndex[placement.definition] ? buildingIndex[placement.definition].cost : 0
  const selectedTree=panel==='tree'&&selection?treeById(selection):undefined
  const season=preferences.weather?climate.season:undefined
  const preview=useMemo(()=>placement?.at ? {...placement.at,id:'pending',size:buildingIndex[placement.definition].size,
    sprite:buildingIndex[placement.definition].sprite,valid:!placementError} : undefined,[placement,placementError])
  const selectedX=selected?.x,selectedY=selected?.y
  const showSigns=!placement&&!portrait&&(!panel||panel==='context'||panel==='settings') &&
    (panel==='settings'?'preview':mode==='plant'?'actions':true)
  const pauseMotion=panel==='settings'
  const frame=useMemo<MapFrame>(()=>({zones:game.zones,objects:view,pauseMotion,signs:showSigns,preview,season,
    selected:row && selection && selectedX!==undefined && selectedY!==undefined
      ? {id:selection,x:selectedX,y:selectedY,size:row.size,sprite:row.sprite}:undefined,
  }),[game.zones,view,pauseMotion,showSigns,preview,season,row,selection,selectedX,selectedY])
  const props={game,lang,now,send}
  const title=panel==='context' && row ? label(lang,row.name) : panel==='settings'?tr(lang,'Settings','การตั้งค่า'):panel==='land'?tr(lang,'Expand land','ขยายที่ดิน'):panel && panel!=='context' && panel!=='menu' ? label(lang,panelInfo[panel]) : ''
  const panelIcon=panel==='inventory'?'inventory':panel==='settings'?'settings':panel==='land'?'build':
    panel==='progression'?'missions':panel==='coast'?'orders':panel==='context'?undefined:panel
  const placeBuilding=placement&&buildingIndex[placement.definition]
  const unlocked=useMemo(()=>levelUp?levels.slice(levelUp.from,levelUp.level).flatMap(row=>levelUnlocks(row.level)):[],[levelUp])
  const zoneSelected = placement?.at && zoneOf(placement.at)
  const fullscreenLabel=fullscreen.active?tr(lang,'Exit fullscreen','ออกจากเต็มจอ'):tr(lang,'Fullscreen','เต็มจอ')
  const appleMobile=/iPhone|iPad|iPod/.test(navigator.userAgent) ||
    (navigator.platform==='MacIntel' && navigator.maxTouchPoints>1)
  const standalone=fullscreen.problem && installedWindow()
  const fullscreenHint=fullscreen.problem && (standalone
    ? tr(lang,'The game already fills the installed app window.','เกมแสดงเต็มหน้าต่างของแอปที่ติดตั้งแล้ว')
    : appleMobile
    ? tr(lang,'Use Safari’s Share menu → Add to Home Screen to play without browser bars.','ใช้เมนูแชร์ใน Safari → เพิ่มไปยังหน้าจอโฮม เพื่อเล่นโดยไม่มีแถบเบราว์เซอร์')
    : fullscreen.problem==='blocked'
      ? tr(lang,'Fullscreen is blocked. Open the game in its own browser tab and try again.','เบราว์เซอร์บล็อกโหมดเต็มจอ ให้เปิดเกมในแท็บแยกแล้วลองอีกครั้ง')
      : tr(lang,'This browser does not support fullscreen for the game.','เบราว์เซอร์นี้ไม่รองรับการเล่นเกมแบบเต็มจอ'))
  return <main className="game"
    onContextMenu={event=>{
      if(event.target instanceof Element && !event.target.closest('input, textarea, select, [contenteditable]')) event.preventDefault()
    }}
    onDragStart={event=>{if(event.target instanceof HTMLImageElement) event.preventDefault()}}
    onClickCapture={event=>{
      // This build restores directly into the farm, so use its first deliberate mobile tap.
      if(event.nativeEvent.isTrusted && !panel && !offer && !objectives.entry && matchMedia('(pointer: coarse)').matches &&
        event.target instanceof Element && !event.target.closest('.manual-fullscreen,.rotate,[aria-haspopup="dialog"]')) enterGame()
    }}
    style={uiStyle} data-fullscreen={fullscreen.active} data-reduced={reduced} data-quality={preferences.quality}>
    <div className="game-viewport" ref={viewport} data-rotated={rotated} hidden={portrait}>
    <div className="landscape" inert={portrait||!!offer||questOpen} data-sheet={Boolean(title&&panel)} data-mode={placement?'place':mode}
      onKeyDown={event=>{
        if(event.key!=='Escape') return
        if(placement) cancelPlacement()
        else if(panel) closePanel()
        else if(mode==='plant'){map.current?.cancelGesture();setMode('browse')}
      }}>
      <FarmCanvas quality={preferences.quality} reduced={reduced} frame={frame}
        options={{
          productionReady:()=>playCue('ready'),
          gestureChanged:setGestureActive,
          mode:()=>portrait||offer||questOpen?'blocked':placement?'place':panel?'context':mode,
          select:tap,inspect,activate:activateTarget,
          tileIntent:cell=>harvestAction(cell)?'harvest':undefined,
          useTile:(intent,cell,draggedSeed)=>{if(intent==='plant') plant(cell,draggedSeed);else harvest(cell)},
          rememberSeed,seedQuantity:crop=>quantity(useFarm.getState().game,crop),
          position:cell=>setPlacement(current=>current && (current.at?.x!==cell.x || current.at?.y!==cell.y)?{...current,at:cell}:current),hold:cell=>{const object=objectAt(game,cell);if(object&&!timberIndex[object.definition]) beginBuild(object.definition,object.id)},
        }} controls={value=>{map.current=value}}/>
      <Environment dayNight={preferences.dayNight} enabled={preferences.weather&&!portrait} tier={graphicsTier} reduced={reduced} event={climate}/>
      <FarmHud lang={lang} climate={climate} weather={openClimate} warehouse={openWarehouse} market={openMarket} settings={openSettings} progression={openProgression} switchLanguage={switchLanguage}/>
      {!panel&&!offer&&<UpdateNotice lang={lang}/>}
      <AutosaveNotice lang={lang}/>
      {climateNotice&&!panel&&<div className="climate-toast" role="status">{climateName(lang,climate)}</div>}
      {(returned>0 || !['ready','loading','validating'].includes(saveStatus)) && <aside className="save-banner" role="status">
        {saveStatus==='read-only'?tr(lang,'This farm is open in another tab.','ฟาร์มนี้เปิดอยู่ในแท็บอื่น'):
         saveStatus==='corrupt'?tr(lang,'Save could not be opened. Export recovery data in Settings.','เปิดเซฟไม่ได้ ส่งออกข้อมูลกู้คืนได้ในการตั้งค่า'):
         saveStatus==='backup'?tr(lang,'Recovered the last good backup.','กู้คืนข้อมูลสำรองล่าสุดแล้ว'):
         saveStatus==='error'?tr(lang,'Could not save to this device.','บันทึกลงอุปกรณ์ไม่ได้'):
         tr(lang,'Ready since your last visit: ','พร้อมเก็บตั้งแต่ครั้งก่อน: ')+returned}
        {saveStatus==='read-only' && <button type="button" onClick={()=>void playInThisTab()}>{tr(lang,'Play in this tab','เล่นในแท็บนี้')}</button>}
        {returned>0 && <button aria-label={tr(lang,'Dismiss summary','ปิดสรุป')} onClick={()=>useSaves.setState({returned:0})}><Icon name="close"/></button>}
      </aside>}
      {preferences.tutorialStep<5 && !placement && mode!=='plant' && !panel && <aside className="tutorial">
        <Icon name="plant"/><span>{label(lang,tutorial[preferences.tutorialStep])}</span>
        <button aria-label={tr(lang,'Skip tutorial','ข้ามบทสอน')} onClick={()=>setPreferences({...preferences,tutorialStep:5})}><Icon name="close"/></button>
      </aside>}
      <span className="sr-only" data-selection>{row?label(lang,row.name):tr(lang,'Village map','แผนที่หมู่บ้าน')}</span>
      <nav className="map-controls" aria-label={tr(lang,'Map controls','ควบคุมแผนที่')}>
        <button onClick={()=>map.current?.zoomBy(1.2)} aria-label={tr(lang,'Zoom in','ซูมเข้า')}><Icon name="plus"/></button>
        <button onClick={()=>map.current?.zoomBy(1/1.2)} aria-label={tr(lang,'Zoom out','ซูมออก')}><Icon name="minus"/></button>
        <button onClick={()=>map.current?.recenter()} aria-label={tr(lang,'Center','จัดกึ่งกลาง')}><Icon name="center"/></button>
        <button className="manual-fullscreen" onClick={()=>void fullscreen.toggle(preferences.autoLandscape)} aria-label={fullscreenLabel} title={fullscreenLabel} aria-pressed={fullscreen.active}>
          <Icon name={fullscreen.active?'exit-fullscreen':'fullscreen'}/>
        </button>
        {fullscreenHint&&<span className="fullscreen-hint" role="status">{fullscreenHint}</span>}
      </nav>
      <div className="farm-toolbar">
        <nav className="farm-dock" aria-label={tr(lang,'Farm controls','เครื่องมือฟาร์ม')}>
          <button aria-pressed={mode==='plant'} onClick={()=>{
            map.current?.cancelGesture()
            setPanel(undefined)
            setPlacement(undefined)
            select(undefined)
            setSeedTrayOpen(mode!=='plant')
            setMode(mode==='plant'?'browse':'plant')
          }}>
            <GameIcon name="plant"/><span>{tr(lang,'Plant','ปลูก')}</span>
          </button>
          <button aria-pressed={panel==='orders'} onClick={()=>selectPanel('orders')}
            aria-description={objectives.orderCount?tr(lang,'Ready orders: ','ออเดอร์พร้อมส่ง: ')+objectives.orderCount:undefined}>
            <GameIcon name="orders"/><span>{label(lang,panelInfo.orders)}</span>
            {objectives.orderCount>0&&<b className="objective-count" aria-hidden="true">{objectives.orderCount}</b>}
          </button>
          <button ref={menuButton} aria-description={objectives.missionCount?tr(lang,'Pending rewards: ','รางวัลที่รอรับ: ')+objectives.missionCount:undefined} aria-expanded={panel==='menu'} aria-controls="farm-more" onClick={()=>selectPanel('menu')}>
            <GameIcon name="menu"/><span>{tr(lang,'Menu','เมนู')}</span>
            {objectives.missionCount>0&&<b className="objective-count" aria-hidden="true">{objectives.missionCount}</b>}
          </button>
        </nav>
        {mode==='plant'&&!panel&&seed&&<SeedBag lang={lang} seed={seed} expanded={seedTrayOpen} toggle={toggleSeedTray}/>}
        {mode==='plant'&&!panel&&seedTrayOpen&&<SeedTray lang={lang} seed={seed} level={game.level} stock={game.stock} choose={pickSeed}/>}
      </div>
      {panel==='menu' && <nav id="farm-more" className="farm-more" aria-label={tr(lang,'More farm actions','เมนูเพิ่มเติม')} onKeyDown={event=>{
        if(event.key==='Escape'){setPanel(undefined);menuButton.current?.focus()}
      }}>
        {(['build','missions','coast'] as const).map(id=>
          <button key={id} onClick={()=>selectPanel(id)}><GameIcon name={id}/><span>{label(lang,panelInfo[id])}</span>
            {id==='missions'&&objectives.missionCount>0&&<b className="objective-count" aria-hidden="true">{objectives.missionCount}</b>}
          </button>)}
      </nav>}
      {panel && title && <Sheet key={panel==='context'?selected?.id:panel} title={title} lang={lang}
        icon={panelIcon} sprite={panel==='context'?row?.sprite:panel==='tree'?'ui-axe':undefined}
        compact={panel==='tree'||panel==='climate'||panel==='context'&&(row?.kind==='plot'||row?.kind==='timber')} side={panel==='tree'||panel==='context'&&row?.kind!=='warehouse'?contextSide:undefined} settings={panel==='settings'} close={closePanel}
        fallbackFocus={()=>menuButton.current} footer={panel==='settings'?<SaveFooter lang={lang}/>:undefined}>
        {panel==='climate' && <ClimateDetails event={climate} lang={lang}/>}
        {selectedTree&&<>
          <p className="empty">{tr(lang,'Clearing frees this tile for building.','โค่นแล้วใช้ช่องนี้ก่อสร้างได้')}</p>
          <button className="wide tree-action" onClick={()=>{if(send({type:'clearTree',tree:selectedTree.id})) closePanel()}}>
            <SpriteIcon sprite="ui-axe"/>{tr(lang,'Chop tree','โค่นต้นไม้')} · {woodYield(selectedTree)} {tr(lang,'wood','ไม้')}
          </button>
        </>}
        {panel==='settings' && <Settings value={preferences} change={setPreferences} close={closePanel} enterGame={enterGame}/>}
        {panel==='shop' && <Market {...props} plant={beginBuild}/>}
        {panel==='coast' && <CoastPanel {...props} tab={coastTab} setTab={setCoastTab}/>}
        {panel==='inventory' && <Inventory {...props}/>}
        {panel==='build' && <Build {...props} choose={beginBuild} land={()=>{setLandZone(undefined);setPanel('land')}}/>}
        {panel==='land' && <Land {...props} highlight={landZone}/>}
        {panel==='orders' && <Orders {...props} target={objectiveTarget?.id} openSource={source=>{
          if(source==='market'){selectPanel('shop');return}
          if(source==='coast'){setCoastTab('fish');selectPanel('coast');return}
          const owned=game.objects.find(object=>object.definition===source)
          if(owned){setContextSide('right');select(owned.id);setPanel('context');map.current?.focus(owned)}
          else selectPanel('build')
        }}/>}
        {panel==='missions' && <Missions {...props} target={objectiveTarget}/>}
        {panel==='progression' && <Progression game={game} lang={lang}/>}
        {panel==='context' && selected && <Context {...props} object={selected} move={()=>beginBuild(selected.definition,selected.id)}/>}
      </Sheet>}
      {placement&&placeBuilding&&<aside className="placement" aria-label={tr(lang,'Placement controls','ควบคุมการวาง')}>
        <SpriteIcon sprite={placeBuilding.sprite}/>
        <div className="placement-copy">
          <strong>{placement.object?tr(lang,'Move ','ย้าย'):tr(lang,'Place ','วาง')}{label(lang,placeBuilding.name)}</strong>
          <span>{placeBuilding.size}×{placeBuilding.size}{!!placementCost&&' · '+placementCost.toLocaleString(lang)+' '+tr(lang,'coins','เหรียญ')}</span>
          <span role="status"><Status tone={placementError?'warning':placement.at?'ready':'neutral'}>
            {placementError?label(lang,errors[placementError]):placement.at?tr(lang,'Valid · Drag to adjust','วางได้ · ลากเพื่อปรับ'):tr(lang,'Tap a tile to preview','แตะช่องเพื่อดูตัวอย่าง')}
          </Status></span>
        </div>
        <button disabled={!placement.at||Boolean(placementError)} onClick={confirmPlacement}>{tr(lang,'Confirm','ยืนยัน')}</button>
        <button ref={placementCancel} className="secondary" onClick={cancelPlacement}>{tr(lang,'Cancel','ยกเลิก')}</button>
        {zoneSelected!==undefined&&<span className="sr-only">{cellKey(placement.at!)}</span>}
      </aside>}
      <div className="reward-flights" ref={flightHost} aria-hidden="true"/>
      {delivery>0 && <div className="truck-departure" data-flight-target="delivery" key={delivery} aria-hidden="true" onAnimationEnd={()=>setDelivery(0)}>
        <span className="truck-box"/><span className="truck-cab"/><span className="truck-wheel"/><span className="truck-wheel rear"/>
      </div>}
      <div className="notice" role="status" data-visible={feedback} data-tone={error?'warning':levelUp?'level':'ready'}>
        {feedback&&<><Icon name={error?'warning':levelUp?'missions':'check'}/>
          <span>{error?label(lang,errors[error]??errors.unknown):levelUp?
            tr(lang,'Level up','เลื่อนระดับ')+' '+levelUp.level+' · +'+levelUp.coins.toLocaleString(lang)+' '+tr(lang,'coins','เหรียญ'):
            actionFeedback??tr(lang,'Done','สำเร็จ')}
            {!error&&unlocked.length>0&&<small>{tr(lang,'Unlocked ','ปลดล็อก ')}{label(lang,unlocked[0].name)}
              {unlocked.length>1&&' +'+(unlocked.length-1)}</small>}
          </span>
        </>}
      </div>
    </div>
    {objectives.entry&&<ObjectiveNotice key={objectives.entry.key} entry={objectives.entry} lang={lang}
      dismiss={objectives.dismiss} open={openObjective} queued={objectives.queued} fallbackFocus={()=>menuButton.current}/>}
    {offer&&!portrait&&<UpdatePopup lang={lang} offer={offer} later={later} fallbackFocus={()=>menuButton.current}/>}
    </div>
    <section className="rotate" hidden={!portrait}><Icon name="rotate"/><h1>{tr(lang,'Turn your device','หมุนอุปกรณ์')}</h1><p>{tr(lang,'Farm Village is played in landscape.','Farm Village เล่นในแนวนอน')}</p>
      {fullscreen.active&&<button onClick={()=>void fullscreen.toggle(preferences.autoLandscape)}>{fullscreenLabel}</button>}
    </section>
  </main>
}
