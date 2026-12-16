import { expect, test, type Page } from '@playwright/test'
import { developedFarm, originalFarmId, savedTime, slotInfo, storedFarm, writeSaveRecords } from './fixtures/recoveryFarm'

const interval=300_000
const button=(page:Page,name:string)=>page.getByRole('button',{name,exact:true})

async function openFarm(page:Page){
  const game=developedFarm()
  await page.clock.install({time:savedTime})
  await page.clock.pauseAt(savedTime+1_000)
  await page.goto('/farm-192.png')
  await writeSaveRecords(page,{
    primary:{revision:10,slotId:originalFarmId,game},
    'farm-session':{active:originalFarmId,slots:[slotInfo(game)]},
  })
  await page.goto('/')
  await expect(page.locator('.map-hud')).toContainText('1,749')
}

test('saves at five minutes, rotates three backups offline, and keeps manual save and refresh working',async({page,context})=>{
  await openFarm(page)
  await page.waitForFunction(()=>!!navigator.serviceWorker.controller)
  await page.clock.fastForward(interval-1)
  expect((await storedFarm(page)).primary.revision).toBe(10)
  await page.clock.fastForward(1)
  await expect(page.getByText('Farm autosaved.')).toBeVisible()
  expect((await storedFarm(page)).primary.revision).toBe(11)
  await context.setOffline(true)
  for(const revision of [12,13,14]){
    await page.clock.fastForward(interval)
    await expect.poll(async()=>(await storedFarm(page)).primary.revision).toBe(revision)
  }
  const saved=await storedFarm(page)
  expect(saved.autosaves.map(copy=>copy.primary.revision)).toEqual([12,13,14])
  expect(saved.autosaves.every(copy=>copy.slot.id===originalFarmId&&copy.primary.game.level===8)).toBe(true)
  await button(page,'Settings').click()
  await expect(page.getByText('Last successful save')).toBeVisible()
  await expect(page.locator('.farm-details time')).toHaveAttribute('datetime',new Date(saved.index.slots[0].savedAt).toISOString())
  await button(page,'Save Game').click()
  await expect(page.getByText('Game saved.')).toBeVisible()
  expect((await storedFarm(page)).primary.revision).toBe(15)
  await page.clock.fastForward(interval)
  await expect.poll(async()=>(await storedFarm(page)).primary.revision).toBe(16)
  await page.reload()
  await expect(page.locator('.map-hud')).toContainText('1,749')
  const reopened=await storedFarm(page)
  expect(reopened.index.active).toBe(originalFarmId)
  expect(reopened.primary.game.level).toBe(8)
  expect(reopened.autosaves).toHaveLength(3)
})

test('a failed autosave keeps the durable farm and all backups, and a verified copy can be recovered',async({page})=>{
  await page.addInitScript(()=>{
    const put=IDBObjectStore.prototype.put
    let blocked=false
    window.addEventListener('block-autosave',()=>{blocked=true})
    window.addEventListener('allow-autosave',()=>{blocked=false})
    IDBObjectStore.prototype.put=function(value:unknown,key?:IDBValidKey){
      if(!blocked||key!=='primary') return put.call(this,value,key)
      const request=put.call(this,value,key)
      this.transaction.abort()
      return request
    }
  })
  await openFarm(page)
  for(const revision of [11,12,13]){
    await page.clock.fastForward(interval)
    await expect.poll(async()=>(await storedFarm(page)).primary.revision).toBe(revision)
  }
  await page.evaluate(()=>window.dispatchEvent(new Event('block-autosave')))
  await page.clock.fastForward(interval)
  await expect(page.getByText('Autosave failed. Your previous save was kept.')).toBeVisible()
  const failed=await storedFarm(page)
  expect(failed.primary.revision).toBe(13)
  expect(failed.autosaves.map(copy=>copy.primary.revision)).toEqual([11,12,13])
  await page.evaluate(()=>window.dispatchEvent(new Event('allow-autosave')))
  await page.clock.fastForward(interval)
  await expect(page.getByText('Farm autosaved.')).toBeVisible()
  expect((await storedFarm(page)).primary.revision).toBe(14)
  await writeSaveRecords(page,{primary:{revision:15,slotId:originalFarmId,game:{schemaVersion:999}},backup:{revision:14,game:{schemaVersion:999}}})
  await page.reload()
  await expect(page.getByRole('heading',{name:'Farm save recovery'})).toBeVisible()
  const copy=page.locator('.save-slot').filter({hasText:'Autosave backup'}).first()
  await expect(copy).toContainText('Level 8')
  await copy.getByRole('button',{name:'Choose save'}).click()
  await button(page,'Recover Save').click()
  await expect(page.locator('.map-hud')).toContainText('1,749')
  expect((await storedFarm(page)).index.active).toBe(originalFarmId)
})

