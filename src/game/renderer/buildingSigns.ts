import { spritePath } from '../../data/spritePaths'
import { publicAsset } from '../../publicAsset'
import { project, unproject, tileHeight, tileWidth, type Cell } from '../core/grid'
import type { FarmTarget } from './swipePath'

export type MapMarker = {
  target:FarmTarget
  label:string
  description?:string
  text?:string
  slot?:number
  crop?:boolean
  items:{sprite:string; count?:number}[]
}
type Building = Cell & { id:string; size?:number; label?:string; signAction?:string; pen?:boolean; status?:string; roof?:number; markers?:MapMarker[]; pickable?:boolean }
type ElementSize = {button:HTMLButtonElement; width:number; height:number}
type MarkerEntry = ElementSize & {marker:MapMarker; content:string}
type Sign = {name?:ElementSize; building:Building; markers:Map<string,MarkerEntry>}
type Bounds = {left:number; top:number; right:number; bottom:number; owner?:string}

function signImage(sprite:string){
  const path=spritePath(sprite)
  if(!path) return
  const image=document.createElement('img')
  image.src=publicAsset(path)
  image.alt=''
  image.width=image.height=24
  image.draggable=false
  return image
}

function button(className:string){
  const element=document.createElement('button')
  element.type='button'
  element.className=className
  return element
}

export class BuildingSigns {
  private readonly overlay=document.createElement('div')
  private readonly signs=new Map<string,Sign>()
  private targetCenters:{at:Cell; id:string}[]=[]
  private cameraKey=''
  private held?:{button:HTMLButtonElement; retired:boolean}

  constructor(private readonly host:HTMLElement, private readonly select:(cell:Cell)=>void,
    private readonly activate:(target:FarmTarget)=>void, private readonly mode:()=>string) {
    this.overlay.className='farm-signs'
    host.appendChild(this.overlay)
    void document.fonts?.ready.then(()=>{
      for(const sign of this.signs.values()){
        if(sign.name) sign.name.width=0
        for(const marker of sign.markers.values()) marker.width=0
      }
      this.cameraKey=''
    })
  }

  holdMarker(element:Element){
    const button=element.closest<HTMLButtonElement>('button[data-farm-action]')
    if(button) this.held={button,retired:false}
  }

  releaseMarker(){
    const held=this.held
    if(!held) return
    // Native touchend follows pointerup and still addresses the original element.
    window.setTimeout(()=>{
      if(this.held===held) this.held=undefined
      if(held.retired) held.button.remove()
    },0)
  }

  private removeMarker({button}:MarkerEntry){
    if(button===this.held?.button){
      this.held.retired=true
      button.style.visibility='hidden'
      button.tabIndex=-1
    }else button.remove()
  }

  invalidateLayout(){
    this.cameraKey=''
    for(const sign of this.signs.values()){
      if(sign.name) sign.name.width=0
      for(const marker of sign.markers.values()) marker.width=0
    }
  }

