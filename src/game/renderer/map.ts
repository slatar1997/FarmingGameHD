import { publicAsset } from '../../publicAsset'
import * as THREE from 'three'
import atlas from '../../../public/assets/scene-atlas.json'
import { animalPose, chickenPose, type AnimalMood } from './animalMotion'
import { BuildingSigns, type QuickAction } from './buildingSigns'
import { effectDuration, effectStyle, feedingDuration, machineMotion, type FarmEffect, type WorldEffect } from './sceneEffects'
import { QuadBatch } from './quadBatch'
import { CanvasMap, type DrawLayer, type Tint } from './canvasMap'
import { cellKey, inMap, mapSize, tileWidth, tileHeight, footprint, project, unproject, zoneOf, type Cell } from '../core/grid'

type AtlasFrame = { x:number; y:number; w:number; h:number; anchor:number[] }
const assets:Record<string,AtlasFrame>=atlas.frames
const nearby=[[1,0],[0,1],[-1,0],[0,-1]] as const
const lockedGrass=[4,6,7,8]
const golden:Tint=[1,.84,.42,.74]
const available:Tint=[.64,1,.68,.68]
const invalid:Tint=[1,.35,.33,.68]
export type MapSprite = Cell & { id: string; sprite: string; size?: number; offset?: Cell; ready?: boolean; readyOffset?: Cell; animalSlot?: number; label?: string; signAction?: string; pen?: boolean; status?: string; machine?: boolean; ground?: boolean; front?: boolean; scale?: number; species?:string; animalMood?:AnimalMood; penSize?:number; growing?:boolean; sway?:boolean; producing?:boolean; readyProduct?:string; quick?:QuickAction }
export type MapFrame = { zones: number[]; objects: MapSprite[]; selected?: MapSprite; preview?: MapSprite & { valid: boolean }; signs?: boolean; pauseMotion?: boolean }
type TouchMode = 'browse' | 'plant' | 'place' | 'context' | 'blocked'
type Sweep = 'plant' | 'harvest'
export type MapOptions = {
  select: (cell: Cell) => void
  inspect: (cell: Cell) => void
  quick: (action:QuickAction['action'])=>void
  position: (cell: Cell) => void
  canHarvest: (cell: Cell) => boolean
  harvest: (cell: Cell) => void
  canPlant: (cell: Cell) => boolean
  plant: (cell: Cell) => void
  hold: (cell: Cell) => void
  mode: () => TouchMode
  status: (error?: string) => void
  productionReady: () => void
}

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value))
}

export class FarmMap {
  private renderer?:THREE.WebGLRenderer
  private fallback?:CanvasMap
  private scene = new THREE.Scene()
  private camera = new THREE.OrthographicCamera(-1, 1, 1, -1, .1, 100)
  private texture?:THREE.Texture
  private material?:THREE.MeshBasicMaterial
  private terrain:DrawLayer
  private floor:DrawLayer
  private objects:DrawLayer
  private markers:DrawLayer
  private landscape:MapFrame={zones:[],objects:[]}
  private signs: BuildingSigns
  private observer: ResizeObserver
  private measured = false
  private width = 1
  private height = 1
  private center = project({ x: 24.5, y: 24.5 })
  private zoom = 1
  private resolution = 1.5
  private low = false
  private zones = ''
  private terrainView = ''
  private readonly terrainOffsets = new Uint16Array(mapSize*mapSize+1)
  private readonly visibleTerrain:number[]=[]
  private sourceFrame?:MapFrame
  private frame = 0
  private animationTimer = 0
  private pauseStarted?: number
  private pausedDuration = 0
  private reduceMotion = false
  private holdTimer = 0
  private disposed = false
  private contextLost = false
  private last = -Infinity
  private pointers = new Map<number, Cell>()
  private origin?: Cell
  private gesture: 'tap' | 'pan' | 'pinch' | Sweep | 'held' | 'position' = 'tap'
  private visited = new Set<string>()
  private pendingSweep?: Sweep
  private grab?: Cell
  private pulses=new Map<string,WorldEffect>()
  private feeds=new Map<string,number>()
  private growth=new Map<string,{sprite:string;start:number}>()
  private readonly canvas:HTMLCanvasElement

