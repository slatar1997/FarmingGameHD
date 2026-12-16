import { expect, test, type BrowserContext, type Locator, type Page } from '@playwright/test'
import { project } from '../src/game/core/grid'

import { starterSave, structure } from './fixtures/farm'
import type { Game } from '../src/game/core/state'

test.use({hasTouch:true,isMobile:true})

type Point={x:number;y:number}
const button=(page:Page,name:string)=>page.getByRole('button',{name,exact:true})
const bubble=(page:Page,id:string)=>page.locator(`[data-farm-action="collect"][data-farm-target="${id}"]`)

async function loadSave(page:Page,game:Game){
  await button(page,'Settings').tap()
  await page.locator('input[type=file]').setInputFiles({name:'swipe-fixture.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(game))})
  await button(page,'Replace farm').tap()
  await expect(page.getByText('Save restored.',{exact:true})).toBeVisible()
  await button(page,'Close panel').tap()
}

async function centerOf(control:Locator){
  await expect(control).toBeVisible()
  const box=(await control.boundingBox())!
  return {x:box.x+box.width/2,y:box.y+box.height/2}
}

async function driver(page:Page,context:BrowserContext){
  const frame=(await page.locator('canvas').boundingBox())!
  const zoom=Math.max(.45,Math.min(1.2,frame.width/890,frame.height/610))
  const center=project({x:24.5,y:24.5})
  const touch=await context.newCDPSession(page)
  const points=(targets:Point[])=>targets.map((point,index)=>({...point,id:index+1}))
  const start=(...targets:Point[])=>touch.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:points(targets)})
  const move=(...targets:Point[])=>touch.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:points(targets)})
  const end=()=>touch.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
  return {
    tile:(x:number,y:number)=>{
      const point=project({x,y})
      return {x:frame.x+frame.width/2+(point.x-center.x)*zoom,y:frame.y+frame.height/2+(point.y-center.y)*zoom}
    },
    start,move,end,cancel:()=>touch.send('Input.dispatchTouchEvent',{type:'touchCancel',touchPoints:[]}),
    swipe:async(targets:Point[])=>{
      await start(targets[0])
      for(const point of targets.slice(1)) await move(point)
      await end()
    },
  }
}

function productSave(time:number){
  const save=starterSave(time)
  save.level=8
  const mill=save.objects.find(item=>item.id==='starter-mill')!
  mill.jobs=[
    {recipe:'chicken_feed',start:time-70000,end:time-40000},
    {recipe:'chicken_feed',start:time-40000,end:time-10000},
  ]
  const bakery=structure('bakery-qa','bakery',22,24)
  bakery.jobs=[{recipe:'bread',start:time-65000,end:time-20000}]
  save.objects.push(bakery)
  for(const animal of save.herd) animal.ready=time-1000
  return save
}

test('fast diagonal swipe visits the plot clipped between pointer samples',async({page,context})=>{
  await page.goto('/')
  await page.getByRole('button',{name:'Plant',exact:true}).tap()
  const wheat=page.getByRole('button',{name:'Wheat',exact:true})
  await wheat.tap()
  const at=(x:number,y:number)=>{
    const point=project({x,y}), center=project({x:24.5,y:24.5})
    return {x:422+(point.x-center.x)*390/610,y:195+(point.y-center.y)*390/610,id:1}
  }
  const touch=await context.newCDPSession(page)
  await touch.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[at(24,25)]})
  await touch.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[at(25.52,26.48)]})
  await touch.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
  await expect(wheat).toHaveAttribute('aria-description',/^2 available/)
  await touch.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[at(26,25)]})
  await touch.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
  await expect(button(page,'Seeds for Wheat')).toHaveAttribute('aria-description','1 available')
})

