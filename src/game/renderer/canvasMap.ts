import atlas from '../../../public/assets/scene-atlas.json'
import { publicAsset } from '../../publicAsset'
import type { Cell } from '../core/grid'

export type Tint = readonly [number, number, number, number]
type Quad = [left:number, top:number, right:number, bottom:number, u0:number, v0:number, u1:number, v1:number, tint?:Tint]
export type DrawLayer = {
  clear():void
  quad(...quad:Quad):void
  finish():void
  showQuads(quads:readonly number[]):void
  dispose():void
}

class CanvasLayer implements DrawLayer {
  quads:Quad[] = []
  visible?:readonly number[]
  clear(){this.quads.length=0;this.visible=undefined}
  showQuads(quads:readonly number[]){this.visible=quads}
  quad(...quad:Quad){this.quads.push(quad)}
  finish(){}
  dispose(){this.clear()}
}

export class CanvasMap {
  readonly canvas=document.createElement('canvas')
  readonly layers=[new CanvasLayer(),new CanvasLayer(),new CanvasLayer(),new CanvasLayer()]
  private source=new Image()
  private context:CanvasRenderingContext2D
  private tints=new Map<string,HTMLCanvasElement>()
  private ratio=1
  constructor(refresh:()=>void,failed:()=>void){
    const context=this.canvas.getContext('2d',{alpha:false})
    if(!context) throw Error('Canvas 2D is unavailable.')
    this.context=context
    this.source.onload=refresh
    this.source.onerror=failed
    this.source.src=publicAsset(atlas.path)
  }

  resize(width:number,height:number,ratio:number){
    this.ratio=ratio
    this.canvas.width=Math.max(1,Math.round(width*ratio))
    this.canvas.height=Math.max(1,Math.round(height*ratio))
  }

  render(width:number,height:number,center:Cell,zoom:number,background='#aeb987'){
    const context=this.context
    const ratio=this.ratio
    context.setTransform(ratio,0,0,ratio,0,0)
    context.fillStyle=background
    context.fillRect(0,0,width,height)
    if(!this.source.complete||!this.source.naturalWidth) return
    const atlasSize=this.source.naturalWidth
    const leftEdge=center.x-width/(2*zoom)
    const rightEdge=center.x+width/(2*zoom)
    const topEdge=-center.y+height/(2*zoom)
    const bottomEdge=-center.y-height/(2*zoom)
    context.translate(width/2-center.x*zoom,height/2-center.y*zoom)
    context.scale(zoom,zoom)
    for(const layer of this.layers) for(let i=0;i<(layer.visible?.length??layer.quads.length);i++){
      const [left,top,right,bottom,u0,v0,u1,v1,tint]=layer.quads[layer.visible?.[i]??i]
      if(right<leftEdge||left>rightEdge||top<bottomEdge||bottom>topEdge) continue
      const sx=Math.floor(u0*atlasSize)
      const sy=Math.floor((1-v0)*atlasSize)
      const sw=Math.ceil(u1*atlasSize)-sx
      const sh=Math.ceil((1-v1)*atlasSize)-sy
      if(tint){
        context.globalAlpha=tint[3]
        if(tint[0]===1&&tint[1]===1&&tint[2]===1){
          context.drawImage(this.source,sx,sy,sw,sh,left,-top,right-left,top-bottom)
        }else{
          const stamp=this.colorized(sx,sy,sw,sh,tint)
          context.drawImage(stamp,left,-top,right-left,top-bottom)
        }
        context.globalAlpha=1
      }else context.drawImage(this.source,sx,sy,sw,sh,left,-top,right-left,top-bottom)
    }
  }

  private colorized(x:number,y:number,width:number,height:number,tint:Tint){
    const key=[x,y,width,height,tint[0],tint[1],tint[2]].join(',')
    const cached=this.tints.get(key)
    if(cached) return cached
    const stamp=document.createElement('canvas')
    stamp.width=width
    stamp.height=height
    const context=stamp.getContext('2d')!
    context.drawImage(this.source,x,y,width,height,0,0,width,height)
    context.globalCompositeOperation='source-atop'
    context.fillStyle=`rgba(${Math.round(tint[0]*255)},${Math.round(tint[1]*255)},${Math.round(tint[2]*255)},.45)`
    context.fillRect(0,0,width,height)
    if(this.tints.size>=32) this.tints.clear()
    this.tints.set(key,stamp)
    return stamp
  }

  dispose(){
    this.source.onload=null
    this.source.onerror=null
    this.tints.clear()
  }
}