  constructor(private host: HTMLElement, private options: MapOptions) {
    const failed=()=>this.options.status('The farm sprite sheet could not be loaded.')
    try{
      const canvas=document.createElement('canvas')
      const context=canvas.getContext('webgl2',{alpha:false,antialias:false,powerPreference:'low-power'})
      if(context) this.renderer=new THREE.WebGLRenderer({canvas,context,alpha:false,antialias:false})
    }catch{
      // A context can be advertised but fail during renderer initialization.
    }
    if(this.renderer){
      this.canvas=this.renderer.domElement
      this.canvas.dataset.renderer='webgl'
      this.scene.background=new THREE.Color('#aeb987')
      this.texture=new THREE.TextureLoader().load(publicAsset(atlas.path),this.invalidate,undefined,failed)
      this.texture.colorSpace=THREE.SRGBColorSpace
      this.texture.minFilter=THREE.LinearFilter
      this.texture.generateMipmaps=false
      this.material=new THREE.MeshBasicMaterial({map:this.texture,transparent:true,depthWrite:false,depthTest:false,vertexColors:true})
      const terrain=new QuadBatch(this.material,0,3600,false,true)
      const floor=new QuadBatch(this.material,1,2800)
      const objects=new QuadBatch(this.material,2,13000)
      const markers=new QuadBatch(this.material,3,13002)
      ;[this.terrain,this.floor,this.objects,this.markers]=[terrain,floor,objects,markers]
      this.scene.add(terrain.mesh,floor.mesh,objects.mesh,markers.mesh)
      this.camera.position.z=10
      this.camera.updateProjectionMatrix()
    }else{
      this.fallback=new CanvasMap(this.invalidate,failed)
      this.canvas=this.fallback.canvas
      this.canvas.dataset.renderer='canvas2d'
      ;[this.terrain,this.floor,this.objects,this.markers]=this.fallback.layers
    }
    this.canvas.setAttribute('aria-label','Interactive farm map')
    this.host.appendChild(this.canvas)
    this.signs=new BuildingSigns(host,options.inspect,options.quick,options.mode)
    this.observer = new ResizeObserver(this.resize)
    this.observer.observe(host)
    this.canvas.addEventListener('pointerdown', this.down)
    this.canvas.addEventListener('pointermove', this.move)
    this.canvas.addEventListener('pointerup', this.finish)
    this.canvas.addEventListener('pointercancel', this.finish)
    this.canvas.addEventListener('lostpointercapture', this.finish)
    this.canvas.addEventListener('wheel', this.wheel, { passive: false })
    this.canvas.addEventListener('webglcontextlost', this.lost)
    this.canvas.addEventListener('webglcontextrestored', this.restored)
    document.addEventListener('visibilitychange', this.visibility)
    this.resize()
    this.recenter()
  }

  private resize = () => {
    this.width = this.host.clientWidth || 1
    this.height = this.host.clientHeight || 1
    const ratio=Math.min(devicePixelRatio||1,this.resolution)
    this.renderer?.setPixelRatio(ratio)
    this.renderer?.setSize(this.width,this.height,false)
    this.fallback?.resize(this.width,this.height,Math.min(ratio,1.5))
    if (!this.measured && this.width > 1 && this.height > 1) {
      this.measured = true
      this.recenter()
    }
    this.invalidate()
  }

  private visibility = () => {
    if (document.hidden) {
      cancelAnimationFrame(this.frame)
      this.frame = 0
      clearTimeout(this.animationTimer)
      this.cancelGesture()
      this.clearEffects()
    }
    this.setAnimationPause(Boolean(this.landscape.pauseMotion)||document.hidden)
    if(!document.hidden) this.invalidate()
  }

  private lost = (event: Event) => {
    event.preventDefault()
    this.contextLost = true
    this.options.status('The graphics context was interrupted. The farm will return when graphics recover.')
  }

  private restored = () => {
    this.contextLost = false
    this.options.status()
    this.invalidate()
  }

  setQuality(quality: 'auto' | 'low' | 'high') {
    const next = quality === 'low' ? 1 : quality === 'high' ? 2 : 1.5
    if (this.resolution === next) return
    this.resolution = next
    this.low = quality === 'low'
    this.resize()
  }

  setReducedMotion(value:boolean) {
    this.reduceMotion=value
    if(value) this.clearEffects()
    this.invalidate()
  }

  recenter() {
    this.center = project({ x: 24.5, y: 24.5 })
    this.zoom = clamp(Math.min(this.width / 890, this.height / 610), .45, 1.2)
    this.invalidate()
  }