test('saves on backgrounding, keeps a waiting reader from autosaving and flushes before a slot switch',async({page,context})=>{
  await openFarm(page)
  // Opening a second page may hide the owner; isolate the reader's timer from that lifecycle save.
  await page.evaluate(()=>Object.defineProperty(document,'hidden',{configurable:true,value:false}))
  const other=await context.newPage()
  await other.addInitScript(()=>{
    const put=IDBObjectStore.prototype.put
    IDBObjectStore.prototype.put=function(value:unknown,key?:IDBValidKey){
      if(this.name==='snapshots') document.documentElement.dataset.readerWrote='true'
      return put.call(this,value,key)
    }
  })
  await other.goto('/')
  await expect(other.locator('.map-hud')).toBeVisible()
  await other.clock.runFor(500)
  await expect(other.getByText('This farm is open in another tab.')).toBeVisible()
  // Playwright advances the shared browser clock, so observe writes from the reader itself.
  await other.clock.fastForward(interval*2)
  await expect(other.getByText('This farm is open in another tab.')).toBeVisible()
  expect(await other.locator('html').getAttribute('data-reader-wrote')).toBeNull()
  await other.close()
  await button(page,'Warehouse').click()
  await button(page,'Sell Wheat').click()
  const updatedCoins=await button(page,'Market').getAttribute('aria-description')
  expect(updatedCoins).not.toBe('1,749 coins')
  const beforeBackground=await storedFarm(page)
  expect(beforeBackground.primary.game.coins).toBe(1749)
  await page.evaluate(()=>{
    Object.defineProperty(document,'hidden',{configurable:true,value:true})
    document.dispatchEvent(new Event('visibilitychange'))
  })
  await expect.poll(async()=>(await storedFarm(page)).primary.revision).toBe(beforeBackground.primary.revision+1)
  await page.reload()
  await expect(button(page,'Market')).toHaveAttribute('aria-description',updatedCoins!)
  await button(page,'Warehouse').click()
  await button(page,'Sell Wheat').click()
  const coinsBeforeSwitch=await button(page,'Market').getAttribute('aria-description')
  await button(page,'Close panel').click()
  await button(page,'Settings').click()
  await button(page,'New Game').click()
  await button(page,'Create farm').click()
  await expect(page.locator('.map-hud')).toContainText('500')
  const secondId=(await storedFarm(page)).index.active
  await page.clock.fastForward(interval)
  await expect.poll(async()=>(await storedFarm(page)).autosaves.filter(copy=>copy.slot.id===secondId).length).toBe(1)
  await button(page,'Settings').click()
  await button(page,'Load Game').click()
  await button(page,'Load Orchard Farm').click()
  await expect(button(page,'Market')).toHaveAttribute('aria-description',coinsBeforeSwitch!)
  const copies=(await storedFarm(page)).autosaves
  expect(copies.some(copy=>copy.slot.id===originalFarmId&&copy.primary.game.level===8)).toBe(true)
  expect(copies.some(copy=>copy.slot.id===secondId&&copy.primary.game.level===1)).toBe(true)
})
