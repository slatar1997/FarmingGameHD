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
  for(const point of [first,middle,last,extra]) await page.touchscreen.tap(point.x,point.y)
  await page.getByRole('button',{name:'Plant',exact:true}).click()
  await page.clock.fastForward(31000)
  await expect(page.getByRole('button',{name:'Market',exact:true})).toHaveCount(0)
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