  focus(cell: Cell) {
    this.center = project(cell)
    this.clampCamera()
    this.invalidate()
  }

  effect(cell:Cell,kind:FarmEffect,animal?:string) {
    if(document.hidden||this.reduceMotion) return
    const start=performance.now()
    if(this.pulses.size>=(this.low?8:16)) this.pulses.delete(this.pulses.keys().next().value!)
    this.pulses.set(cellKey(cell),{cell,start,until:start+effectDuration,kind})
    if(animal) this.feeds.set(animal,start)
    this.invalidate()
  }

  clearEffects(){
    this.pulses.clear()
    this.feeds.clear()
    this.growth.clear()
    this.invalidate()
  }

  screenPoint(cell:Cell):Cell|undefined {
    const at=project(cell)
    const x=this.width/2+(at.x-this.center.x)*this.zoom
    const y=this.height/2+(at.y-this.center.y)*this.zoom
    if(x<0||x>this.width||y<0||y>this.height) return
    const frame=this.canvas.getBoundingClientRect()
    return {x:frame.left+x,y:frame.top+y}
  }

  zoomBy(factor: number) { this.zoomAt(factor, { x: this.width / 2, y: this.height / 2 }) }

  private clampCamera() {
    this.center = { x: clamp(this.center.x, -2300, 2300), y: clamp(this.center.y, 0, 2352) }
  }

  private zoomAt(factor: number, point: Cell) {
    const before = this.world(point)
    this.zoom = clamp(this.zoom * factor, .35, 2.2)
    const after = this.world(point)
    this.center = { x: this.center.x + before.x - after.x, y: this.center.y + before.y - after.y }
    this.clampCamera()
    this.invalidate()
  }

  private world(point: Cell): Cell {
    return { x: this.center.x + (point.x - this.width / 2) / this.zoom, y: this.center.y + (point.y - this.height / 2) / this.zoom }
  }

  private relative(event: MouseEvent): Cell {
    const rect = this.canvas.getBoundingClientRect()
    return { x: event.clientX - rect.left, y: event.clientY - rect.top }
  }

  private atlasQuad(batch:DrawLayer,asset:AtlasFrame,left:number,top:number,scale:number,tint?:Tint,bleed=0,scaleY=scale) {
    batch.quad(left-bleed,top+bleed,left+asset.w*scale+bleed,top-asset.h*scaleY-bleed,
      (asset.x+.5)/atlas.size,1-(asset.y+.5)/atlas.size,
      (asset.x+asset.w-.5)/atlas.size,1-(asset.y+asset.h-.5)/atlas.size,tint)
  }

  private buildTerrain(zones:number[]) {
    this.terrain.clear()
    this.terrainView=''
    let quads=0
    const unlocked=new Set(zones)
    for(let y=0;y<mapSize;y++) for(let x=0;x<mapSize;x++){
      this.terrainOffsets[y*mapSize+x]=quads++
      const variation=((x*374761393)^(y*668265263)^((x*y)*1274126177))>>>0
      const index=(variation^(variation>>>13))&3
      const open=unlocked.has(zoneOf({x,y}))
      const at=project({x,y})
      this.atlasQuad(this.terrain,assets['grass-'+(open?index:lockedGrass[index])],at.x-48,-at.y+24,1,undefined,1.2)
      if(!open) nearby.forEach(([dx,dy],bit)=>{
        const neighbor={x:x+dx,y:y+dy}
        if(!inMap(neighbor)||!unlocked.has(zoneOf(neighbor))) return
        const edge=assets['meadow-edge-'+bit]
        quads++
        this.atlasQuad(this.terrain,edge,at.x-edge.anchor[0],-at.y+edge.anchor[1],1)
      })
    }
    this.terrainOffsets[mapSize*mapSize]=quads
    this.terrain.finish()
  }

