import type { Game } from '../src/game/core/state'
import { expect, test, type Page } from '@playwright/test'
import { developedFarm, originalFarmId, savedTime, slotInfo, storedFarm, writeSaveRecords } from './fixtures/recoveryFarm'

function progress(game:Game){
  // Startup legitimately refreshes the daily rotation and order board.
  const {lastTime,daily,orders,rng,...farm}=game
  return farm
}

const warning='This farm is open in another tab.'
const button=(page:Page,name:string)=>page.getByRole('button',{name,exact:true})
async function seed(page:Page){
  await page.clock.install({time:savedTime})
  const game=developedFarm()
  await page.goto('/farm-192.png')
  await writeSaveRecords(page,{
    primary:{revision:7,slotId:originalFarmId,game},
    backup:{revision:6,slotId:originalFarmId,game},
    'farm-session':{active:originalFarmId,slots:[slotInfo(game)]},
  })
  await page.goto('/')
  return game
}
async function writable(page:Page,timeout=5_000){
  await expect(page.locator('.map-hud')).toContainText('1,749')
  await button(page,'Settings').click()
  await expect(button(page,'Save Game')).toBeEnabled({timeout})
  await expect(page.getByText(warning)).toHaveCount(0)
  await button(page,'Close panel').click()
}

async function advanceLeaseWithoutWarning(page:Page){
  await expect(page.locator('.map-hud')).toBeVisible()
  await page.clock.runFor(800)
  await expect(page.getByText(warning)).toHaveCount(0)
  await page.clock.fastForward(16_000)
}

test('a single restored document reacquires ownership when pageshow races the pagehide flush',async({page})=>{
  const game=await seed(page)
  await writable(page)
  await page.evaluate(()=>{
    window.dispatchEvent(new PageTransitionEvent('pagehide',{persisted:true}))
    window.dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true}))
  })
  await writable(page)
  const stored=await storedFarm(page)
  expect(stored.index.active).toBe(originalFarmId)
  expect(progress(stored.primary.game)).toEqual(progress(game))
})

for(const native of [true,false]) test(`single-tab refresh and close/reopen preserve the active farm with ${native?'Web Locks':'the IndexedDB lease'}`,async({page,context})=>{
  if(!native) await context.addInitScript(()=>Object.defineProperty(navigator,'locks',{value:undefined}))
  const game=await seed(page)
  await writable(page)
  for(let i=0;i<3;i++){
    await page.reload()
    if(!native) await advanceLeaseWithoutWarning(page)
    await writable(page)
  }
  let active=page
  for(let i=0;i<3;i++){
    await active.close()
    active=await context.newPage()
    await active.goto('/')
    if(!native) await advanceLeaseWithoutWarning(active)
    await writable(active)
  }
  await active.evaluate(()=>{
    Object.defineProperty(document,'hidden',{configurable:true,value:true})
    document.dispatchEvent(new Event('visibilitychange'))
    document.dispatchEvent(new Event('freeze'))
    Object.defineProperty(document,'hidden',{configurable:true,value:false})
    document.dispatchEvent(new Event('resume'))
    document.dispatchEvent(new Event('visibilitychange'))
  })
  await writable(active)
  const stored=await storedFarm(active)
  expect(stored.index.active).toBe(originalFarmId)
  expect(progress(stored.primary.game)).toEqual(progress(game))
})

for(const native of [true,false]) test(`a genuine two-tab conflict transfers safely with ${native?'Web Locks':'the IndexedDB lease'}`,async({page,context})=>{
  await context.addInitScript(native=>{
    if(!native) Object.defineProperty(navigator,'locks',{value:undefined})
    Object.defineProperty(document,'hidden',{value:false})
  },native)
  const game=await seed(page)
  await writable(page)
  const waiting=await context.newPage()
  await waiting.goto('/')
  await expect(waiting.getByText(warning)).toBeVisible()
  await button(waiting,'Play in this tab').click()
  await writable(waiting)
  await expect(page.getByText(warning)).toBeVisible()
  await button(page,'Settings').click()
  await expect(button(page,'Save Game')).toBeDisabled()
  const stored=await storedFarm(waiting)
  expect(stored.index.active).toBe(originalFarmId)
  expect(progress(stored.primary.game)).toEqual(progress(game))
})

test('an abandoned fallback lease expires and a previously suspended writer cannot overwrite the save',async({page,context})=>{
  await context.addInitScript(()=>{
    Object.defineProperty(navigator,'locks',{value:undefined})
    Object.defineProperty(document,'hidden',{value:false})
  })
  const game=await seed(page)
  await button(page,'Settings').click()
  const reader=await context.newPage()
  await reader.goto('/')
  await expect(reader.getByText(warning)).toBeVisible()
  // Model an expired heartbeat while the old document still has its in-memory token.
  await reader.clock.pauseAt(await reader.evaluate(()=>Date.now()+100))
  const {ownership}=await storedFarm(reader)
  expect(ownership.native).toBe(false)
  await writeSaveRecords(reader,{'farm-writer':{...ownership,expires:0}})
  await reader.clock.runFor(800)
  await writable(reader)
  const before=await storedFarm(reader)
  await expect(button(page,'Save Game')).toBeEnabled()
  await button(page,'Save Game').evaluate((element:HTMLButtonElement)=>element.click())
  await expect(button(page,'Save Game')).toBeDisabled()
  const after=await storedFarm(reader)
  expect(after.primary).toEqual(before.primary)
  expect(after.index.active).toBe(originalFarmId)
  expect(progress(after.primary.game)).toEqual(progress(game))
})

test('a stale native ownership record is replaced immediately after the browser releases its Web Lock',async({page})=>{
  const game=await seed(page)
  await writable(page)
  await page.reload()
  await writable(page)
  // A crash can leave its token in IndexedDB even though the browser released the native lock.
  const temporary=await page.context().newPage()
  await page.close()
  await temporary.goto('/farm-192.png')
  await writeSaveRecords(temporary,{'farm-writer':{token:'exited-document',native:true,expires:savedTime+12_000}})
  await temporary.goto('/')
  await writable(temporary)
  expect((await storedFarm(temporary)).primary.game.level).toBe(game.level)
})
