import { describe, expect, it } from 'vitest'
import { existsSync, readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { buildings, crops, goods, validateCatalogue } from '../src/data/catalogue'
import assets from '../public/assets/assets-manifest.json'
import atlas from '../public/assets/scene-atlas.json'

describe('catalogue', () => {
  it('has valid IDs, unlock dependencies and recipe inputs', () => {
    expect(validateCatalogue).not.toThrow()
    expect(crops.slice(0, 3).map(crop => crop.id)).toEqual(['wheat', 'corn', 'carrot'])
  })
  it('packs world textures into one padded sprite sheet',()=>{
    const frames:Record<string,{x:number;y:number;w:number;h:number}>=atlas.frames
    for(const row of buildings) expect(frames[row.sprite],row.id).toBeDefined()
    for(const crop of crops) for(let stage=0;stage<3;stage++) expect(frames[crop.id+'-'+stage]).toBeDefined()
    for(const frame of Object.values(frames)){
      expect(frame.x).toBeGreaterThanOrEqual(2)
      expect(frame.y).toBeGreaterThanOrEqual(2)
      expect(frame.x+frame.w+2).toBeLessThanOrEqual(atlas.size)
      expect(frame.y+frame.h+2).toBeLessThanOrEqual(atlas.size)
    }
  })
  it('maps all visible buildings and goods to checked local sprite files', () => {
    const declared: Record<string, { path: string; sha256: string }> = assets
    for (const row of [...buildings, ...goods]) expect(declared[row.sprite], row.id).toBeDefined()
    for (const asset of Object.values(declared)) {
      const path = 'public' + asset.path
      expect(existsSync(path), path).toBe(true)
      expect(createHash('sha256').update(readFileSync(path)).digest('hex')).toBe(asset.sha256)
    }
  })
})
