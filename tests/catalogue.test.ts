import { describe, expect, it } from 'vitest'
import { existsSync, readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { animals, buildings, crops, goodIndex, goods, orchards, pets, validateCatalogue } from '../src/data/catalogue'
import assets from '../public/assets/assets-manifest.json'
import atlas from '../public/assets/scene-atlas.json'

describe('catalogue', () => {
  it('has valid IDs, unlock dependencies and recipe inputs', () => {
    expect(validateCatalogue).not.toThrow()
    expect(crops.slice(0, 3).map(crop => crop.id)).toEqual(['wheat', 'corn', 'carrot'])
  })
  it('packs world textures into one padded sprite sheet',()=>{
    const frames:Record<string,{x:number;y:number;w:number;h:number;anchor:number[]}>=atlas.frames
    for(const row of buildings) expect(frames[row.sprite],row.id).toBeDefined()
    for(const crop of crops) for(let stage=0;stage<3;stage++) expect(frames[crop.id+'-'+stage]).toBeDefined()
    for(const orchard of orchards) expect(frames[orchard.building+'-ripe'],orchard.id).toBeDefined()
    for(const species of [...animals,...pets].filter(row=>row.id!=='chicken')){
      for(let pose=0;pose<3;pose++){
        expect(frames[species.id+'-'+pose]).toBeDefined()
        expect(frames[species.id+'-'+pose+'-left']).toBeDefined()
      }
    }
    for(const row of buildings.filter(row=>row.kind==='shelter'||row.kind==='pet_shelter')) expect(frames[row.sprite+'-front']).toBeDefined()
    for(let mask=0;mask<16;mask++){
      expect(frames['dirt-road-'+mask]).toBeDefined()
      expect(frames['clay-road-'+mask]).toBeDefined()
    }
    expect(frames['wheat-2-breeze']).toBeDefined()
    expect(createHash('sha256').update(readFileSync('public'+atlas.path)).digest('hex')).toBe(atlas.sha256)
    const packed=Object.values(frames)
    for(const [index,frame] of packed.entries()){
      expect(packed.slice(index+1).some(other=>
        frame.x-2<other.x+other.w+2 && frame.x+frame.w+2>other.x-2 &&
        frame.y-2<other.y+other.h+2 && frame.y+frame.h+2>other.y-2)).toBe(false)
      expect(frame.x).toBeGreaterThanOrEqual(2)
      expect(frame.y).toBeGreaterThanOrEqual(2)
      expect(frame.x+frame.w+2).toBeLessThanOrEqual(atlas.size)
      expect(frame.y+frame.h+2).toBeLessThanOrEqual(atlas.size)
    }
  })
  it('uses distinct inventory icons for all harvested crops and orchard fruit',()=>{
    const declared:Record<string,{sha256:string;atlasOnly?:boolean}>=assets
    const harvestIds=[...crops,...orchards].map(item=>item.id)
    const images=new Set<string>()
    for(const id of harvestIds){
      const icon=goodIndex[id].sprite
      expect(icon,id).toBe(id)
      expect(declared[icon].atlasOnly,id).not.toBe(true)
      images.add(declared[icon].sha256)
    }
    expect(images.size).toBe(harvestIds.length)
  })
  it('maps all visible buildings and goods to checked local sprite files', () => {
    const declared: Record<string, { path: string; sha256: string; atlasOnly?:boolean }> = assets
    for (const row of [...buildings, ...goods]){
      expect(declared[row.sprite],row.id).toBeDefined()
      expect(declared[row.sprite].atlasOnly,row.id).not.toBe(true)
    }
    for (const asset of Object.values(declared)) {
      const path = 'public' + asset.path
      expect(existsSync(path), path).toBe(true)
      expect(createHash('sha256').update(readFileSync(path)).digest('hex')).toBe(asset.sha256)
    }
  })
})
