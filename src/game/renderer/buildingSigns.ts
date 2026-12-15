import art from '../../../public/assets/assets-manifest.json'
import { publicAsset } from '../../publicAsset'
import { project, type Cell } from '../core/grid'

const images:Record<string,{path:string}>=art

type Building = Cell & { id: string; size?: number; label?: string; signAction?: string; pen?: boolean; status?: string; roof?: number; readyProduct?:string }
type Sign = { button: HTMLButtonElement; building: Building; width: number; height: number }
type Bounds = { left: number; top: number; right: number; bottom: number }

export class BuildingSigns {
  private readonly overlay = document.createElement('div')
  private readonly signs = new Map<string, Sign>()
  private cameraKey = ''

  constructor(private readonly host: HTMLElement, private readonly select: (cell: Cell) => void, private readonly browse: () => boolean) {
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
      if (saved?.building.label === building.label && saved.building.x === building.x && saved.building.y === building.y && saved.building.status===building.status && saved.building.readyProduct===building.readyProduct) continue
      changed=true
      const decorate=(button:HTMLButtonElement)=>{
        button.textContent=building.label!
        const product=building.readyProduct&&images[building.readyProduct]
        if(product){
          const icon=document.createElement('img')
          icon.src=publicAsset(product.path)
          icon.alt=''
          icon.width=17
          icon.height=17
          icon.draggable=false
          button.append(icon)
        }
        button.dataset.status=building.status??''
        const action=building.signAction ?? building.label!
        button.setAttribute('aria-label',building.status?action+' · '+building.status:action)
      }
      if (saved) {
        saved.building = building
        decorate(saved.button)
        saved.width = 0
        continue
      }
      const button = document.createElement('button')
      button.type = 'button'
      button.className = 'farm-sign'
      button.dataset.building = building.id
      button.dataset.pen = String(!!building.pen)
      decorate(button)
      const sign = {button,building,width:0,height:0}
      button.addEventListener('click', () => { if (this.browse()) this.select(sign.building) })
      this.signs.set(building.id, sign)
      this.overlay.appendChild(button)
    }
    for (const [id, sign] of this.signs) {
      if (!active.has(id)) {
        changed=true
        sign.button.remove()
        this.signs.delete(id)
      }
    }
    if(changed) this.cameraKey = ''
  }

  layout(width: number, height: number, center: Cell, zoom: number, visible: boolean, selection?: string) {
    const key = [width,height,center.x,center.y,zoom,visible,selection].join(',')
    if (key === this.cameraKey) return
    this.cameraKey = key
    this.overlay.hidden = !visible
    if (!visible) return
    const host=this.host.getBoundingClientRect()
    const occupied: Bounds[] = Array.from(this.host.parentElement?.querySelectorAll('.tutorial,.save-banner,.map-hud')??[])
      .map(element=>element.getBoundingClientRect())
      .filter(box=>box.width>0 && box.height>0)
      .map(box=>({left:box.left-host.left,top:box.top-host.top,right:box.right-host.left,bottom:box.bottom-host.top}))
    const signs = Array.from(this.signs.values()).sort((a,b) =>
      Number(b.building.id===selection)-Number(a.building.id===selection))
    for (const sign of signs) {
      const {button,building}=sign
      if (!sign.width) {
        sign.width = button.offsetWidth
        sign.height = button.offsetHeight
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
        button.style.transform=`translate(${chosen.left}px,${chosen.top}px)`
      }
    }
  }

  dispose() {
    this.overlay.remove()
    this.signs.clear()
  }
}