for(const [width,height] of [[568,320],[844,390],[932,430]]){
  test(`plants six plots in one curved touch, then reuses the seed and sweeps ripe crops at ${width}×${height}`,async({page,context})=>{
    await page.setViewportSize({width,height})
    if(width===844){
      await page.addInitScript(()=>{
        const original=HTMLCanvasElement.prototype.getContext
        Object.defineProperty(HTMLCanvasElement.prototype,'getContext',{value:function(this:HTMLCanvasElement,type:string,...args:unknown[]){
          return type.startsWith('webgl')?null:Reflect.apply(original,this,[type,...args])
        }})
      })
    }
    await page.clock.install()
    await page.goto('/')
    const time=await page.evaluate(()=>Date.now())
    const save=starterSave(time)
    save.stock.wheat=7
    save.objects.find(object=>object.id==='plot-2')!.plant={crop:'corn',planted:time-10000,ready:time+50000}
    save.objects.push(...[24,25,26,27].map(x=>structure('extra-'+x,'plot',x,27)))
    await loadSave(page,save)
    await button(page,'Plant').tap()
    const wheat=button(page,'Wheat')
    await wheat.tap()
    const bag=button(page,'Seeds for Wheat')
    const tray=page.getByRole('group',{name:'Seeds',exact:true})
    await expect(bag).toHaveAttribute('aria-description','7 available')
    await expect(bag.locator('img.seed-sack')).toBeVisible()
    await expect(bag.locator('img.seed-bag-crop')).toHaveAttribute('src',/wheat-2\.png$/)
    await bag.tap()
    await expect(tray).toBeHidden()
    const finger=await driver(page,context)
    await finger.start(finger.tile(24,25))
    await finger.move(finger.tile(26,25))
    await expect(bag).toHaveAttribute('aria-description','5 available')
    for(const [x,y] of [[26,26],[24,26],[24,27]]) await finger.move(finger.tile(x,y))
    await expect(bag).toHaveAttribute('aria-description','1 available')
    await page.screenshot({animations:'disabled',path:`test-results/swipe-${width}-six-plots.png`})
    await finger.end()
    await expect(bag).toBeVisible()
    await expect(tray).toBeHidden()
    await finger.swipe([finger.tile(25,27),finger.tile(27,27),finger.tile(25,27)])
    await expect(bag).toHaveAttribute('aria-description','0 available · Out of this seed')
    await expect(bag).toHaveAttribute('data-empty','true')
    await page.screenshot({animations:'disabled',path:`test-results/swipe-${width}-out-of-seed.png`})
    await bag.click()
    await expect(tray).toBeVisible()
    await expect(wheat).toHaveAttribute('aria-pressed','true')
    await expect(wheat).toHaveAttribute('aria-description',/^0 available/)
    await expect(page.getByRole('status').filter({hasText:'Out of this seed'})).toBeVisible()
    await button(page,'Corn').click()
    await expect(button(page,'Seeds for Corn')).toHaveAttribute('aria-description','6 available')
    await expect(button(page,'Seeds for Corn').locator('img.seed-bag-crop')).toHaveAttribute('src',/corn-2\.png$/)
    const [bagBounds,trayBounds,cameraBounds]=await Promise.all([
      button(page,'Seeds for Corn').boundingBox(),tray.boundingBox(),page.locator('.map-controls').boundingBox(),
    ])
    expect(bagBounds!.x+bagBounds!.width).toBeLessThan(trayBounds!.x)
    expect(trayBounds!.x+trayBounds!.width).toBeLessThan(cameraBounds!.x)
    await button(page,'Plant').click()
    await expect(button(page,'Seeds for Corn')).toHaveCount(0)
    await page.clock.fastForward(31000)
    await finger.swipe([[24,25],[26,25],[26,26],[24,26],[24,27],[27,27],[24,27]].map(([x,y])=>finger.tile(x,y)))
    await expect(button(page,'Warehouse')).toContainText('22/80')
    await button(page,'Warehouse').click()
    await expect(page.locator('.stock-card').filter({hasText:'Wheat'})).toContainText('14 ×')
    await expect(page.locator('.stock-card').filter({hasText:'Corn'})).toContainText('6 ×')
    await expect(page.locator('canvas')).toHaveAttribute('data-renderer',width===844?'canvas2d':'webgl')
  })
}

