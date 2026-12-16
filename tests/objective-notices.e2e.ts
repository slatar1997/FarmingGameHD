import { existsSync } from 'node:fs'
import { chromium, expect, test, type BrowserContext, type Page } from '@playwright/test'
import { developedFarm, originalFarmId, savedTime, slotInfo, storedFarm, writeSaveRecords } from './fixtures/recoveryFarm'
import { project } from '../src/game/core/grid'

test.use({hasTouch:true,isMobile:true})
const button=(page:Page,name:string)=>page.getByRole('button',{name,exact:true})
const day=new Date(savedTime)
const date=[day.getFullYear(),day.getMonth()+1,day.getDate()].map(n=>String(n).padStart(2,'0')).join('-')

function readyCrops(game:ReturnType<typeof developedFarm>){
  for(const id of ['plot-1','plot-2']){
    game.objects.find(item=>item.id===id)!.plant={crop:'wheat',planted:savedTime-30_000,ready:savedTime}
  }
}

async function openFarm(page:Page,game:ReturnType<typeof developedFarm>,preferences={}){
  await page.setViewportSize({width:568,height:320})
  await page.clock.install({time:savedTime})
  await page.goto('/farm-192.png')
  await writeSaveRecords(page,{
    primary:{revision:10,slotId:originalFarmId,game},
    'farm-session':{active:originalFarmId,slots:[slotInfo(game)]},
  })
  await page.evaluate(value=>localStorage.setItem('farm-village/preferences',JSON.stringify({quality:'low',autoFullscreen:false,tutorialStep:5,...value})),preferences)
  await page.goto('/')
  await expect(page.locator('canvas')).toBeVisible()
}

async function finger(page:Page,context:BrowserContext){
  const rect=(await page.locator('canvas').boundingBox())!
  const zoom=Math.max(.45,Math.min(1.2,rect.width/890,rect.height/610))
  const center=project({x:24.5,y:24.5})
  const touch=await context.newCDPSession(page)
  const tile=(x:number,y:number)=>{
    const at=project({x,y})
    return {id:1,x:rect.x+rect.width/2+(at.x-center.x)*zoom,y:rect.y+rect.height/2+(at.y-center.y)*zoom}
  }
  return {tile,start:(point:ReturnType<typeof tile>)=>touch.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[point]}),
    move:(point:ReturnType<typeof tile>)=>touch.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[point]}),
    end:()=>touch.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})}
}

test('queues simultaneous harvest rewards until the swipe ends and durably claims while offline',async({page,context},info)=>{
  const game=developedFarm()
  readyCrops(game)
  game.stats={harvested:4}
  game.daily={date,tasks:['harvested','planted','sold'],baseline:{harvested:2},claimed:[]}
  game.quests=[{revision:9,availableAt:savedTime,goal:{kind:'harvested',baseline:2,level:8}},
    {revision:1,availableAt:savedTime+60_000},{revision:1,availableAt:savedTime+60_000}]
  await openFarm(page,game)
  await page.waitForFunction(()=>!!navigator.serviceWorker.controller)
  await context.setOffline(true)
  const swipe=await finger(page,context)
  const notice=page.locator('.objective-toast')
  await swipe.start(swipe.tile(24,25))
  await swipe.move(swipe.tile(25,25))
  await page.clock.runFor(250)
  await expect(notice).toHaveCount(0)
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await swipe.end()
  await expect(notice).toContainText('Mission completed')
  await expect(notice).toContainText('Harvest your first crop')
  await expect(notice).toContainText('Reward received')
  await button(page,'Dismiss').tap()
  await expect(notice).toContainText('Harvest crops')
  await expect(notice).toContainText('+35 coins')
  await page.screenshot({path:info.outputPath('mission-notification.png'),animations:'disabled'})
  await notice.getByRole('button',{name:'Claim Reward'}).evaluate(element=>{(element as HTMLButtonElement).click();(element as HTMLButtonElement).click()})
  await expect.poll(async()=>(await storedFarm(page)).primary.game.daily.claimed).toEqual(['harvested'])
  await expect(notice).toContainText('Achievement unlocked')
  await notice.locator('.objective-detail').tap()
  await expect(page.getByRole('button',{name:'Awards',exact:true})).toHaveAttribute('aria-pressed','true')
  await button(page,'Close panel').tap()
  const quest=page.getByRole('dialog',{name:'Quest ready to submit'})
  await expect(quest).toContainText('Harvest crops or fruit')
  await button(page,'Submit Quest').tap()
  await expect.poll(async()=>(await storedFarm(page)).primary.game.quests[0].revision).toBe(10)
  await page.reload()
  await expect(page.locator('canvas')).toBeVisible()
  const saved=await storedFarm(page)
  expect(saved.primary.game.daily.claimed).toEqual(['harvested'])
  expect(saved.primary.game.quests[0].revision).toBe(10)
  expect(saved.primary.game.level).toBe(8)
  await expect(quest).toHaveCount(0)
  await button(page,'Menu').tap()
  await button(page,'Missions').tap()
  await button(page,'Awards').tap()
  await expect(page.getByRole('button',{name:'Claim',exact:true}).first()).toBeEnabled()
})

