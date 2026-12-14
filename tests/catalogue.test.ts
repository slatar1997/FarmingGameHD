import { describe, expect, it } from 'vitest'
import { existsSync, readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { buildings, crops, goods, validateCatalogue } from '../src/data/catalogue'
import assets from '../public/assets/assets-manifest.json'

describe('catalogue', () => {
  it('has valid IDs, unlock dependencies and recipe inputs', () => {
    expect(validateCatalogue).not.toThrow()
    expect(crops.slice(0, 3).map(crop => crop.id)).toEqual(['wheat', 'corn', 'carrot'])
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
