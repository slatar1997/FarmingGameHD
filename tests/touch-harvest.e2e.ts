import { expect, test } from '@playwright/test'
import { project } from '../src/game/core/grid'

test.use({hasTouch:true})

test('swipes ripe crops directly, preserves map panning and ignores a pinch',async({page,context})=>{
  await page.clock.install()
  await page.goto('/')
  const canvas=page.locator('canvas')
  await expect(canvas).toBeVisible()
  const rect=(await canvas.boundingBox())!
  const center=project({x:24.5,y:24.5})
  const zoom=Math.min(rect.width/890,rect.height/610)
  function screen(x:number,y:number){
    const point=project({x,y})
    return {x:rect.x+rect.width/2+(point.x-center.x)*zoom,y:rect.y+rect.height/2+(point.y-center.y)*zoom}
  }
  const first=screen(24,25)
  const middle=screen(25,25)
  const last=screen(26,25)
  const extra=screen(24,26)
  const client=await context.newCDPSession(page)
  await client.send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:2})
  await page.getByRole('button',{name:'Plant',exact:true}).click()
  await page.getByRole('button',{name:'Wheat',exact:true}).click()
  for(const point of [first,middle,last,extra]) await page.touchscreen.tap(point.x,point.y)
  await page.getByRole('button',{name:'Plant',exact:true}).click()
  await page.clock.fastForward(31000)
  await expect(page.getByRole('button',{name:'Market',exact:true})).toBeVisible()
  await expect(page.getByRole('button',{name:'Build',exact:true})).toHaveCount(0)

  const empty=screen(23,25)
  await client.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{...empty,id:1}]})
  await client.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{...last,id:1}]})
  await client.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
  await page.getByRole('button',{name:'Center',exact:true}).click()

  await client.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{...first,id:1}]})
  await client.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{...first,id:1},{...last,id:2}]})
  await client.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{...extra,id:1},{x:last.x+25,y:last.y,id:2}]})
  await client.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
  await page.getByRole('button',{name:'Center',exact:true}).click()

  await page.getByRole('button',{name:'Warehouse',exact:true}).click()
  const wheat=page.locator('.item-row').filter({hasText:'Wheat'})
  await expect(wheat).toContainText('2 ×')
  await page.getByRole('button',{name:'Close panel'}).click()
  await client.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{...first,id:1}]})
  await client.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{...last,id:1}]})
  await client.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{...first,id:1}]})
  await client.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
  await expect(page.locator('.sheet')).toHaveCount(0)
  await page.touchscreen.tap(extra.x,extra.y)
  await expect(page.locator('.sheet')).toHaveCount(0)
  await page.getByRole('button',{name:'Warehouse',exact:true}).click()
  await expect(wheat).toContainText('10 ×')
})

test('chooses a seed once and swipes empty plots without opening sheets',async({page,context})=>{
  await page.goto('/')
  const canvas=page.locator('canvas')
  await expect(canvas).toBeVisible()
  const bounds=(await canvas.boundingBox())!
  const center=project({x:24.5,y:24.5})
  const scale=Math.min(bounds.width/890,bounds.height/610)
  function screen(x:number,y:number){
    const point=project({x,y})
    return {x:bounds.x+bounds.width/2+(point.x-center.x)*scale,y:bounds.y+bounds.height/2+(point.y-center.y)*scale}
  }
  const first=screen(24,25)
  const middle=screen(25,25)
  const last=screen(26,25)
  const spare=screen(26,26)
  const client=await context.newCDPSession(page)
  await client.send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:2})

  await page.getByRole('button',{name:'Warehouse',exact:true}).click()
  for(let sold=0;sold<4;sold++) await page.getByRole('button',{name:'Sell Corn',exact:true}).click()
  await page.getByRole('button',{name:'Close panel'}).click()

  await page.getByRole('button',{name:'Plant',exact:true}).click()
  await expect(page.getByText('Drag a seed bag to plant',{exact:true})).toBeVisible()
  await page.touchscreen.tap(first.x,first.y)
  await expect(page.locator('.sheet')).toHaveCount(0)
  await page.getByRole('button',{name:'Wheat',exact:true}).click()
  await page.touchscreen.tap(middle.x,middle.y)
  const corn=page.getByRole('button',{name:'Corn',exact:true})
  await expect(corn).toContainText('2')
  await corn.click()
  await expect(page.getByText('Drag across empty plots',{exact:true})).toBeVisible()

  const empty=screen(23,25)
  await client.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{...empty,id:1}]})
  await client.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{...last,id:1}]})
  await client.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
  await page.getByRole('button',{name:'Center',exact:true}).click()

  await client.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{...first,id:1}]})
  await client.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{...first,id:1},{...last,id:2}]})
  await client.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:first.x-15,y:first.y,id:1},{x:last.x+15,y:last.y,id:2}]})
  await client.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
  await page.getByRole('button',{name:'Center',exact:true}).click()
  await expect(corn).toContainText('2')

  await client.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{...first,id:1}]})
  await client.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{...last,id:1}]})
  await client.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{...spare,id:1}]})
  await client.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{...first,id:1}]})
  await client.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
  await expect(corn).toContainText('0')
  await expect(page.getByText('Out of this seed')).toBeVisible()
  await expect(page.locator('.sheet')).toHaveCount(0)
  await page.screenshot({path:'test-results/swipe-planting.png'})

  await page.getByRole('button',{name:'Plant',exact:true}).click()
  for(const point of [first,last]){
    await page.touchscreen.tap(point.x,point.y)
    await expect(page.getByRole('region',{name:'Garden plot'})).toContainText('Corn')
    await page.getByRole('button',{name:'Close panel'}).click()
  }
  await page.touchscreen.tap(middle.x,middle.y)
  await expect(page.getByRole('region',{name:'Garden plot'})).toContainText('Wheat')
  await page.getByRole('button',{name:'Close panel'}).click()
  await page.touchscreen.tap(spare.x,spare.y)
  await expect(page.getByRole('button',{name:'Plant Wheat'})).toBeVisible()
  await page.getByRole('button',{name:'Close panel'}).click()
  await page.setViewportSize({width:568,height:320})
  await page.getByRole('button',{name:'Switch language'}).click()
  await page.getByRole('button',{name:'ปลูก',exact:true}).click()
  await page.getByRole('button',{name:'ข้าวสาลี',exact:true}).click()
  const tray=(await page.getByRole('group',{name:'เมล็ดพันธุ์'}).boundingBox())!
  const dock=(await page.locator('.farm-dock').boundingBox())!
  const camera=(await page.locator('.map-controls').boundingBox())!
  expect(tray.x).toBeGreaterThan(dock.x+dock.width)
  expect(tray.x+tray.width).toBeLessThan(camera.x)
  await page.screenshot({path:'test-results/swipe-planting-th.png'})
})