test('offers item orders only once requirements are met, shows actual items and consumes them on submission',async({page,context},info)=>{
  const game=developedFarm()
  readyCrops(game)
  game.stock.wheat=1
  game.orders[0]={refillAt:savedTime,order:{lines:{wheat:2},coins:9,xp:5}}
  game.orders[1]={refillAt:savedTime,order:{lines:{wheat:3},coins:13,xp:5}}
  await openFarm(page,game,{missionNotices:false,achievementNotices:false,lang:'th'})
  const quest=page.getByRole('dialog',{name:'เควสต์พร้อมส่ง'})
  await expect(quest).toHaveCount(0)
  const swipe=await finger(page,context)
  await swipe.start(swipe.tile(24,25))
  await swipe.end()
  await expect(quest).toBeVisible()
  await expect(quest).toContainText('ข้าวสาลี')
  await expect(quest).toContainText('3/2')
  await expect(quest).toContainText('+9 เหรียญ')
  await page.screenshot({path:info.outputPath('quest-items-th.png'),animations:'disabled'})
  await button(page,'ส่งเควสต์').evaluate(element=>{(element as HTMLButtonElement).click();(element as HTMLButtonElement).click()})
  await expect.poll(async()=>(await storedFarm(page)).primary.game.stock.wheat).toBe(1)
  const submitted=await storedFarm(page)
  expect(submitted.primary.game.orders[0].order).toBeUndefined()
  expect(submitted.primary.game.stats.orders).toBe(1)
  await page.clock.runFor(250)
  await expect(quest).toHaveCount(0)
  await button(page,'ออเดอร์').tap()
  const remaining=page.locator('.order-card').filter({hasText:'ออเดอร์ 2'})
  await expect(remaining.getByRole('button',{name:'ส่งของ'})).toBeDisabled()
})

test('Later persists across refresh and preferences leave pending objectives in the menu',async({page})=>{
  const game=developedFarm()
  game.stats={planted:6}
  game.quests=[{revision:9,availableAt:savedTime,goal:{kind:'planted',baseline:0,level:8}},
    {revision:1,availableAt:savedTime+60_000},{revision:1,availableAt:savedTime+60_000}]
  await openFarm(page,game,{missionNotices:false,achievementNotices:false})
  const quest=page.getByRole('dialog',{name:'Quest ready to submit'})
  await expect(quest).toBeVisible()
  await button(page,'Later').tap()
  await page.reload()
  await expect(page.locator('canvas')).toBeVisible()
  await page.clock.runFor(300)
  await expect(quest).toHaveCount(0)
  await button(page,'Settings').tap()
  await page.getByRole('checkbox',{name:'Quest Ready Popups'}).uncheck()
  await page.getByRole('checkbox',{name:'Notification Sounds'}).uncheck()
  await page.reload()
  await button(page,'Settings').tap()
  await expect(page.getByRole('checkbox',{name:'Quest Ready Popups'})).not.toBeChecked()
  await expect(page.getByRole('checkbox',{name:'Notification Sounds'})).not.toBeChecked()
  await button(page,'Close panel').tap()
  await expect(button(page,'Menu')).toHaveAttribute('aria-description',/Pending rewards: [1-9]/)
  await button(page,'Menu').tap()
  await button(page,'Missions').tap()
  await button(page,'Quests').tap()
  await expect(button(page,'Claim')).toBeEnabled()
  expect((await storedFarm(page)).primary.game.quests[0].revision).toBe(9)
})

test('a seed-bag drag keeps the newly ready quest queued until touch release',async({page,context})=>{
  const game=developedFarm()
  game.stats={planted:4}
  game.quests=[{revision:3,availableAt:savedTime,goal:{kind:'planted',baseline:0,level:8}},
    {revision:1,availableAt:savedTime+60_000},{revision:1,availableAt:savedTime+60_000}]
  await openFarm(page,game,{missionNotices:false,achievementNotices:false})
  await button(page,'Plant').tap()
  const wheat=button(page,'Wheat')
  const rect=(await wheat.boundingBox())!
  const swipe=await finger(page,context)
  const start={x:rect.x+rect.width/2,y:rect.y+rect.height/2,id:1}
  await swipe.start(start)
  await swipe.move({...start,y:start.y-18})
  await swipe.move(swipe.tile(22,28))
  await swipe.move(swipe.tile(22,25))
  await swipe.move(swipe.tile(25,25))
  await expect(wheat).toHaveAttribute('aria-description',/^5 available/)
  const quest=page.getByRole('dialog',{name:'Quest ready to submit'})
  await page.clock.runFor(250)
  await expect(quest).toHaveCount(0)
  await swipe.end()
  await expect(quest).toContainText('Plant crops')
})

test('an explicitly dismissed pending quest survives reopening the browser profile',async({},info)=>{
  const launch=()=>chromium.launchPersistentContext(info.outputPath('objectives-profile'),{
    executablePath:process.env.CHROMIUM_PATH||(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),
    viewport:{width:568,height:320},hasTouch:true,args:['--no-sandbox','--enable-unsafe-swiftshader'],
  })
  let context=await launch()
  try{
    let page=context.pages()[0]
    const game=developedFarm()
    game.stats={planted:5}
    game.quests=[{revision:8,availableAt:savedTime,goal:{kind:'planted',baseline:0,level:8}},
      {revision:1,availableAt:savedTime+60_000},{revision:1,availableAt:savedTime+60_000}]
    await openFarm(page,game,{achievementNotices:false})
    await expect(page.getByRole('dialog',{name:'Quest ready to submit'})).toBeVisible()
    await button(page,'Later').tap()
    await context.close()
    context=await launch()
    page=context.pages()[0]
    await page.clock.install({time:savedTime})
    await page.goto('http://localhost:4173/')
    await expect(page.locator('canvas')).toBeVisible()
    await page.clock.runFor(300)
    await expect(page.getByRole('dialog',{name:'Quest ready to submit'})).toHaveCount(0)
    const saved=await storedFarm(page)
    expect(saved.index.active).toBe(originalFarmId)
    expect(saved.primary.game.quests[0].revision).toBe(8)
    await expect(button(page,'Menu')).toHaveAttribute('aria-description','Pending rewards: 2')
  }finally{await context.close()}
})
