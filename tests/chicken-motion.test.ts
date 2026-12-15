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
  expect(Math.max(...xs)-Math.min(...xs)).toBeGreaterThan(32)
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

it('passes through a front-facing turn without moving its feet or flipping instantly',()=>{
  const poses=Array.from({length:600},(_,step)=>chickenPose(0,step*10,false))
  const turns=poses.map((pose,index)=>({pose,index})).filter(({pose})=>pose.frame==='chicken-turn-front')
  expect(turns.length).toBeGreaterThan(5)
  for(const {pose,index} of turns){
    expect(poses[index-8]?.offset).toEqual(pose.offset)
    expect(poses[index+8]?.offset).toEqual(pose.offset)
  }
  const frames=poses.map(pose=>pose.frame).filter((frame,index,list)=>frame!==list[index-1])
  expect(frames.join(',')).toMatch(/chicken-turn-right,chicken-turn-front,chicken-turn-left/)
  expect(frames.join(',')).toMatch(/chicken-turn-left,chicken-turn-front,chicken-turn-right/)
})

it('gives the two starter chickens separate lanes throughout the forage cycle',()=>{
  for(let t=0;t<6000;t+=25){
    const left=chickenPose(0,t,false).offset
    const right=chickenPose(1,t,false).offset
    expect(right.x-left.x).toBeGreaterThan(42)
  }
})
