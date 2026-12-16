import { chromium, expect, test, type Page } from '@playwright/test'
import { existsSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { starterSave } from './fixtures/farm'

const button=(page:Page,name:string)=>page.getByRole('button',{name,exact:true})
const settings=(page:Page)=>button(page,'Settings').click()
const close=(page:Page)=>button(page,'Close panel').click()
const coins=(page:Page,n:number)=>expect(page.locator('.map-hud')).toContainText(String(n))

test('migrates a legacy farm and keeps separate slots, imports and active IDs through offline reopening',async({page,context})=>{
  const legacy={...starterSave(Date.now()),coins:725}
  legacy.objects.find(object=>object.id==='starter-mill')!.jobs=[{recipe:'chicken_feed',start:legacy.lastTime,end:legacy.lastTime+30_000}]
  await page.goto('/farm-192.png')
  await page.evaluate(game=>new Promise<void>((resolve,reject)=>{
    const request=indexedDB.open('farm-village',1)
    request.onupgradeneeded=()=>request.result.createObjectStore('snapshots')
    request.onsuccess=()=>{
      const db=request.result
      const transaction=db.transaction('snapshots','readwrite')
      transaction.objectStore('snapshots').put({revision:4,game},'primary')
      transaction.oncomplete=()=>{db.close();resolve()}
      transaction.onerror=()=>reject(transaction.error)
    }
    request.onerror=()=>reject(request.error)
  }),legacy)
  await page.clock.install({time:legacy.lastTime})
  await page.goto('/')
  await coins(page,725)
  await settings(page)
  const farmOne=await page.locator('.farm-details').first().getAttribute('data-save-id')
  await button(page,'New Game').click()
  await expect(page.getByRole('group',{name:'Confirm new game'})).toBeVisible()
  await button(page,'Cancel').click()
  await button(page,'Continue Game').click()
  await coins(page,725)
  await settings(page)
  await button(page,'New Game').click()
  await button(page,'Create farm').click()
  await coins(page,500)
  await settings(page)
  const farmTwo=await page.locator('.farm-details').first().getAttribute('data-save-id')
  expect(farmOne).not.toBe(farmTwo)
  await page.locator('input[type=file]').setInputFiles({name:'new-farm.json',mimeType:'application/json',
    buffer:Buffer.from(JSON.stringify({...starterSave(Date.now()),coins:884}))})
  await button(page,'Replace farm').click()
  await expect(page.getByText('Save restored.',{exact:true})).toBeVisible()
  const [exported]=await Promise.all([page.waitForEvent('download'),button(page,'Export save').click()])
  const payload=JSON.parse(await readFile((await exported.path())!,'utf-8'))
  expect(payload).toMatchObject({coins:884,schemaVersion:1})
  await expect(page.locator('.farm-details').first()).toHaveAttribute('data-save-id',farmTwo!)
  await coins(page,884)
  await page.waitForFunction(()=>!!navigator.serviceWorker.controller)
  await context.setOffline(true)
  await page.clock.fastForward(35_000)
  await page.reload()
  await coins(page,884)
  await settings(page)
  await button(page,'Load Game').click()
  await button(page,'Load Farm 1').click()
  await coins(page,725)
  const mill=page.locator('[data-building="starter-mill"]')
  await mill.click()
  await button(page,'Collect').click()
  await close(page)
  await settings(page)
  await button(page,'Save Game').click()
  await expect(page.getByText('Game saved.',{exact:true})).toBeVisible()
  await page.reload()
  await coins(page,725)
  await mill.click()
  await expect(button(page,'Collect')).toHaveCount(0)
  await close(page)
  await settings(page)
  await expect(page.locator('.farm-details').first()).toHaveAttribute('data-save-id',farmOne!)
  await button(page,'Load Game').click()
  await button(page,'Load Farm 2').click()
  await coins(page,884)
  const reopened=await context.newPage()
  await page.close()
  await reopened.goto('/')
  await coins(reopened,884)
  await settings(reopened)
  await expect(reopened.locator('.farm-details').first()).toHaveAttribute('data-save-id',farmTwo!)
})

test('keeps the settings footer in view through scrolling and scale changes in both languages',async({page},info)=>{
  test.setTimeout(55_000)
  await page.goto('/')
  await settings(page)
  const body=page.locator('.sheet-body')
  const footer=page.locator('.sheet-footer')
  const capture=async(name:string)=>page.screenshot({path:info.outputPath(name+'.png'),animations:'disabled'})
  for(const [index,[width,height]] of [[568,320],[640,360],[844,390],[932,430]].entries()){
    await page.setViewportSize({width,height})
    for(const size of ['min','default','max'] as const){
      await button(page,'Reset to Default').click()
      if(size!=='default'){
        for(const key of ['Overall UI Scale','Control Button Size','Text Size','Product Bubble Size']){
          await page.getByRole('slider',{name:key}).press(size==='min'?'Home':'End')
        }
      }
      await body.evaluate(el=>{el.scrollTop=el.scrollHeight})
      const box=(await footer.boundingBox())!
      expect(box.y+box.height).toBeLessThanOrEqual(height)
      await expect(button(page,'Save Game')).toBeInViewport()
      await expect(button(page,'Close panel')).toBeInViewport()
      await body.evaluate(el=>{el.scrollTop=0})
      await expect(button(page,'Check for Updates')).toBeInViewport({ratio:.95})
      if(size==='max') await capture('settings-'+width)
    }
    if(index===0){
      await button(page,'Load Game').click()
      await page.getByRole('group',{name:'Choose a farm'}).scrollIntoViewIfNeeded()
      await capture('load-568')
      await button(page,'New Game').click()
      await page.getByRole('group',{name:'Confirm new game'}).scrollIntoViewIfNeeded()
      await capture('new-568')
      await button(page,'Cancel').click()
    }
  }
  await close(page)
  await button(page,'Switch language').click()
  await button(page,'การตั้งค่า').click()
  await expect(button(page,'บันทึกเกม')).toBeInViewport()
  await capture('settings-th')
})


test('reopens the active slot in a new browser process using the same local profile',async({},info)=>{
  const executablePath=process.env.CHROMIUM_PATH||(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined)
  const launch=()=>chromium.launchPersistentContext(info.outputPath('local-profile'),{
    executablePath,viewport:{width:844,height:390},args:['--no-sandbox','--enable-unsafe-swiftshader'],
  })
  const first=await launch()
  let active:string|null=null
  try{
    const page=first.pages()[0]
    await page.goto('http://localhost:4173/')
    await settings(page)
    await button(page,'New Game').click()
    await button(page,'Create farm').click()
    await button(page,'Warehouse').click()
    await button(page,'Sell Wheat').click()
    await coins(page,523)
    await close(page)
    await settings(page)
    await expect(page.locator('.farm-details').first()).toContainText('Farm 2')
    active=await page.locator('.farm-details').first().getAttribute('data-save-id')
    await button(page,'Save Game').click()
    await expect(page.getByText('Game saved.',{exact:true})).toBeVisible()
    await page.waitForFunction(()=>!!navigator.serviceWorker.controller)
  }finally{await first.close()}
  const second=await launch()
  try{
    await second.setOffline(true)
    const page=second.pages()[0]
    await page.goto('http://localhost:4173/')
    await coins(page,523)
    await settings(page)
    await expect(page.locator('.farm-details').first()).toHaveAttribute('data-save-id',active!)
  }finally{await second.close()}
})
