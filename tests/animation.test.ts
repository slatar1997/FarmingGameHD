import { expect, it } from 'vitest'
import { animals, pets } from '../src/data/catalogue'
import atlas from '../public/assets/scene-atlas.json'
import { animalPose } from '../src/game/renderer/animalMotion'
import { tileHeight, tileWidth } from '../src/game/core/grid'
import { actionVisuals } from '../src/game/rewardVisuals'
import { createGame } from '../src/game/core/state'
import { act } from '../src/game/core/actions'

it('keeps directional poses in separate pen lanes and their advertised frames in the atlas',()=>{
  for(const species of [...animals,...pets].filter(row=>row.id!=='chicken')){
    const mode='shelter' in species?'hungry':'pet'
    const frames=new Set<string>()
    for(let time=0;time<9000;time+=30){
      const poses=Array.from({length:4},(_,slot)=>animalPose(species.id,slot,2,451,time,mode,false))
      for(const [slot,pose] of poses.entries()){
        frames.add(pose.frame)
        const x=pose.offset.x/tileWidth+pose.offset.y/tileHeight
        const y=pose.offset.y/tileHeight-pose.offset.x/tileWidth
        expect(x).toBeGreaterThan(-1.25)
        expect(y).toBeGreaterThan(-1.25)
        expect(x).toBeLessThan(.02)
        expect(y).toBeLessThan(.02)
        if(time%180===0) expect(poses.slice(slot+1).every(other=>
          Math.hypot(other.offset.x-pose.offset.x,other.offset.y-pose.offset.y)>14)).toBe(true)
      }
    }
    for(const frame of frames) expect(frame in atlas.frames,frame).toBe(true)
    expect(frames.size,species.id).toBeGreaterThan(2)
    expect(animalPose(species.id,0,2,451,15,mode,true)).toEqual(animalPose(species.id,0,2,451,8193,mode,true))
  }
  for(const pet of pets){
    const pose=animalPose(pet.id,0,2,0,810,'settled',false,200)
    expect(pose.frame).toContain('-eat')
    expect(pose.frame in atlas.frames).toBe(true)
  }
})

it('derives flying rewards from the successful state change without modifying either snapshot',()=>{
  const time=100_000
  const game=createGame(time)
  const plot=game.objects.find(object=>object.definition==='plot')!
  plot.plant={crop:'wheat',planted:time-31_000,ready:time-1_000}
  game.xp=49
  const action={type:'harvest',plot:plot.id} as const
  const result=act(game,action,time)
  expect(result.ok).toBe(true)
  const before=JSON.stringify(game)
  const after=JSON.stringify(result.game)
  const visual=actionVisuals(action,game,result.game)
  expect(visual.flights).toEqual(expect.arrayContaining([
    expect.objectContaining({target:'warehouse',amount:2,sprite:'wheat-2'}),
    expect.objectContaining({target:'coins',amount:60}),
    expect.objectContaining({target:'xp',amount:11}),
  ]))
  expect(JSON.stringify(game)).toBe(before)
  expect(JSON.stringify(result.game)).toBe(after)
})
