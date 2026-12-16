import { expect, test } from '@playwright/test'
import { climateReady } from '../src/game/core/climate'
import { starterSave } from './fixtures/farm'
import { developedFarm, originalFarmId, savedTime, slotInfo, storedFarm, writeSaveRecords } from './fixtures/recoveryFarm'

test('loads a valid 12-hour calendar crop after the season duration change',async({page})=>{
  const game=developedFarm(true)
  const plant=game.objects.find(object=>object.plant)!.plant!
  expect(plant.ready).not.toBe(climateReady(plant.planted,30_000,'crop'))
  await page.clock.install({time:savedTime})
  await page.goto('/farm-192.png')
  await writeSaveRecords(page,{primary:{revision:7,game},backup:{revision:6,game:starterSave(savedTime)},'farm-session':{active:originalFarmId,slots:[slotInfo(game)]}})
  await page.goto('/')
  await expect(page.locator('.map-hud')).toContainText('1,749')
  await expect(page.getByRole('button',{name:'Settings',exact:true})).toBeVisible()
  const stored=await storedFarm(page)
  expect(stored.primary.game.objects.find((object:{plant?:unknown})=>object.plant).plant).toEqual(plant)
  expect(stored.index.active).toBe(originalFarmId)
})

test('does not create a default farm over an orphaned archive; recovers the selected copy',async({page})=>{
  const game=developedFarm()
  await page.clock.install({time:savedTime})
  await page.goto('/farm-192.png')
  const key='farm-slot:'+originalFarmId
  await writeSaveRecords(page,{[key]:{primary:{revision:12,game}}})
  await page.goto('/')
  await expect(page.getByRole('heading',{name:'Farm save recovery'})).toBeVisible()
  await expect(page.getByText('Level 8 · 1,749 coins')).toBeVisible()
  expect((await storedFarm(page)).primary).toBeUndefined()
  await page.getByRole('button',{name:'Choose save'}).click()
  await page.getByRole('button',{name:'Recover Save',exact:true}).click()
  await expect(page.locator('.map-hud')).toContainText('1,749')
  expect((await storedFarm(page)).keys).toContain(key)
})

test('verifies update identity before exposing gameplay and restores the exact missing slot',async({page})=>{
  const game=developedFarm()
  const copy={slot:slotInfo(game),primary:{revision:14,slotId:originalFarmId,game}}
  await page.clock.install({time:savedTime})
  await page.goto('/farm-192.png')
  await writeSaveRecords(page,{
    primary:{revision:15,game:{schemaVersion:999,level:8}},
    'farm-session':{active:originalFarmId,slots:[slotInfo(game)]},
    'farm-preserved:update:fixture':copy,
  })
  await page.evaluate(save=>sessionStorage.setItem('farm-village/update',JSON.stringify({build:'not-the-running-build',save})),originalFarmId)
  await page.goto('/')
  await expect(page.getByRole('heading',{name:'Farm save recovery'})).toBeVisible()
  await expect(page.locator('canvas')).toHaveCount(0)
  expect((await storedFarm(page)).primary.game).toEqual({schemaVersion:999,level:8})
  await page.getByRole('button',{name:'Choose save'}).click()
  await page.getByRole('button',{name:'Recover Save',exact:true}).click()
  await expect(page.locator('.map-hud')).toContainText('1,749')
  const restored=await storedFarm(page)
  expect(restored.index.active).toBe(originalFarmId)
  expect(restored.primary.game).toEqual(game)
  expect(restored.checkpoints).toContainEqual(copy)
  expect(restored.keys.filter((key:unknown)=>String(key).startsWith('farm-preserved:'))).toHaveLength(2)
})

test('creates a starter farm only after explicit confirmation',async({page})=>{
  await page.goto('/')
  await expect(page.getByRole('heading',{name:'Farm save recovery'})).toBeVisible()
  await page.getByRole('button',{name:'New Game',exact:true}).click()
  expect((await storedFarm(page)).primary).toBeUndefined()
  await page.getByRole('button',{name:'Create farm',exact:true}).click()
  await expect(page.locator('.map-hud')).toContainText('500')
  expect((await storedFarm(page)).primary.game.level).toBe(1)
})