  private cullTerrain() {
    const halfW=this.width/(2*this.zoom),halfH=this.height/(2*this.zoom)
    // Round out to half-tiles so small pans reuse the same visible index range.
    // Keep a border for the full grass and meadow fringe sprite footprint.
    const left=Math.floor((this.center.x-halfW)/tileWidth*2)-2
    const right=Math.ceil((this.center.x+halfW)/tileWidth*2)+2
    const top=Math.floor((this.center.y-halfH)/tileHeight*2)-2
    const bottom=Math.ceil((this.center.y+halfH)/tileHeight*2)+2
    const view=left+','+right+','+top+','+bottom
    if(view===this.terrainView) return
    this.terrainView=view
    this.visibleTerrain.length=0
    for(let y=Math.max(0,Math.ceil((top-right)/2));y<Math.min(mapSize,Math.floor((bottom-left)/2)+1);y++){
      const first=Math.max(0,left+y,top-y)
      const last=Math.min(mapSize-1,right+y,bottom-y)
      for(let tile=y*mapSize+first,end=y*mapSize+last;tile<=end;tile++){
        for(let quad=this.terrainOffsets[tile];quad<this.terrainOffsets[tile+1];quad++) this.visibleTerrain.push(quad)
      }
    }
    this.terrain.showQuads(this.visibleTerrain)
  }

  private within(left:number,top:number,width:number,height:number) {
    const halfW=this.width/(2*this.zoom),halfH=this.height/(2*this.zoom)
    return left<=this.center.x+halfW && left+width>=this.center.x-halfW &&
      top>=-this.center.y-halfH && top-height<=-this.center.y+halfH
  }

  private drawSprite(batch:DrawLayer,sprite:MapSprite,name=sprite.sprite,tint?:Tint,sx=1,sy=1) {
    const asset=assets[name]
    if(!asset) return false
    const size=sprite.size??1
    const scale=sprite.scale??(sprite.animalSlot!==undefined?(sprite.sprite==='chicken-0' ? .94 : .79):size>=3?1.25:1)
    const scaleX=scale*sx,scaleY=scale*sy
    const at=project({x:sprite.x+size-1,y:sprite.y+size-1})
    const left=at.x-asset.anchor[0]*scaleX+(sprite.offset?.x??0)
    const top=-at.y+asset.anchor[1]*scaleY-(sprite.offset?.y??0)
    if(!this.within(left,top,asset.w*scaleX,asset.h*scaleY)) return false
    this.atlasQuad(batch,asset,left,top,scaleX,tint,0,scaleY)
    return true
  }

  private setAnimationPause(paused:boolean){
    if(paused && this.pauseStarted===undefined) this.pauseStarted=performance.now()
    if(!paused && this.pauseStarted!==undefined){
      this.pausedDuration+=performance.now()-this.pauseStarted
      this.pauseStarted=undefined
    }
  }

  update(snapshot:MapFrame) {
    if(snapshot===this.sourceFrame) return
    const changed=snapshot.objects!==this.sourceFrame?.objects
    this.sourceFrame=snapshot
    const zones=snapshot.zones.join(',')
    if(zones!==this.zones){
      this.zones=zones
      this.buildTerrain(snapshot.zones)
    }
    const objects=changed?[...snapshot.objects].sort((a,b)=>
      (a.x+a.y+2*(a.size??1))-(b.x+b.y+2*(b.size??1))||Number(!!a.front)-Number(!!b.front)||a.id.localeCompare(b.id)):
      this.landscape.objects
    this.setAnimationPause(Boolean(snapshot.pauseMotion)||document.hidden)
    if(changed && !document.hidden && this.landscape.objects.length){
      const previous=new Map(this.landscape.objects.map(sprite=>[sprite.id,sprite]))
      const started=performance.now()
      let finished=false
      for(const sprite of objects){
        const old=previous.get(sprite.id)
        if(!old || old.sprite===sprite.sprite && old.status===sprite.status) continue
        const at=project(sprite)
        if(!this.within(at.x-90,-at.y+90,180,155)) continue
        if(sprite.growing && old.growing && old.sprite!==sprite.sprite && !this.reduceMotion){
          if(this.growth.size<24) this.growth.set(sprite.id,{sprite:old.sprite,start:started})
        }
        if(sprite.machine && old.status!=='Ready' && sprite.status==='Ready' && old.producing) finished=true
      }
      if(finished) this.options.productionReady()
    }
    this.landscape={...snapshot,objects}
    if(changed) this.signs.update(objects.map(sprite=>sprite.machine
      ? {...sprite,roof:(assets[sprite.sprite]?.anchor[1]??60)*((sprite.size??1)>=3?1.25:1)}
      : sprite))
    this.invalidate()
  }