  update(buildings:Building[]){
    const targets=buildings.filter(building=>building.pickable).flatMap(building=>{
      const edge=(building.size??1)-1
      const origins=edge ? [building,{x:building.x+edge,y:building.y+edge}] : [building]
      return origins.map(at=>({at:project(at),id:building.id}))
    })
    const active=new Set<string>()
    let changed=targets.length!==this.targetCenters.length ||
      targets.some(({at,id},index)=>at.x!==this.targetCenters[index].at.x || at.y!==this.targetCenters[index].at.y ||
        id!==this.targetCenters[index].id)
    this.targetCenters=targets
    for(const building of buildings){
      if(!building.label && !building.markers?.length) continue
      active.add(building.id)
      let sign=this.signs.get(building.id)
      if(!sign){
        sign={building,markers:new Map()}
        this.signs.set(building.id,sign)
        changed=true
      }
      const previous=sign.building
      if(previous.x!==building.x || previous.y!==building.y) changed=true
      sign.building=building
      if(building.label && (!sign.name || previous.label!==building.label || previous.status!==building.status)){
        const name=sign.name??{button:button('farm-sign'),width:0,height:0}
        if(!sign.name){
          const entry=sign
          name.button.addEventListener('click',()=>{
            if(this.mode()==='browse'||this.mode()==='context') this.select(entry.building)
          })
          this.overlay.appendChild(name.button)
          sign.name=name
        }
        name.button.textContent=building.label
        name.button.dataset.building=building.id
        name.button.dataset.pen=String(!!building.pen)
        name.button.dataset.status=building.status??''
        name.button.setAttribute('aria-label',[building.signAction??building.label,building.status].filter(Boolean).join(' · '))
        name.width=0
        changed=true
      }else if(!building.label && sign.name){
        sign.name.button.remove()
        sign.name=undefined
        changed=true
      }

      const currentMarkers=new Set<string>()
      for(const marker of building.markers??[]){
        const key=marker.target.type+':'+marker.target.id
        currentMarkers.add(key)
        const content=JSON.stringify(marker)
        let entry=sign.markers.get(key)
        if(entry?.content===content) continue
        if(!entry){
          const element=button(marker.target.type==='collect'?'farm-product':'farm-feed')
          if(marker.crop) element.classList.add('farm-crop-bubble')
          entry={button:element,marker,content,width:0,height:0}
          element.dataset.farmAction=marker.target.type
          element.dataset.farmTarget=marker.target.id
          const saved=entry
          element.addEventListener('click',event=>{
            // Pointer taps and swipes are dispatched by the shared controller.
            if(event.detail===0) this.activate(saved.marker.target)
          })
          sign.markers.set(key,entry)
          this.overlay.append(element)
        }
        entry.marker=marker
        entry.content=content
        entry.width=0
        entry.button.setAttribute('aria-label',marker.label)
        entry.button.setAttribute('aria-description',marker.description??'')
        entry.button.replaceChildren()
        for(const item of marker.items){
          const icon=signImage(item.sprite)
          if(!icon) continue
          const stack=document.createElement('span')
          stack.className='farm-marker-stack'
          stack.append(icon)
          if(item.count!==undefined){
            const count=document.createElement('span')
            count.className='farm-marker-quantity'
            count.textContent='×'+item.count
            stack.append(count)
          }
          entry.button.append(stack)
        }
        if(marker.text) entry.button.append(marker.text)
        changed=true
      }
      for(const [key,entry] of sign.markers){
        if(currentMarkers.has(key)) continue
        this.removeMarker(entry)
        sign.markers.delete(key)
        changed=true
      }
    }
    for(const [id,sign] of this.signs){
      if(active.has(id)) continue
      sign.name?.button.remove()
      for(const entry of sign.markers.values()) this.removeMarker(entry)
      this.signs.delete(id)
      changed=true
    }
    if(changed) this.cameraKey=''
  }