test('keeps a fallback Level 1 slot separate from the original on receipt mismatch',async({page})=>{
  const game=developedFarm()
  const fallback={...slotInfo(starterSave(savedTime)),id:'other-farm',name:'Other farm'}
  await page.clock.install({time:savedTime})
  await page.goto('/farm-192.png')
  await writeSaveRecords(page,{
    primary:{revision:2,slotId:fallback.id,game:starterSave(savedTime)},
    'farm-session':{active:fallback.id,slots:[fallback,slotInfo(game)]},
    ['farm-slot:'+originalFarmId]:{slot:slotInfo(game),primary:{revision:9,slotId:originalFarmId,game}},
  })
  await page.evaluate(save=>sessionStorage.setItem('farm-village/update',JSON.stringify({build:'old-build',save})),originalFarmId)
  await page.goto('/')
  await expect(page.getByRole('heading',{name:'Farm save recovery'})).toBeVisible()
  await expect(page.locator('canvas')).toHaveCount(0)
  await page.getByRole('button',{name:'Retry loading'}).click()
  await expect(page.getByRole('heading',{name:'Farm save recovery'})).toBeVisible()
  await page.locator('.save-slot').filter({hasText:'1,749'}).getByRole('button',{name:'Choose save'}).click()
  await page.getByRole('button',{name:'Recover Save',exact:true}).click()
  await expect(page.locator('.map-hud')).toContainText('1,749')
  const restored=await storedFarm(page)
  expect(restored.index.active).toBe(originalFarmId)
  expect(restored.keys).toContain('farm-slot:other-farm')
})

test('restores an unambiguous checkpoint after the primary and its index go missing',async({page})=>{
  const game=developedFarm()
  await page.clock.install({time:savedTime})
  await page.goto('/farm-192.png')
  await writeSaveRecords(page,{'farm-preserved:update:fixture':{
    slot:slotInfo(game),primary:{revision:8,slotId:originalFarmId,game},
  }})
  await page.evaluate(save=>sessionStorage.setItem('farm-village/update',JSON.stringify({build:'old-build',save})),originalFarmId)
  await page.goto('/')
  await expect(page.locator('.map-hud')).toContainText('1,749')
  expect((await storedFarm(page)).index.active).toBe(originalFarmId)
})

test('a waiting reader recovers non-default progress after the writer closes',async({page,context})=>{
  const game=developedFarm()
  await page.clock.install({time:savedTime})
  await page.goto('/farm-192.png')
  await writeSaveRecords(page,{primary:{revision:7,game},'farm-session':{active:originalFarmId,slots:[slotInfo(game)]}})
  await page.goto('/')
  await expect(page.locator('.map-hud')).toContainText('1,749')
  const reader=await context.newPage()
  await reader.clock.install({time:savedTime})
  await reader.goto('/')
  await expect(reader.getByText('This farm is open in another tab.')).toBeVisible()
  await page.close()
  await expect(reader.getByText('This farm is open in another tab.')).toHaveCount(0)
  await reader.getByRole('button',{name:'Settings',exact:true}).click()
  await expect(reader.getByRole('button',{name:'Save Game',exact:true})).toBeEnabled()
  expect((await storedFarm(reader)).primary.game.level).toBe(8)
})

test('an older Level 1 backup cannot silently replace the known Level 8 farm',async({page})=>{
  const game=developedFarm()
  await page.goto('/farm-192.png')
  await writeSaveRecords(page,{
    primary:{revision:7,game:{schemaVersion:1,level:8,coins:-1}},
    backup:{revision:3,game:starterSave(savedTime)},
    'farm-session':{active:originalFarmId,slots:[slotInfo(game)]},
  })
  await page.goto('/')
  await expect(page.getByRole('heading',{name:'Farm save recovery'})).toBeVisible()
  await expect(page.locator('canvas')).toHaveCount(0)
  await expect(page.getByText('Level 1 · 500 coins')).toBeVisible()
  expect((await storedFarm(page)).primary.game.coins).toBe(-1)
})

test('offers the original farm after an older build has already promoted a Level 1 fallback',async({page})=>{
  const original=developedFarm(true)
  const fallback=starterSave(savedTime)
  await page.clock.install({time:savedTime})
  await page.goto('/farm-192.png')
  await writeSaveRecords(page,{
    primary:{revision:8,game:fallback},
    recovery:{revision:7,game:original},
    'farm-session':{active:originalFarmId,slots:[slotInfo(fallback)]},
  })
  await page.goto('/')
  await expect(page.getByRole('heading',{name:'Farm save recovery'})).toBeVisible()
  await page.locator('.save-slot').filter({hasText:'1,749'}).getByRole('button',{name:'Choose save'}).click()
  await page.getByRole('button',{name:'Recover Save',exact:true}).click()
  await expect(page.locator('.map-hud')).toContainText('1,749')
  const recovered=await storedFarm(page)
  expect(recovered.index.active).toBe(originalFarmId)
  expect(recovered.primary.game.level).toBe(8)
})
