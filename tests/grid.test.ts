import { expect, it } from 'vitest'
import { adjacentZone, centerZone, footprint, project, unproject, zoneOf } from '../src/game/core/grid'

it('round trips every tile and resolves diagonal diamond boundaries', () => {
  for (let y=0; y<50; y++) for (let x=0; x<50; x++) expect(unproject(project({x,y}))).toEqual({x,y})
  expect(unproject({x:23,y:11})).toEqual({x:0,y:0})
  expect(unproject({x:25,y:13})).toEqual({x:1,y:0})
})
it('maps footprints and orthogonal zones', () => {
  expect(zoneOf({x:24,y:24})).toBe(centerZone)
  expect(footprint({x:24,y:24},3)).toHaveLength(9)
  expect(adjacentZone(12,13)).toBe(true)
  expect(adjacentZone(12,18)).toBe(false)
})