  private drawMachine(sprite:MapSprite,time:number){
    const motion=machineMotion[sprite.sprite]
    if(!motion || this.reduceMotion || !sprite.producing) return false
    const phase=(time+sprite.x*83+sprite.y*157)%1350/1350
    const offset={x:motion.x+(motion.kind==='sails'?0:Math.sin(phase*Math.PI*2)*3),
      y:motion.y-(motion.kind==='sails'?0:phase*(motion.kind==='steam'?18:5))}
    const name=motion.kind==='sails'?'fx-sails-'+Math.floor(time/95)%8:
      motion.kind==='steam'?'fx-steam':'fx-glint'
    const tint:Tint|undefined=motion.kind==='sails'?undefined:[1,1,1,Math.sin(phase*Math.PI)*.77]
    return this.drawSprite(this.objects,{...sprite,offset,scale:motion.kind==='sails'?1:motion.kind==='steam'?.56+phase*.58:.62},name,tint)
  }

  private drawObjects(time:number, frameTime:number) {
    const {objects,selected,preview}=this.landscape
    this.floor.clear()
    this.objects.clear()
    this.markers.clear()
    let active=0
    for(const [id,start] of this.feeds) if(frameTime-start>=feedingDuration) this.feeds.delete(id)
    for(const [id,transition] of this.growth) if(frameTime-transition.start>=200) this.growth.delete(id)
    for(const sprite of objects){
      const slot=sprite.animalSlot
      const species=sprite.species
      const feeding=this.feeds.get(sprite.id)
      const eating=feeding===undefined?undefined:frameTime-feeding
      if(slot!==undefined){
        const at=project(sprite)
        if(!this.within(at.x-113,-at.y+96,226,170)) continue
      }
      const chicken=species==='chicken' && slot!==undefined?chickenPose(slot,time,this.reduceMotion):undefined
      const pose=species && !chicken && slot!==undefined?
        animalPose(species,slot,sprite.penSize??2,sprite.x*157+sprite.y*109,time,sprite.animalMood??'hungry',this.reduceMotion,eating):undefined
      const posed=chicken||pose?{...sprite,offset:(chicken??pose)!.offset}:sprite
      const breeze=sprite.sprite+'-breeze'
      const sways=!species && !this.reduceMotion && (sprite.sway||Boolean(assets[breeze]))
      const wave=sways?Math.sin(time/950+sprite.x*.8+sprite.y*.65):0
      let name=chicken?.frame??pose?.frame??(wave>.45&&assets[breeze]?breeze:sprite.sprite)
      let stretching=pose?.sy??(1+wave*.018)
      if(chicken && eating!==undefined && eating<620 && !this.reduceMotion){
        const facing=chicken.frame.includes('left')?'left':'right'
        name='chicken-peck-'+facing+'-'+Math.round(Math.sin(eating/620*Math.PI)*6)
      }
      if(sprite.machine && sprite.sprite==='mill' && sprite.producing && !this.reduceMotion) name='mill-running'
      const layer=sprite.sprite==='soil'||sprite.pen||sprite.ground?this.floor:this.objects
      const transition=this.growth.get(sprite.id)
      const planting=sprite.growing?this.pulses.get(cellKey(sprite)):undefined
      if(planting?.kind==='plant') stretching*=.73+Math.min(1,(frameTime-planting.start)/170)*.27
      if(transition) this.drawSprite(layer,posed,transition.sprite,[1,1,1,1-(frameTime-transition.start)/200])
      const visible=this.drawSprite(layer,posed,name,undefined,pose?.sx??1,stretching)
      if(!visible) continue
      if(sprite.ready) this.drawSprite(this.markers,{...posed,offset:{x:(posed.offset?.x??0)+(sprite.readyOffset?.x??15),y:(posed.offset?.y??0)+(sprite.readyOffset?.y??-37)}},'ready')
      if(sprite.machine && this.drawMachine(sprite,time)) active=Math.max(active,1)
      if(sways) active=Math.max(active,.5)
      if(species&&!this.reduceMotion) active=Math.max(active,chicken?2:1)
    }
    if(selected) this.drawSprite(this.floor,selected,'grass-5',golden)
    if(preview) {
      const tint=preview.valid?available:invalid
      for(const cell of footprint(preview,preview.size??1)) this.drawSprite(this.floor,{...cell,id:preview.id,sprite:'grass-5'},'grass-5',tint)
      this.drawSprite(this.markers,preview,preview.sprite,tint)
      if(assets[preview.sprite+'-front']) this.drawSprite(this.markers,preview,preview.sprite+'-front',tint)
    }
    for(const [key,pulse] of this.pulses){
      if(pulse.until<=frameTime){this.pulses.delete(key);continue}
      const progress=(frameTime-pulse.start)/effectDuration
      const color=pulse.kind==='harvest'||pulse.kind==='collect'?golden:available
      this.drawSprite(this.floor,{...pulse.cell,id:key,sprite:'grass-5'},'grass-5',[color[0],color[1],color[2],color[3]*(1-progress)])
      const style=effectStyle[pulse.kind]
      for(let i=0;i<(this.low?1:2);i++){
        const offset={x:(i===0?-1:1)*(3+progress*15),y:-Math.sin(progress*Math.PI*.84)*style.height-i*4}
        const tint:Tint=[style.tint[0],style.tint[1],style.tint[2],style.tint[3]*(1-progress)]
        this.drawSprite(this.markers,{...pulse.cell,id:key,sprite:style.image,offset,scale:.62+progress*.24},style.image,tint)
      }
    }
    this.floor.finish()
    this.objects.finish()
    this.markers.finish()
    return active
  }

