import assets from '../../public/assets/assets-manifest.json'
import type { Flight } from '../game/rewardVisuals'
import type { Cell } from '../game/core/grid'
import { publicAsset } from '../publicAsset'

type Queued = Omit<Flight,'origin'> & {start?:Cell}
const sprites:Record<string,{path:string}>=assets

export class RewardFlights {
  private pending=new Map<Flight['target'],Queued>()
  private active=new Map<HTMLElement,Animation>()
  private timer:number|undefined
  private host:HTMLElement

  constructor(host:HTMLElement){
    this.host=host
  }

  add(flights:Flight[],locate:(cell:Cell)=>Cell|undefined){
    for(const {origin,...flight} of flights){
      const queued=this.pending.get(flight.target)
      if(queued){
        queued.amount+=flight.amount
        continue
      }
      this.pending.set(flight.target,{...flight,start:origin&&locate(origin)})
    }
    if(this.pending.size && this.timer===undefined) this.timer=window.setTimeout(()=>this.launch(),90)
  }

  private launch(){
    this.timer=undefined
    if(document.hidden){this.pending.clear();return}
    const frame=this.host.getBoundingClientRect()
    for(const {target,amount,sprite,start} of this.pending.values()){
      const destination=this.host.parentElement?.querySelector<HTMLElement>('[data-flight-target="'+target+'"]')
      if(!destination?.getClientRects().length || this.active.size>=6) continue
      const bounds=destination.getBoundingClientRect()
      const anchor={x:bounds.left+bounds.width/2,y:bounds.top+bounds.height/2}
      const from=start??{x:frame.left+frame.width*.52,y:frame.top+frame.height*.40}
      const dx=anchor.x-from.x,dy=anchor.y-from.y
      const node=document.createElement('span')
      node.className='reward-flight'
      node.dataset.reward=target
      node.style.left=from.x-frame.left+'px'
      node.style.top=from.y-frame.top+'px'
      const file=sprite&&sprites[sprite]
      if(file){
        const image=document.createElement('img')
        image.src=publicAsset(file.path)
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
