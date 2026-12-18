import { expect, test, type Page } from '@playwright/test'
import { climateEpoch } from '../src/game/core/climate'
import { project } from '../src/game/core/grid'
import { starterSave } from './fixtures/farm'
import { originalFarmId, slotInfo, storedFarm, writeSaveRecords } from './fixtures/recoveryFarm'

test.use({hasTouch:true,isMobile:true})
const button=(page:Page,name:string)=>page.getByRole('button',{name,exact:true})
const upgrade=(page:Page)=>page.locator('.building-upgrade')
const bubble=(page:Page,id:string)=>page.locator(`[data-farm-action="collect"][data-farm-target="${id}"]`)
const close=(page:Page)=>button(page,'Close panel').click()
const saved=climateEpoch+2_000
const output='test-results/building-upgrades'

for(const renderer of ['webgl','canvas2d'] as const) test(`upgrades a building and swipe-harvests saved timber on ${renderer}`,async({page,context})=>{
  const compact=renderer==='canvas2d'
  const width=compact?568:932,height=compact?320:430
  await page.setViewportSize({width,height})
  await page.clock.install({time:saved})
  await page.addInitScript(fallback=>{
    localStorage.setItem('farm-village/preferences',JSON.stringify({
      lang:'en',tutorialStep:5,weather:false,dayNight:false,reduced:true,missionNotices:false,questNotices:false,achievementNotices:false
    }))
    if(fallback){
      const original=HTMLCanvasElement.prototype.getContext
      HTMLCanvasElement.prototype.getContext=function(this:HTMLCanvasElement,kind:string,...args:unknown[]){
        if(kind.startsWith('webgl')) return null
        return Reflect.apply(original,this,[kind,...args])
      } as typeof original
    }
  },compact)
  const purchasedQueueSlots=compact?3:0
  const game=starterSave(saved)
  game.objects.find(object=>object.id==='starter-mill')!.queueTier=purchasedQueueSlots
  game.level=30
  game.coins=50_000
  game.stock.wood=80
  game.objects.push({id:'earlier-timber',definition:'timber_poplar',x:28,y:26,jobs:[],queueTier:0,timberPlanted:saved,ready:saved+900_000})
  await page.goto('/farm-192.png')
  await writeSaveRecords(page,{primary:{revision:10,slotId:originalFarmId,game},'farm-session':{active:originalFarmId,slots:[slotInfo(game)]}})
  await page.goto('/')
  await expect(page.locator('canvas')).toHaveAttribute('data-renderer',renderer)
  await button(page,'Inspect Feed mill · Idle').tap()
  await upgrade(page).locator('summary').tap()
  await expect(upgrade(page)).toContainText('−5% production time')
  await expect(upgrade(page)).toContainText((4+purchasedQueueSlots)+' queue slots')
  await page.screenshot({path:`${output}/${renderer}-upgrade-preview.png`})
  for(let level=2;level<=5;level++){
    await upgrade(page).getByRole('button',{name:'Upgrade to Lv. '+level,exact:true}).tap()
    const confirm=upgrade(page).getByRole('button',{name:'Confirm',exact:true})
    if(await confirm.count()) await confirm.tap()
    await expect(upgrade(page).locator('summary')).toContainText('Lv. '+level)
    await expect(page.locator('.queue-header strong')).toHaveText('0/'+(2*level+purchasedQueueSlots))
  }
  await expect(upgrade(page).getByText('Maximum level')).toBeVisible()
  await expect(page.locator('.queue-slots span')).toHaveCount(10+purchasedQueueSlots)
  expect(await page.locator('.queue-header').evaluate(queue=>queue.scrollWidth<=queue.clientWidth)).toBe(true)
  await page.screenshot({path:`${output}/${renderer}-fully-upgraded.png`})
  await close(page)
  await page.screenshot({path:`${output}/${renderer}-upgraded-farm.png`})
  await button(page,'Market').tap()
  await button(page,'Buy Wood').tap()
  await page.getByText('Timber saplings',{exact:true}).tap()
  await button(page,'Buy Poplar').tap()
  await button(page,'Plant sapling').tap()
  const tile=(x:number,y:number)=>{
    const p=project({x,y}),center=project({x:24.5,y:24.5})
    const zoom=Math.max(.45,Math.min(1.2,width/890,height/610))
    return {x:width/2+(p.x-center.x)*zoom,y:height/2+(p.y-center.y)*zoom}
  }
  const at=tile(27,27)
  await page.touchscreen.tap(at.x,at.y)
  await button(page,'Confirm').tap()
  await expect(page.locator('.notice')).toContainText('Placed')
  await button(page,'Warehouse').tap()
  await button(page,'Material Storage').tap()
  await expect(page.locator('.sheet .capacity')).toContainText('61 / 100')
  await upgradeStorage(page)
  await expect(page.locator('.sheet .capacity')).toContainText('61 / 200')
  await close(page)
  await page.waitForFunction(()=>!!navigator.serviceWorker.controller)
  await save(page)
  await context.setOffline(true)
  await page.clock.setSystemTime(saved+1_200_000)
  await page.reload()
  const left=bubble(page,'earlier-timber'), right=bubble(page,'object-1')
  await expect(left).toBeVisible()
  await expect(right).toBeVisible()
  await expect(right).toHaveAccessibleDescription('Wood ×3')
  await button(page,'Dismiss summary').click()
  await page.screenshot({path:`${output}/${renderer}-timber-bubbles.png`})
  const [a,b]=await Promise.all([left.boundingBox(),right.boundingBox()])
  const finger=await context.newCDPSession(page)
  const center=(box:NonNullable<typeof a>)=>({x:box.x+box.width/2,y:box.y+box.height/2,id:1})
  await finger.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[center(a!)]})
  await finger.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[center(b!)]})
  await finger.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
  await expect(left).toHaveCount(0)
  await expect(right).toHaveCount(0)
  await page.clock.runFor(400)
  await button(page,'Warehouse').click()
  await expect(page.locator('.sheet .capacity')).toContainText('14 / 80')
  await button(page,'Material Storage').click()
  await expect(page.locator('.sheet .capacity')).toContainText('67 / 200')
  await close(page)
  await save(page)
  const persisted=await storedFarm(page)
  expect(persisted.primary.game.stock.wood).toBe(67)
  expect(persisted.primary.game.objects.find((row:{id:string})=>row.id==='starter-mill').level).toBe(5)
  await button(page,'Switch language').click()
  await button(page,'โกดัง').click()
  await button(page,'คลังวัสดุ').click()
  await expect(page.locator('.sheet .capacity')).toContainText('67 / 200')
  await page.screenshot({path:`${output}/${renderer}-materials-th.png`})
})

async function upgradeStorage(page:Page){
  const up=page.locator('.warehouse-upgrade')
  await up.getByRole('button',{name:'Upgrade',exact:true}).tap()
  await up.getByRole('button',{name:'Confirm',exact:true}).tap()
}


async function save(page:Page){
  await button(page,'Settings').click()
  await button(page,'Save Game').click()
  await expect(page.getByText('Game saved.',{exact:true})).toBeVisible()
  await close(page)
}