  private invalidate = () => {
    if (this.disposed || document.hidden || this.contextLost || this.frame) return
    this.frame = requestAnimationFrame(this.render)
  }

  private render = (time: number) => {
    this.frame = 0
    if (this.disposed || document.hidden || this.contextLost) return
    const companionFrame=this.low||Boolean(this.fallback)
    if(time-this.last<(companionFrame?31:15)) return this.invalidate()
    this.last = time
    this.camera.left = -this.width / (2*this.zoom)
    this.camera.right = -this.camera.left
    this.camera.top = this.height / (2*this.zoom)
    this.camera.bottom = -this.camera.top
    this.camera.position.set(this.center.x, -this.center.y, 10)
    this.camera.updateProjectionMatrix()
    clearTimeout(this.animationTimer)
    const active=this.drawObjects((this.pauseStarted??time)-this.pausedDuration,time)
    this.cullTerrain()
    this.renderer?.render(this.scene,this.camera)
    this.fallback?.render(this.width,this.height,this.center,this.zoom)
    this.signs.layout(this.width,this.height,this.center,this.zoom,this.landscape.signs!==false,this.landscape.selected?.id)
    if(this.pulses.size||this.growth.size||this.feeds.size) this.invalidate()
    else if(active && this.pauseStarted===undefined) this.animationTimer=window.setTimeout(this.invalidate,active===.5?230:this.low?65:active===2?24:55)
  }

  private wheel = (event: WheelEvent) => {
    if (this.options.mode() === 'blocked') return
    event.preventDefault()
    this.zoomAt(Math.exp(-event.deltaY * .0015), this.relative(event))
  }

  private down = (event: PointerEvent) => {
    if (event.button !== 0 || this.options.mode() === 'blocked') return
    const point = this.relative(event)
    this.canvas.setPointerCapture(event.pointerId)
    this.pointers.set(event.pointerId, point)
    this.clearHold()
    if (this.pointers.size > 1) {
      this.gesture = 'pinch'
      return
    }
    this.origin = point
    this.gesture = 'tap'
    this.visited.clear()
    const mode = this.options.mode()
    const cell = unproject(this.world(point))
    const preview=this.landscape.preview
    this.grab=undefined
    if(mode==='place' && preview){
      const x=cell.x-preview.x,y=cell.y-preview.y,size=preview.size??1
      if(x>=0 && y>=0 && x<size && y<size) this.grab={x,y}
    }
    this.pendingSweep = mode === 'plant' && this.options.canPlant(cell) ? 'plant'
      : mode === 'browse' && this.options.canHarvest(cell) ? 'harvest' : undefined
    if (mode === 'browse' && !this.pendingSweep) this.holdTimer = window.setTimeout(() => {
      if (this.gesture !== 'tap' || this.options.mode() !== 'browse') return
      this.gesture = 'held'
      this.options.hold(unproject(this.world(point)))
    }, 480)
  }

