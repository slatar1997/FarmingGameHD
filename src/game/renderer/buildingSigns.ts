import { spritePath } from '../../data/spritePaths'
import { publicAsset } from '../../publicAsset'
import type { Action } from '../core/actions'
import { project, type Cell } from '../core/grid'

export type QuickAction = {
  action: Extract<Action, {type:'feed'|'collectAnimal'|'collectJob'}>
  sprite: string
  name: string
  label: string
}
type Building = Cell & { id: string; size?: number; label?: string; signAction?: string; pen?: boolean; status?: string; roof?: number; readyProduct?:string; quick?:QuickAction }
type Sign = { button: HTMLButtonElement; quick: HTMLButtonElement; building: Building; width: number; height: number; quickWidth:number }
type Bounds = { left: number; top: number; right: number; bottom: number }

function signImage(sprite:string,size:number){
  const path=spritePath(sprite)
  if(!path) return
  const icon=document.createElement('img')
  icon.src=publicAsset(path)
  icon.alt=''
  icon.width=icon.height=size
  icon.draggable=false
  return icon
}

export class BuildingSigns {
  private readonly overlay = document.createElement('div')
  private readonly signs = new Map<string, Sign>()
  private cameraKey = ''

  constructor(private readonly host: HTMLElement, private readonly select: (cell: Cell) => void,
    private readonly quickAction: (action:QuickAction['action'])=>void, private readonly mode: () => string) {
    this.overlay.className = 'farm-signs'
    host.appendChild(this.overlay)
    void document.fonts?.ready.then(() => {
      for (const sign of this.signs.values()) sign.width = 0
      this.cameraKey = ''
    })
  }

  update(buildings: Building[]) {
    const active = new Set<string>()
    let changed=false
    for (const building of buildings) {
      if (!building.label) continue
      active.add(building.id)
      const saved = this.signs.get(building.id)
      const unchanged=saved?.building.label === building.label && saved.building.x === building.x &&
        saved.building.y === building.y && saved.building.status===building.status && saved.building.readyProduct===building.readyProduct &&
        saved.building.quick?.label===building.quick?.label && saved.building.quick?.sprite===building.quick?.sprite
      const decorate=(button:HTMLButtonElement)=>{
        button.textContent=building.label!
        const product=building.readyProduct&&signImage(building.readyProduct,17)
        if(product) button.append(product)
        button.dataset.status=building.status??''
        const action=building.signAction ?? building.label!
        button.setAttribute('aria-label',building.status?action+' · '+building.status:action)
      }
      const decorateQuick=(button:HTMLButtonElement)=>{
        const quick=building.quick
        button.replaceChildren()
        button.hidden=!quick
        if(!quick) return
        const icon=signImage(quick.sprite,24)
        if(icon) button.append(icon)
        button.append(quick.name)
        button.setAttribute('aria-label',quick.label)
      }
      if (saved) {
        saved.building = building
        if(unchanged) continue
        changed=true
        decorate(saved.button)
        decorateQuick(saved.quick)
        saved.width = 0
        continue
      }
      changed=true
      const button = document.createElement('button')
      button.type = 'button'
      button.className = 'farm-sign'
      button.dataset.building = building.id
      button.dataset.pen = String(!!building.pen)
      decorate(button)
      const quick=document.createElement('button')
      quick.type='button'
      quick.className='farm-quick'
      quick.dataset.quickBuilding=building.id
      decorateQuick(quick)
      const sign = {button,quick,building,width:0,height:0,quickWidth:0}
      button.addEventListener('click', () => {
        const mode=this.mode()
        if(mode==='browse'||mode==='context') this.select(sign.building)
      })
      quick.addEventListener('click',()=>{
        if(this.mode()==='browse' && sign.building.quick) this.quickAction(sign.building.quick.action)
      })
      this.signs.set(building.id, sign)
      this.overlay.append(button,quick)
    }
    for (const [id, sign] of this.signs) {
      if (!active.has(id)) {
        changed=true
        sign.button.remove()
        sign.quick.remove()
        this.signs.delete(id)
      }
    }
    if(changed) this.cameraKey = ''
  }

