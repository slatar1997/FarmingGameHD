import * as THREE from 'three'
import manifest from '../../../public/assets/assets-manifest.json'
import { cellKey, mapSize, project, unproject, zoneOf, type Cell } from '../core/grid'

type SpriteAsset = { path: string; width: number; height: number; anchor: number[] }
const assets: Record<string, SpriteAsset> = manifest
export type MapSprite = Cell & { id: string; sprite: string; size?: number; offset?: Cell; ready?: boolean; animated?: boolean }
export type MapFrame = { zones: number[]; objects: MapSprite[]; selected?: MapSprite; preview?: MapSprite & { valid: boolean } }
type TouchMode = 'browse' | 'sweep' | 'place' | 'blocked'
export type MapOptions = {
  select: (cell: Cell) => void
  sweep: (cell: Cell) => void
  hold: (cell: Cell) => void
  mode: () => TouchMode
  status: (error?: string) => void
}

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value))
}

export class FarmMap {
  private renderer = new THREE.WebGLRenderer({ alpha: false, antialias: false, powerPreference: 'low-power' })
  private scene = new THREE.Scene()
  private camera = new THREE.OrthographicCamera(-1, 1, 1, -1, .1, 100)
  private loader = new THREE.TextureLoader()
  private materials = new Map<string, THREE.MeshBasicMaterial>()
  private textures = new Map<string, THREE.Texture>()
  private unit = new THREE.PlaneGeometry(1, 1)
  private terrain = new THREE.Group()
  private objects = new THREE.Group()
  private markers = new THREE.Group()
  private plane = new Map<string, THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>>()
  private observer: ResizeObserver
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
  private animated: MapSprite[] = []
  private reduceMotion = false
  private holdTimer = 0
  private disposed = false
  private contextLost = false
  private last = -Infinity
  private pointers = new Map<number, Cell>()
  private origin?: Cell
  private gesture: 'tap' | 'pan' | 'pinch' | 'sweep' | 'held' = 'tap'
  private visited = new Set<string>()
  private readonly canvas = this.renderer.domElement