  layout(width:number,height:number,center:Cell,zoom:number,visible:boolean,selection?:string,preview=false){
    const mode=this.mode()
    const interactive=mode==='browse'||mode==='plant'
    const key=[width,height,center.x,center.y,zoom,visible,selection,mode,preview].join(',')
    if(key===this.cameraKey) return
    this.cameraKey=key
    this.overlay.hidden=!visible
    if(!visible) return
    const host=this.host.getBoundingClientRect()
    const hud=this.host.parentElement?.querySelector('.map-hud')?.getBoundingClientRect()
    const toolbar=this.host.parentElement?.querySelector('.farm-toolbar')?.getBoundingClientRect()
    const safeLeft=hud?hud.left-host.left:5
    const safeRight=hud?hud.right-host.left:width-5
    const safeTop=hud?hud.top-host.top:5
    const safeBottom=toolbar?toolbar.bottom-host.top:height-5
    const occupied:Bounds[]=Array.from(this.host.parentElement?.querySelectorAll('.tutorial,.save-banner,.hud-resources,.hud-tools,.map-controls,.farm-dock,.seed-bag,.seed-picker,.sheet:not(.sheet-exit)')??[])
      .map(element=>element.getBoundingClientRect())
      .filter(box=>box.width>0 && box.height>0)
      .map(box=>({left:box.left-host.left,top:box.top-host.top,right:box.right-host.left,bottom:box.bottom-host.top}))
    const targetRadiusX=tileWidth*zoom/4, targetRadiusY=tileHeight*zoom/4
    for(const {at,id} of this.targetCenters){
      const x=width/2+(at.x-center.x)*zoom, y=height/2+(at.y-center.y)*zoom
      if(x>=0 && x<=width && y>=0 && y<=height)
        occupied.push({left:x-targetRadiusX,right:x+targetRadiusX,top:y-targetRadiusY,bottom:y+targetRadiusY,owner:id})
    }
    const signs=Array.from(this.signs.values()).sort((a,b)=>
      Number(b.building.id===selection)-Number(a.building.id===selection))
    const at=(building:Building)=>{
      const offset=(building.size??1)-1
      const point=project({x:building.x+offset,y:building.y+offset})
      return {x:width/2+(point.x-center.x)*zoom,y:height/2+(point.y-center.y)*zoom}
    }
    const place=(entry:ElementSize,point:Cell,positions:(w:number,h:number)=>Cell[],allowed=true,ownFootprint?:string)=>{
      let chosen:Bounds|undefined
      if(allowed && point.x>=8 && point.x<=width-8 && point.y>=35 && point.y<=height-34){
        if(!entry.width){
          entry.width=entry.button.offsetWidth
          entry.height=entry.button.offsetHeight
        }
        for(const {x,y} of positions(entry.width,entry.height)){
          const left=Math.max(safeLeft,Math.min(safeRight-entry.width,x))
          const box={left,top:y,right:left+entry.width,bottom:y+entry.height}
          if(y<safeTop || box.bottom>safeBottom || box.right>safeRight || occupied.some(other=>
            (!ownFootprint || other.owner!==ownFootprint) &&
            box.left<other.right+3 && box.right+3>other.left && box.top<other.bottom+3 && box.bottom+3>other.top)) continue
          chosen=box
          occupied.push(box)
          entry.button.style.transform=`translate(${left}px,${y}px)`
          break
        }
      }
      entry.button.style.visibility=chosen?'visible':'hidden'
      entry.button.tabIndex=chosen?0:-1
      return chosen
    }

    // Ready outputs get first choice of the space above their building or tree.
    for(const {building,markers} of signs){
      const output=markers.get('collect:'+building.id)
      if(!output || output.marker.crop) continue
      const point=at(building)
      const roof=(building.roof??52)*zoom
      const shown=place(output,point,(w,h)=>{
        const left=point.x-w/2, top=point.y-roof-h-4
        const preferred=[
          {x:left,y:top},
          {x:point.x+21,y:point.y-roof-h/2},
          {x:point.x-w-21,y:point.y-roof-h/2},
          {x:point.x-w-18,y:point.y-h/2},
          {x:point.x+18,y:point.y-h/2},
          {x:left,y:point.y+10},
        ]
        for(const dy of [12,26,40,54,68,-12]){
          for(const dx of [0,-18,18,-36,36,-54,54,-72,72]) preferred.push({x:left+dx,y:top+dy})
        }
        return preferred
      },interactive||preview)
      output.button.toggleAttribute('data-passive',preview)
      if(preview){
        output.button.setAttribute('aria-hidden','true')
        if(shown) output.button.tabIndex=-1
      }else output.button.removeAttribute('aria-hidden')
    }
    // Keep ready crops near their tiles after placing machine and livestock outputs.
    // A dense or culled plot still has its on-map ready marker and harvest target.
    for(const {building,markers} of signs){
      const output=markers.get('collect:'+building.id)
      if(!output?.marker.crop) continue
      const point=at(building)
      const badge=place(output,point,(w,h)=>{
        const x=point.x-w/2, y=point.y-18*zoom-h
        const preferred=[{x:x-8,y},{x:x+8,y},{x,y:point.y-h-13},{x:x-18,y:y-10},{x:x+18,y:y-10}]
        for(const dy of [12,-18,26,-33,48]){
          for(const dx of [0,-24,24,-36,36]) preferred.push({x:x+dx,y:y+dy})
        }
        return preferred.filter(({x,y})=>{
          if(y+h>point.y-5 && y<point.y+5) return false
          const world={x:center.x+(x+w/2-width/2)/zoom,y:center.y+(y+h/2-height/2)/zoom}
          const tile=project(unproject(world))
          return Math.hypot(world.x-tile.x,world.y-tile.y)>=9
        })
      },interactive,building.id)
      output.button.toggleAttribute('data-below',!!badge&&badge.top>=point.y)
    }
    for(const {name,building,markers} of signs){
      const point=at(building)
      const roof=building.roof===undefined?undefined:building.roof*zoom
      let label:Bounds|undefined
      if(name){
        name.button.dataset.selected=String(building.id===selection)
        label=place(name,point,(w,h)=>{
          const offsets=roof===undefined?[12,37,-38,61]:[-roof-h-5,12,37,-38,61]
          return offsets.map(y=>({x:point.x-w/2,y:point.y+y}))
        },mode!=='plant'&&!preview,building.id)
      }
      for(const entry of markers.values()){
        if(entry.marker.target.type==='collect') continue
        const slot=entry.marker.slot??0
        place(entry,point,(w,h)=>{
          const y=label?.bottom??point.y+20
          const left=label?.left??point.x
          const right=label?.right??point.x
          return [
            {x:right+5+slot*(w+5),y:y-h/2},
            {x:right+5+slot*(w+5),y:y-h*.68},
            {x:left-w-5-slot*(w+5),y:y-h/2},
            {x:left-w-5-slot*(w+5),y:y-h*.68},
            {x:left+slot*(w+5),y:y+5},
          ]
        },interactive)
      }
    }
  }

  dispose(){
    this.overlay.remove()
    this.signs.clear()
  }
}