  layout(width: number, height: number, center: Cell, zoom: number, visible: boolean, selection?: string) {
    const allowQuick=this.mode()==='browse'
    const key = [width,height,center.x,center.y,zoom,visible,selection,allowQuick].join(',')
    if (key === this.cameraKey) return
    this.cameraKey = key
    this.overlay.hidden = !visible
    if (!visible) return
    const host=this.host.getBoundingClientRect()
    const occupied: Bounds[] = Array.from(this.host.parentElement?.querySelectorAll('.tutorial,.save-banner,.map-hud,.map-controls,.farm-dock,.sheet:not(.sheet-exit)')??[])
      .map(element=>element.getBoundingClientRect())
      .filter(box=>box.width>0 && box.height>0)
      .map(box=>({left:box.left-host.left,top:box.top-host.top,right:box.right-host.left,bottom:box.bottom-host.top}))
    const signs = Array.from(this.signs.values()).sort((a,b) =>
      Number(b.building.id===selection)-Number(a.building.id===selection))
    const visibleSigns=new Map<string,Bounds>()
    for (const sign of signs) {
      const {button,quick,building}=sign
      if (!sign.width) {
        sign.width = button.offsetWidth
        sign.height = button.offsetHeight
        sign.quickWidth = quick.offsetWidth
      }
      const size = building.size ?? 1
      const at = project({x:building.x+size-1,y:building.y+size-1})
      const x = width/2+(at.x-center.x)*zoom
      const y = height/2+(at.y-center.y)*zoom
      const half = sign.width/2
      let chosen:Bounds|undefined
      if(x>=8 && x<=width-8 && y>=46 && y<=height-38){
        const clamped = Math.max(half+6,Math.min(width-half-6,x))
        const above=building.roof===undefined?undefined:-building.roof*zoom-sign.height-5
        const offsets=above===undefined?[12,37,-38,61]:[above,12,37,-38,61]
        for (const offset of offsets) {
          const left=clamped-half
          const top=y+offset
          const box={left,top,right:left+sign.width,bottom:top+sign.height}
          if (top<49 || box.bottom>height-56 || occupied.some(other=>
            box.left<other.right+4 && box.right+4>other.left && box.top<other.bottom+3 && box.bottom+3>other.top)) continue
          chosen=box
          break
        }
      }
      button.dataset.selected=String(building.id===selection)
      button.style.visibility=chosen?'visible':'hidden'
      button.tabIndex=chosen?0:-1
      if(chosen){
        occupied.push(chosen)
        visibleSigns.set(building.id,chosen)
        button.style.transform=`translate(${chosen.left}px,${chosen.top}px)`
      }
    }
    for(const {quick,building,quickWidth} of signs){
      let chosen:Bounds|undefined
      const signBounds=visibleSigns.get(building.id)
      if(allowQuick && building.quick && signBounds){
        const {left,right,top,bottom}=signBounds
        const positions=building.quick.action.type==='feed' ? [{x:right+5,y:top+8}] :
          building.quick.action.type==='collectAnimal' ? [{x:left-quickWidth-5,y:top+10},{x:right+5,y:bottom+5}] :
          [{x:right+5,y:(top+bottom-44)/2},{x:(left+right-quickWidth)/2,y:bottom+5}]
        for(const {x,y} of positions){
          const box={left:x,top:y,right:x+quickWidth,bottom:y+44}
          if(box.left<5 || box.right>width-5 || box.top<49 || box.bottom>height-56 ||
            occupied.some(other=>box.left<other.right && box.right>other.left && box.top<other.bottom && box.bottom>other.top)) continue
          chosen=box
          occupied.push(box)
          break
        }
      }
      quick.style.visibility=chosen?'visible':'hidden'
      quick.tabIndex=chosen?0:-1
      if(chosen) quick.style.transform=`translate(${chosen.left}px,${chosen.top}px)`
    }
  }

  dispose() {
    this.overlay.remove()
    this.signs.clear()
  }
}