test('pinch after planting commits only the tiles before the second touch and empty ground pans',async({page,context})=>{
  await page.goto('/')
  await button(page,'Plant').tap()
  await button(page,'Wheat').tap()
  const finger=await driver(page,context)
  const start=finger.tile(24,25), next=finger.tile(25,25), other=finger.tile(26,26)
  await finger.start(start)
  await finger.move(next)
  await expect(button(page,'Wheat')).toHaveAttribute('aria-description',/^4 available/)
  await finger.start(next,other)
  await finger.move(finger.tile(23,25),finger.tile(27,27))
  await finger.end()
  await expect(button(page,'Wheat')).toHaveAttribute('aria-description',/^4 available/)
  await button(page,'Center').click()
  await finger.start(finger.tile(26,25))
  await finger.cancel()
  await expect(button(page,'Wheat')).toHaveAttribute('aria-description',/^4 available/)
  await finger.swipe([finger.tile(26,25),finger.tile(26,26)])
  await expect(button(page,'Wheat')).toHaveAttribute('aria-description',/^2 available/)
  await button(page,'Plant').click()
  await button(page,'Center').click()
  const house=page.locator('[data-building="home"]')
  await expect(house).toBeVisible()
  const before=(await house.boundingBox())!
  await finger.swipe([{x:180,y:170},{x:225,y:185}])
  await expect.poll(async()=>(await house.boundingBox())!.x).toBeGreaterThan(before.x+20)
})

test('collects listed outputs across two machines and livestock in one touch without repeat rewards',async({page,context})=>{
  await page.clock.install()
  await page.goto('/')
  const time=await page.evaluate(()=>Date.now())
  await loadSave(page,productSave(time))
  const mill=bubble(page,'starter-mill'), bakery=bubble(page,'bakery-qa'), eggs=bubble(page,'henhouse')
  await expect(mill).toHaveAttribute('aria-description','Chicken feed ×6')
  await expect(bakery).toHaveAttribute('aria-description','Bread ×1')
  await expect(eggs).toHaveAttribute('aria-description','Egg ×2')
  const points=await Promise.all([mill,bakery,eggs].map(centerOf))
  await page.clock.runFor(180)
  await page.screenshot({animations:'disabled',path:'test-results/swipe-844-ready-bubbles.png'})
  const finger=await driver(page,context)
  const distance=Math.hypot(points[1].x-points[0].x,points[1].y-points[0].y)
  const beyond={
    x:points[1].x+(points[1].x-points[0].x)*40/distance,
    y:points[1].y+(points[1].y-points[0].y)*40/distance,
  }
  await finger.start(points[0])
  await finger.move(beyond)
  await expect(mill).toBeHidden()
  await expect(bakery).toHaveCount(0)
  await page.screenshot({animations:'disabled',path:'test-results/swipe-844-two-outputs-collected.png'})
  await finger.move(points[2])
  for(const point of [...points].reverse()) await finger.move(point)
  await finger.end()
  await expect(eggs).toHaveCount(0)
  await page.screenshot({animations:'disabled',path:'test-results/swipe-844-all-outputs-collected.png'})
  await expect(page.locator('.sheet')).toHaveCount(0)
  await expect(button(page,'Warehouse')).toContainText('23/80')
  await button(page,'Warehouse').click()
  await expect(page.getByRole('region',{name:'Warehouse'})).toBeVisible()
  for(const [item,stock] of [['Bread',1],['Chicken feed',8],['Egg',2]] as const){
    await expect(page.locator('.stock-card').filter({hasText:item})).toContainText(stock+' ×')
  }
})

test('feeds two distinct hungry animals from the farm with one swipe',async({page,context})=>{
  await page.clock.install()
  await page.goto('/')
  const first=page.locator('[data-farm-target="hen-1"]')
  const second=page.locator('[data-farm-target="hen-2"]')
  const finger=await driver(page,context)
  const points=await Promise.all([first,second].map(centerOf))
  await finger.swipe([points[0],points[1],points[0]])
  await expect(first).toHaveCount(0)
  await expect(second).toHaveCount(0)
  await expect(button(page,'Warehouse')).toContainText('12/80')
  await page.clock.fastForward(121000)
  await expect(bubble(page,'henhouse')).toHaveAttribute('aria-description','Egg ×2')
})

