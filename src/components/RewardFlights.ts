import { viewportCoordinates } from '../game/renderer/viewport'
import { spritePath } from '../data/spritePaths'
import type { Flight } from '../game/rewardVisuals'
import type { Cell } from '../game/core/grid'
import { publicAsset } from '../publicAsset'

type Queued = Omit<Flight,'origin'> & {start?:Cell}

export class RewardFlights {
  private pending=new Map<string,Queued>()
  private active=new Map<HTMLElement,Animation>()
  private timer:number|undefined
  private host:HTMLElement

  constructor(host:HTMLElement){
    this.host=host
  }

  add(flights:Flight[],locate:(cell:Cell)=>Cell|undefined){
    for(const {origin,...flight} of flights){
      const key=flight.target==='warehouse'?flight.target+':'+flight.sprite:flight.target
      const queued=this.pending.get(key)
      if(queued){
        queued.amount+=flight.amount
        continue
      }
      this.pending.set(key,{...flight,start:origin&&locate(origin)})
    }
    if(this.pending.size && this.timer===undefined) this.timer=window.setTimeout(()=>this.launch(),90)
  }

  private launch(){
    this.timer=undefined
    if(document.hidden){this.pending.clear();return}
    const {local,box}=viewportCoordinates(this.host)
    for(const {target,amount,sprite,start} of this.pending.values()){
      const destination=this.host.parentElement?.querySelector<HTMLElement>('[data-flight-target="'+target+'"]')
      if(!destination?.getClientRects().length || this.active.size>=6) continue
      const bounds=box(destination.getBoundingClientRect())
      const anchor={x:(bounds.left+bounds.right)/2,y:(bounds.top+bounds.bottom)/2}
      const from=start?local(start.x,start.y):{x:this.host.clientWidth*.52,y:this.host.clientHeight*.40}
      const dx=anchor.x-from.x,dy=anchor.y-from.y
      const node=document.createElement('span')
      node.className='reward-flight'
      node.dataset.reward=target
      node.style.left=from.x+'px'
      node.style.top=from.y+'px'
      const file=sprite&&spritePath(sprite)
      if(file){
        const image=document.createElement('img')
        image.src=publicAsset(file)
        image.alt=''
        node.append(image)
      }
      node.append((target==='delivery'?'×':'+')+amount)
      if(target==='xp') node.append(' XP')
      this.host.append(node)
      const animation=node.animate([
        {transform:'translate(-50%,-50%) scale(.75)',opacity:0,offset:0},
        {transform:'translate(-50%,calc(-50% - 16px)) scale(1)',opacity:1,offset:.22},
        {transform:`translate(calc(-50% + ${dx*.78}px),calc(-50% + ${dy*.78-13}px)) scale(.94)`,opacity:1,offset:.74},
        {transform:`translate(calc(-50% + ${dx}px),calc(-50% + ${dy}px)) scale(.55)`,opacity:0,offset:1},
      ],{duration:target==='delivery'?440:600,easing:'cubic-bezier(.25,.5,.25,1)',fill:'forwards'})
      this.active.set(node,animation)
      void animation.finished.catch(()=>{}).then(()=>{
        node.remove()
        this.active.delete(node)
      })
    }
    this.pending.clear()
  }

  clear(){
    clearTimeout(this.timer)
    this.timer=undefined
    this.pending.clear()
    for(const [node,animation] of this.active){animation.cancel();node.remove()}
    this.active.clear()
  }
}
