import { expect,it } from 'vitest'
import atlas from '../public/assets/scene-atlas.json'
import { chickenPose } from '../src/game/renderer/animalMotion'
import { tileWidth, tileHeight } from '../src/game/core/grid'

it('uses distinct walking directions and anchored peck poses across a visible route',()=>{
  const sprites:Record<string,{anchor:number[]}>=atlas.frames
  const poses=Array.from({length:160},(_,step)=>chickenPose(0,step*40,false))
  const names=new Set(poses.map(pose=>pose.frame))
  expect([...names].filter(name=>name.includes('walk-left')).length).toBeGreaterThanOrEqual(4)
  expect([...names].filter(name=>name.includes('walk-right')).length).toBeGreaterThanOrEqual(4)
  expect([...names].filter(name=>name.includes('peck')).length).toBeGreaterThanOrEqual(4)
  expect(new Set([...names].map(name=>sprites[name].anchor.join(','))).size).toBe(1)
  const xs=poses.map(pose=>pose.offset.x)
  expect(Math.max(...xs)-Math.min(...xs)).toBeGreaterThan(35)
  expect(poses.some((pose,i)=>i>0 && pose.offset.x===poses[i-1].offset.x && pose.frame!==poses[i-1].frame && pose.frame.includes('peck'))).toBe(true)
})
it('keeps chickens in the pen and holds an idle pose when reduced motion is enabled',()=>{
  for(let slot=0;slot<4;slot++){
    expect(chickenPose(slot,5000,true)).toEqual(chickenPose(slot,0,true))
    for(let t=0;t<6000;t+=60){
      const {offset}=chickenPose(slot,t,false)
      const x=offset.x/tileWidth+offset.y/tileHeight
      const y=offset.y/tileHeight-offset.x/tileWidth
      expect(x).toBeGreaterThanOrEqual(-1.27)
      expect(y).toBeGreaterThanOrEqual(-1.27)
      expect(x).toBeLessThanOrEqual(.02)
      expect(y).toBeLessThanOrEqual(.02)
    }
  }
})