test('keeps remaining outputs visible when capacity only fits part of a ready queue or herd',async({page})=>{
  await page.setViewportSize({width:932,height:430})
  await page.clock.install()
  await page.goto('/')
  const save=productSave(await page.evaluate(()=>Date.now()))
  save.stock={wheat:77}
  await loadSave(page,save)
  const mill=bubble(page,'starter-mill'), eggs=bubble(page,'henhouse')
  await mill.tap()
  await expect(mill).toHaveAttribute('aria-description','Chicken feed ×3')
  await expect(button(page,'Warehouse')).toContainText('80/80')
  await mill.tap()
  await expect(page.locator('.notice')).toContainText('There is no storage')
  await expect(mill).toHaveAttribute('aria-description','Chicken feed ×3')
  await button(page,'Warehouse').tap()
  await button(page,'Sell Wheat').tap()
  await button(page,'Close panel').tap()
  await eggs.tap()
  await expect(eggs).toHaveAttribute('aria-description','Egg ×1')
  await expect(button(page,'Warehouse')).toContainText('80/80')
})

test('shows production bubbles from elapsed offline time and collects with the network disconnected',async({page,context})=>{
  await page.setViewportSize({width:568,height:320})
  await page.clock.install()
  await page.goto('/')
  await page.waitForFunction(()=>navigator.serviceWorker.controller!==null)
  const time=await page.evaluate(()=>Date.now())
  const save=starterSave(time)
  save.objects.find(object=>object.id==='starter-mill')!.jobs=[{recipe:'chicken_feed',start:time,end:time+30000}]
  await loadSave(page,save)
  await expect(bubble(page,'starter-mill')).toHaveCount(0)
  await context.setOffline(true)
  await page.clock.fastForward(31000)
  await page.reload()
  const ready=bubble(page,'starter-mill')
  await expect(ready).toHaveAttribute('aria-description','Chicken feed ×3')
  await page.screenshot({animations:'disabled',path:'test-results/swipe-568-offline-product.png'})
  await ready.tap()
  await expect(ready).toHaveCount(0)
  await expect(button(page,'Warehouse')).toContainText('17/80')
})

test('shows crop bubbles at maturity and harvests them by touch',async({page,context},info)=>{
  await page.setViewportSize({width:568,height:320})
  await page.clock.install()
  await page.goto('/')
  const time=await page.evaluate(()=>Date.now())
  const save=starterSave(time)
  for(const id of ['plot-1','plot-3','plot-6'])
    save.objects.find(row=>row.id===id)!.plant={crop:'wheat',planted:time,ready:time+30000}
  await loadSave(page,save)
  await button(page,'Skip tutorial').tap()
  const crops=page.locator('.farm-crop-bubble')
  await expect(crops).toHaveCount(0)
  await page.clock.fastForward(31000)
  const [first,second,third]=['plot-1','plot-3','plot-6'].map(id=>bubble(page,id))
  await expect(first).toHaveAttribute('aria-description','Wheat ×2')
  await expect(first.locator('img')).toBeVisible()
  await button(page,'Switch language').tap()
  await expect(first).toHaveAccessibleName('เก็บเกี่ยว ข้าวสาลี')
  await page.screenshot({path:info.outputPath('ready-crop-bubbles-th.png'),animations:'disabled'})
  await expect(second).toBeVisible()
  await expect(third).toBeVisible()
  await first.tap()
  await expect(first).toHaveCount(0)
  const finger=await driver(page,context)
  await finger.swipe(await Promise.all([second,third].map(centerOf)))
  await expect(crops).toHaveCount(0)
  await expect(page.locator('.sheet')).toHaveCount(0)
  await expect(button(page,'โกดัง')).toContainText('20/80')
})