  constructor(private host: HTMLElement, private options: MapOptions) {
    this.canvas.setAttribute('aria-label', 'Interactive farm map')
    this.host.appendChild(this.canvas)
    this.scene.background = new THREE.Color('#a7af87')
    this.scene.add(this.terrain, this.objects, this.markers)
    this.camera.position.z = 10
    this.camera.updateProjectionMatrix()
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
    this.renderer.setPixelRatio(Math.min(devicePixelRatio || 1, this.resolution))
    this.renderer.setSize(this.width, this.height, false)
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

  private getMaterial(name: string) {
    let material = this.materials.get(name)
    if (material) return material
    const sprite = assets[name]
    if (!sprite) throw Error('Unmapped sprite: ' + name)
    const texture = this.loader.load(sprite.path, () => this.invalidate(), undefined, () => this.options.status('A farm sprite could not be loaded.'))
    texture.colorSpace = THREE.SRGBColorSpace
    texture.minFilter = THREE.LinearFilter
    texture.generateMipmaps = false
    material = new THREE.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false, depthTest: false })
    this.textures.set(name, texture)
    this.materials.set(name, material)
    return material
  }

  private buildTerrain(zones: number[]) {
    for (const object of [...this.terrain.children]) {
      this.terrain.remove(object)
      ;(object as THREE.Mesh).geometry.dispose()
    }
    const groups = new Map<string, { positions: number[]; uvs: number[] }>()
    const unlocked = new Set(zones)
    for (let y = 0; y < mapSize; y++) for (let x = 0; x < mapSize; x++) {
      const name = unlocked.has(zoneOf({ x, y })) ? 'grass-' + ((x * 3 + y * 7 + x * y) % 4) : 'grass-4'
      const { x: sx, y: sy } = project({ x, y })
      let batch = groups.get(name)
      if (!batch) {
        batch = { positions: [], uvs: [] }
        groups.set(name, batch)
      }
      const left = sx - 48, top = -sy + 24, right = sx + 48, bottom = -sy - 24
      batch.positions.push(left,top,0, left,bottom,0, right,top,0, right,top,0, left,bottom,0, right,bottom,0)
      batch.uvs.push(0,1, 0,0, 1,1, 1,1, 0,0, 1,0)
    }
    for (const [name, batch] of groups) {
      const geometry = new THREE.BufferGeometry()
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(batch.positions, 3))
      geometry.setAttribute('uv', new THREE.Float32BufferAttribute(batch.uvs, 2))
      const mesh = new THREE.Mesh(geometry, this.getMaterial(name))
      mesh.renderOrder = 0
      this.terrain.add(mesh)
    }
  }

  private put(id: string, sprite: MapSprite, layer: THREE.Group, order: number, tint?: string) {
    const asset = assets[sprite.sprite]
    if (!asset) return
    const material = this.getMaterial(sprite.sprite)
    let mesh = this.plane.get(id)
    if (!mesh) {
      mesh = new THREE.Mesh(this.unit, tint ? material.clone() : material)
      this.plane.set(id, mesh)
      layer.add(mesh)
    } else if (!tint) mesh.material = material
    if (tint) {
      mesh.material.color.set(tint)
      mesh.material.opacity = .66
    }
    const size = sprite.size ?? 1
    const scale = size >= 3 && asset.width >= 192 ? 1.25 : 1
    const at = project({ x: sprite.x + size - 1, y: sprite.y + size - 1 })
    mesh.position.set(at.x + (asset.width / 2 - asset.anchor[0])*scale + (sprite.offset?.x ?? 0), -at.y - (asset.height / 2 - asset.anchor[1])*scale - (sprite.offset?.y ?? 0), 0)
    mesh.scale.set(asset.width*scale, asset.height*scale, 1)
    mesh.renderOrder = order
  }

  update(snapshot: MapFrame) {
    const key = JSON.stringify(snapshot)
    if (key === this.previousFrame) return
    this.previousFrame = key
    this.animated=snapshot.objects.filter(sprite=>sprite.animated)
    const zones = snapshot.zones.join(',')
    if (zones !== this.zones) {
      this.zones = zones
      this.buildTerrain(snapshot.zones)
    }
    const next = new Set<string>()
    const ordered = [...snapshot.objects].sort((a, b) =>
      (a.x+a.y+2*(a.size??1)) - (b.x+b.y+2*(b.size??1)) || a.id.localeCompare(b.id))
    ordered.forEach((sprite, index) => {
      const floor = sprite.sprite === 'soil'
      this.put(sprite.id, sprite, this.objects, floor ? 1 : index + 10)
      next.add(sprite.id)
      if (sprite.ready) {
        const id = 'ready:' + sprite.id
        this.put(id, { ...sprite, sprite: 'ready', offset: { x: 15, y: -37 } }, this.markers, 100000, '#ffe18c')
        next.add(id)
      }
    })
    if (snapshot.selected) {
      this.put('selection', { ...snapshot.selected, sprite: 'grass-5' }, this.markers, 2, '#ffdf86')
      next.add('selection')
    }
    if (snapshot.preview) {
      const preview = snapshot.preview
      const previous = this.plane.get('preview')
      if (previous && previous.userData.sprite !== preview.sprite) this.remove('preview', previous)
      this.put('preview', preview, this.markers, 100001, preview.valid ? '#75e990' : '#ff7373')
      const mesh = this.plane.get('preview')
      if (mesh) mesh.userData.sprite = preview.sprite
      next.add('preview')
    }
    for (const [id, mesh] of this.plane) if (!next.has(id)) this.remove(id, mesh)
    this.invalidate()
  }

  private remove(id: string, mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>) {
    mesh.removeFromParent()
    if (id === 'preview' || id === 'selection' || id.startsWith('ready:')) mesh.material.dispose()
    this.plane.delete(id)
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
    let active=false
    for(const sprite of this.animated){
      const mesh=this.plane.get(sprite.id)
      if(!mesh) continue
      const visible=Math.abs(mesh.position.x-this.center.x)*this.zoom<this.width/2+64
        && Math.abs(-mesh.position.y-this.center.y)*this.zoom<this.height/2+64
      if(!visible) continue
      const stage=this.reduceMotion?0:Math.floor(time/170)%3
      mesh.material=this.getMaterial(sprite.sprite.replace(/-0$/,'-'+stage))
      active ||= !this.reduceMotion
    }
    this.renderer.render(this.scene, this.camera)
    if(active) this.animationTimer=window.setTimeout(this.invalidate,170)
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
    if (this.options.mode() === 'browse') this.holdTimer = window.setTimeout(() => {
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
      this.gesture = this.options.mode() === 'sweep' ? 'sweep' : 'pan'
      if (this.gesture === 'sweep') this.visit(this.origin)
    }
    if (this.gesture === 'pan') this.pan(point.x-previous.x, point.y-previous.y)
    if (this.gesture === 'sweep') {
      const steps = Math.max(1, Math.ceil(Math.hypot(point.x-previous.x, point.y-previous.y)/(12*this.zoom)))
      for (let i=1; i<=steps; i++) this.visit({ x: previous.x+(point.x-previous.x)*i/steps, y: previous.y+(point.y-previous.y)*i/steps })
    }
  }

  private visit(point: Cell) {
    const cell = unproject(this.world(point))
    const key = cellKey(cell)
    if (this.visited.has(key)) return
    this.visited.add(key)
    this.options.sweep(cell)
  }

  private pan(dx: number, dy: number) {
    this.center = { x: this.center.x-dx/this.zoom, y: this.center.y-dy/this.zoom }
    this.clampCamera()
    this.invalidate()
  }

  private finish = (event: PointerEvent) => {
    if (!this.pointers.has(event.pointerId)) return
    this.pointers.delete(event.pointerId)
    this.clearHold()
    if (event.type === 'pointerup' && this.gesture === 'tap' && this.options.mode() !== 'blocked') {
      const point = this.relative(event)
      if (this.options.mode() === 'sweep') this.visit(point)
      else this.options.select(unproject(this.world(point)))
    }
    if (!this.pointers.size) this.cancelGesture()
  }

  private clearHold() { clearTimeout(this.holdTimer) }

  cancelGesture() {
    this.clearHold()
    this.pointers.clear()
    this.origin = undefined
    this.gesture = 'tap'
  }

  dispose() {
    this.disposed = true
    cancelAnimationFrame(this.frame)
    clearTimeout(this.animationTimer)
    this.cancelGesture()
    this.observer.disconnect()
    document.removeEventListener('visibilitychange', this.visibility)
    for (const [id, mesh] of this.plane) this.remove(id, mesh)
    for (const mesh of this.terrain.children) (mesh as THREE.Mesh).geometry.dispose()
    for (const material of this.materials.values()) material.dispose()
    for (const texture of this.textures.values()) texture.dispose()
    this.unit.dispose()
    this.renderer.dispose()
    this.canvas.remove()
  }
}
