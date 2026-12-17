import { expect, test } from 'vitest'
import { AdaptiveQuality, renderQuality } from '../src/game/renderer/quality'

test('auto quality changes only after sustained frame stalls or recovery',()=>{
  const auto=new AdaptiveQuality()
  auto.sample(80)
  expect(auto.tier).toBe('medium')
  for(let i=0;i<45;i++) auto.sample(35)
  expect(auto.tier).toBe('low')
  for(let i=0;i<240;i++) auto.sample(17)
  expect(auto.tier).toBe('low')
  for(let i=0;i<45;i++) auto.sample(17)
  expect(auto.tier).toBe('medium')
  auto.sample(2000)
  for(let i=0;i<250;i++) auto.sample(16)
  expect(auto.tier).toBe('medium')
  for(let i=0;i<40;i++) auto.sample(16)
  expect(auto.tier).toBe('high')
  expect(Object.values(renderQuality).map(mode=>mode.fps)).toEqual([30,45,60])
})