  private move = (event: PointerEvent) => {
    const previous = this.pointers.get(event.pointerId)
    if (!previous || this.options.mode() === 'blocked') return
    const point = this.relative(event)
    this.pointers.set(event.pointerId, point)
    if (this.pointers.size === 2 && this.gesture === 'pinch') {
      const other = [...this.pointers.entries()].find(([id]) => id !== event.pointerId)![1]
      const mid = { x: (point.x+other.x)/2, y: (point.y+other.y)/2 }
      this.pan((point.x-previous.x)/2, (point.y-previous.y)/2)
      const from = Math.hypot(previous.x-other.x, previous.y-other.y)
      const to = Math.hypot(point.x-other.x, point.y-other.y)
      if (from > 1) this.zoomAt(to/from, mid)
      return
    }
    if (this.gesture === 'pinch' || this.gesture === 'held' || this.pointers.size !== 1) return
    if (this.gesture === 'tap' && this.origin && Math.hypot(point.x-this.origin.x, point.y-this.origin.y) >= 8) {
      this.clearHold()
      this.gesture = this.grab ? 'position' : this.pendingSweep ?? 'pan'
      if (this.gesture === 'plant' || this.gesture === 'harvest') {
        this.visit(this.origin)
        this.sweepBetween(this.origin, point)
        return
      }
    }
    if (this.gesture === 'position') this.position(point)
    if (this.gesture === 'pan') this.pan(point.x-previous.x, point.y-previous.y)
    if (this.gesture === 'plant' || this.gesture === 'harvest') this.sweepBetween(previous,point)
  }

  private position(point:Cell) {
    if (!this.grab) return
    const cell=unproject(this.world(point))
    const target={x:cell.x-this.grab.x,y:cell.y-this.grab.y}
    this.options.position(target)
  }

  private sweepBetween(from: Cell, to: Cell) {
    const steps = Math.max(1, Math.ceil(Math.hypot(to.x-from.x,to.y-from.y)/(12*this.zoom)))
    for (let i=1; i<=steps; i++) this.visit({x:from.x+(to.x-from.x)*i/steps,y:from.y+(to.y-from.y)*i/steps})
  }

  private visit(point: Cell) {
    const cell = unproject(this.world(point))
    const key = cellKey(cell)
    if (this.visited.has(key)) return
    this.visited.add(key)
    if (this.gesture === 'harvest') this.options.harvest(cell)
    else this.options.plant(cell)
  }

  private pan(dx: number, dy: number) {
    this.center = { x: this.center.x-dx/this.zoom, y: this.center.y-dy/this.zoom }
    this.clampCamera()
    this.invalidate()
  }

  private finish = (event: PointerEvent) => {
    const previous = this.pointers.get(event.pointerId)
    if (!previous) return
    this.pointers.delete(event.pointerId)
    this.clearHold()
    if (event.type === 'pointerup' && this.options.mode() !== 'blocked') {
      const point = this.relative(event)
      if (this.gesture === 'plant' || this.gesture === 'harvest') this.sweepBetween(previous,point)
      if (this.gesture === 'position') this.position(point)
      if (this.gesture === 'tap' && this.origin && Math.hypot(point.x-this.origin.x,point.y-this.origin.y)<8) {
        const start=unproject(this.world(this.origin))
        const end=unproject(this.world(point))
        if (start.x===end.x && start.y===end.y) this.options.select(start)
      }
    }
    if (!this.pointers.size) this.cancelGesture()
  }

  private clearHold() { clearTimeout(this.holdTimer) }

  cancelGesture() {
    this.clearHold()
    this.pointers.clear()
    this.origin = undefined
    this.grab = undefined
    this.pendingSweep = undefined
    this.gesture = 'tap'
  }

  dispose() {
    this.disposed = true
    cancelAnimationFrame(this.frame)
    clearTimeout(this.animationTimer)
    this.cancelGesture()
    this.observer.disconnect()
    document.removeEventListener('visibilitychange', this.visibility)
    this.canvas.removeEventListener('webglcontextlost',this.lost)
    this.canvas.removeEventListener('webglcontextrestored',this.restored)
    this.terrain.dispose()
    this.floor.dispose()
    this.objects.dispose()
    this.markers.dispose()
    this.material?.dispose()
    this.texture?.dispose()
    this.renderer?.dispose()
    // Three.js leaves its internal fallback textures owned by the context.
    this.renderer?.forceContextLoss()
    this.fallback?.dispose()
    this.canvas.remove()
    this.signs.dispose()
  }
}
