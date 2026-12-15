import { publicAsset } from '../../publicAsset'
import * as THREE from 'three'
import atlas from '../../../public/assets/scene-atlas.json'
import { animalPose, chickenPose } from './animalMotion'
import { BuildingSigns } from './buildingSigns'
import { QuadBatch } from './quadBatch'
import { CanvasMap, type DrawLayer, type Tint } from './canvasMap'
import { cellKey, inMap, mapSize, footprint, project, unproject, zoneOf, type Cell } from '../core/grid'

type AtlasFrame = { x:number; y:number; w:number; h:number; anchor:number[] }
const assets:Record<string,AtlasFrame>=atlas.frames
const nearby=[[1,0],[0,1],[-1,0],[0,-1]] as const
const lockedGrass=[4,6,7,8]
const golden:Tint=[1,.84,.42,.74]
const available:Tint=[.64,1,.68,.68]
const invalid:Tint=[1,.35,.33,.68]
export type MapSprite = Cell & { id: string; sprite: string; size?: number; offset?: Cell; ready?: boolean; readyOffset?: Cell; animalSlot?: number; label?: string; signAction?: string; pen?: boolean; status?: string; machine?: boolean; ground?: boolean; front?: boolean; scale?: number }
export type MapFrame = { zones: number[]; objects: MapSprite[]; selected?: MapSprite; preview?: MapSprite & { valid: boolean }; signs?: boolean; pauseMotion?: boolean }
type TouchMode = 'browse' | 'plant' | 'place' | 'blocked'
type Sweep = 'plant' | 'harvest'
export type MapOptions = {
  select: (cell: Cell) => void
  inspect: (cell: Cell) => void
  position: (cell: Cell) => void
  canHarvest: (cell: Cell) => boolean
  harvest: (cell: Cell) => void
  canPlant: (cell: Cell) => boolean
  plant: (cell: Cell) => void
  hold: (cell: Cell) => void
  mode: () => TouchMode
  status: (error?: string) => void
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
  private previousFrame = ''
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
  private pulses = new Map<string,{cell:Cell; until:number; type:Sweep}>()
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
      this.texture=new THREE.TextureLoader().load(publicAsset('/assets/scene-atlas.png'),this.invalidate,undefined,failed)
      this.texture.colorSpace=THREE.SRGBColorSpace
      this.texture.minFilter=THREE.LinearFilter
      this.texture.generateMipmaps=false
      this.material=new THREE.MeshBasicMaterial({map:this.texture,transparent:true,depthWrite:false,depthTest:false,vertexColors:true})
      const terrain=new QuadBatch(this.material,0,3600,false)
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
    this.signs=new BuildingSigns(host,options.inspect,()=>options.mode()==='browse')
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
    } else this.invalidate()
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

  pulse(cell: Cell, type: Sweep) {
    if (this.pulses.size >= 24) this.pulses.delete(this.pulses.keys().next().value!)
    this.pulses.set(cellKey(cell),{cell,type,until:performance.now()+240})
    this.invalidate()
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

  private atlasQuad(batch:DrawLayer,asset:AtlasFrame,left:number,top:number,scale:number,tint?:Tint,bleed=0) {
    batch.quad(left-bleed,top+bleed,left+asset.w*scale+bleed,top-asset.h*scale-bleed,
      (asset.x+.5)/atlas.size,1-(asset.y+.5)/atlas.size,
      (asset.x+asset.w-.5)/atlas.size,1-(asset.y+asset.h-.5)/atlas.size,tint)
  }

  private buildTerrain(zones:number[]) {
    this.terrain.clear()
    const unlocked=new Set(zones)
    for(let y=0;y<mapSize;y++) for(let x=0;x<mapSize;x++){
      const variation=((x*374761393)^(y*668265263)^((x*y)*1274126177))>>>0
      const index=(variation^(variation>>>13))&3
      const open=unlocked.has(zoneOf({x,y}))
      const at=project({x,y})
      this.atlasQuad(this.terrain,assets['grass-'+(open?index:lockedGrass[index])],at.x-48,-at.y+24,1,undefined,1.2)
      if(!open) nearby.forEach(([dx,dy],bit)=>{
        const neighbor={x:x+dx,y:y+dy}
        if(!inMap(neighbor)||!unlocked.has(zoneOf(neighbor))) return
        const edge=assets['meadow-edge-'+bit]
        this.atlasQuad(this.terrain,edge,at.x-edge.anchor[0],-at.y+edge.anchor[1],1)
      })
    }
    this.terrain.finish()
  }

  private drawSprite(batch:DrawLayer,sprite:MapSprite,name=sprite.sprite,tint?:Tint) {
    const asset=assets[name]
    if(!asset) return false
    const size=sprite.size??1
    const scale=sprite.scale??(sprite.animalSlot!==undefined?(sprite.sprite==='chicken-0' ? .94 : .79):size>=3?1.25:1)
    const at=project({x:sprite.x+size-1,y:sprite.y+size-1})
    const left=at.x-asset.anchor[0]*scale+(sprite.offset?.x??0)
    const top=-at.y+asset.anchor[1]*scale-(sprite.offset?.y??0)
    const halfW=this.width/(2*this.zoom),halfH=this.height/(2*this.zoom)
    if(left>this.center.x+halfW||left+asset.w*scale<this.center.x-halfW||
       top<-this.center.y-halfH||top-asset.h*scale>-this.center.y+halfH) return false
    this.atlasQuad(batch,asset,left,top,scale,tint)
    return true
  }

  update(snapshot:MapFrame) {
    const key=JSON.stringify(snapshot)
    if(key===this.previousFrame) return
    this.previousFrame=key
    const zones=snapshot.zones.join(',')
    if(zones!==this.zones){
      this.zones=zones
      this.buildTerrain(snapshot.zones)
    }
    const objects=[...snapshot.objects].sort((a,b)=>
      (a.x+a.y+2*(a.size??1))-(b.x+b.y+2*(b.size??1))||Number(!!a.front)-Number(!!b.front)||a.id.localeCompare(b.id))
    if (snapshot.pauseMotion && this.pauseStarted===undefined) this.pauseStarted=performance.now()
    if (!snapshot.pauseMotion && this.pauseStarted!==undefined) {
      this.pausedDuration+=performance.now()-this.pauseStarted
      this.pauseStarted=undefined
    }
    this.landscape={...snapshot,objects}
    this.signs.update(objects.map(sprite=>sprite.machine
      ? {...sprite,roof:(assets[sprite.sprite]?.anchor[1]??60)*((sprite.size??1)>=3?1.25:1)}
      : sprite))
    this.invalidate()
  }

  private drawObjects(time:number, frameTime:number) {
    const {objects,selected,preview}=this.landscape
    this.floor.clear()
    this.objects.clear()
    this.markers.clear()
    let active=0
    let breezeVisible=false
    for(const sprite of objects){
      const slot=sprite.animalSlot
      const animal=slot!==undefined
      const chicken=animal&&sprite.sprite==='chicken-0'?chickenPose(slot,time,this.reduceMotion):undefined
      const pose=animal&&!chicken?animalPose(slot,time,this.reduceMotion):undefined
      const posed=chicken||pose?{...sprite,offset:(chicken??pose)!.offset}:sprite
      const breeze=sprite.sprite+'-breeze'
      const sways=!animal && !this.reduceMotion && !!assets[breeze]
      const cropName=sways && Math.sin(time/720+sprite.x*.85+sprite.y*.66)>.4?breeze:sprite.sprite
      const name=chicken?.frame??(pose?sprite.sprite.slice(0,-1)+pose.frame+(pose.left?'-left':''):cropName)
      const visible=this.drawSprite(sprite.sprite==='soil'||sprite.pen||sprite.ground?this.floor:this.objects,posed,name)
      if(!visible) continue
      breezeVisible ||= sways
      if(sprite.ready) this.drawSprite(this.markers,{...posed,offset:{x:(posed.offset?.x??0)+(sprite.readyOffset?.x??15),y:(posed.offset?.y??0)+(sprite.readyOffset?.y??-37)}},'ready')
      if(animal&&!this.reduceMotion) active=Math.max(active,chicken?2:1)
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
      const color=pulse.type==='harvest'?golden:available
      const alpha=this.reduceMotion?color[3]:color[3]*(pulse.until-frameTime)/240
      this.drawSprite(this.floor,{...pulse.cell,id:key,sprite:'grass-5'},'grass-5',[color[0],color[1],color[2],alpha])
    }
    this.floor.finish()
    this.objects.finish()
    this.markers.finish()
    return active || (breezeVisible ? .5 : 0)
  }

  private invalidate = () => {
    if (this.disposed || document.hidden || this.contextLost || this.frame) return
    this.frame = requestAnimationFrame(this.render)
  }

  private render = (time: number) => {
    this.frame = 0
    if (this.disposed || document.hidden || this.contextLost) return
    if (time - this.last < (this.low ? 31 : 15)) return this.invalidate()
    this.last = time
    this.camera.left = -this.width / (2*this.zoom)
    this.camera.right = -this.camera.left
    this.camera.top = this.height / (2*this.zoom)
    this.camera.bottom = -this.camera.top
    this.camera.position.set(this.center.x, -this.center.y, 10)
    this.camera.updateProjectionMatrix()
    clearTimeout(this.animationTimer)
    const active=this.drawObjects((this.pauseStarted??time)-this.pausedDuration,time)
    this.renderer?.render(this.scene,this.camera)
    this.fallback?.render(this.width,this.height,this.center,this.zoom)
    this.signs.layout(this.width,this.height,this.center,this.zoom,this.landscape.signs!==false,this.landscape.selected?.id)
    if(this.pulses.size) this.animationTimer=window.setTimeout(this.invalidate,this.reduceMotion?240:32)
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
    this.terrain.dispose()
    this.floor.dispose()
    this.objects.dispose()
    this.markers.dispose()
    this.material?.dispose()
    this.texture?.dispose()
    this.renderer?.dispose()
    this.fallback?.dispose()
    this.canvas.remove()
    this.signs.dispose()
  }
}
