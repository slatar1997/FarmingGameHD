import { create } from 'zustand'

export type GraphicsTier='low'|'medium'|'high'
export const renderQuality={
  low:{scale:1,fps:30},
  medium:{scale:1.5,fps:45},
  high:{scale:2,fps:60},
} as const
export const useGraphicsStatus=create<{
  tier:GraphicsTier;fps?:number;renderer?:'webgl'|'canvas2d'
}>(()=>({tier:'medium'}))

// Use sustained RAF cadence during interaction, excluding idle rendering gaps.
export class AdaptiveQuality {
  tier:GraphicsTier='medium'
  private slow=0
  private fast=0

  sample(ms:number){
    if(ms>100){this.clear();return}
    const threshold=this.tier==='high'?21:27
    this.slow=ms>threshold?this.slow+ms:Math.max(0,this.slow-2*ms)
    this.fast=ms<19?this.fast+ms:Math.max(0,this.fast-3*ms)
    if(this.slow>=1500&&this.tier!=='low'){
      this.tier=this.tier==='high'?'medium':'low'
      this.clear()
      return this.tier
    }
    if(this.fast>=4500&&this.tier!=='high'){
      this.tier=this.tier==='low'?'medium':'high'
      this.clear()
      return this.tier
    }
  }

  clear(){this.slow=0;this.fast=0}
}
