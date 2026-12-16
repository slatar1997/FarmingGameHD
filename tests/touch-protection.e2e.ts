import { expect, test } from '@playwright/test'
import { project } from '../src/game/core/grid'

test.use({hasTouch:true})

test('protects game controls and keeps holding, planting and settings usable',async({page})=>{
  await page.goto('/')
  const button=(name:string)=>page.getByRole('button',{name,exact:true})
  const canvas=page.locator('canvas')
  await expect(canvas).toBeVisible()
  const box=(await canvas.boundingBox())!
  const at=(x:number,y:number)=>{
    const p=project({x,y}),c=project({x:24.5,y:24.5})
    const zoom=Math.min(box.width/890,box.height/610)
    return {x:box.x+box.width/2+(p.x-c.x)*zoom,y:box.y+box.height/2+(p.y-c.y)*zoom}
  }
  const prevent=(selector:string,event:string)=>page.locator(selector).first().evaluate((element,type)=>
    !element.dispatchEvent(new MouseEvent(type,{bubbles:true,cancelable:true})),event)
  expect(await prevent('canvas','contextmenu')).toBe(true)
  const house=at(21,22)
  await page.mouse.move(house.x,house.y)
  await page.mouse.down()
  await expect(page.getByRole('button',{name:'Cancel',exact:true})).toBeVisible()
  await page.mouse.up()
  await button('Cancel').click()
  await button('Plant').click()
  const wheat=button('Wheat')
  const icon=wheat.locator('.seed-bag-crop')
  await expect(icon).toHaveAttribute('draggable','false')
  await expect(wheat).toHaveCSS('user-select','none')
  expect(await prevent('.seed-list img','contextmenu')).toBe(true)
  expect(await prevent('.seed-list img','dragstart')).toBe(true)
  const bag=(await wheat.boundingBox())!
  await page.mouse.move(bag.x+bag.width/2,bag.y+bag.height/2)
  await page.mouse.down()
  await page.waitForTimeout(550)
  expect(await prevent(".seed-list img","contextmenu")).toBe(true)
  const plot=at(24,25)
  await page.mouse.move(plot.x,plot.y,{steps:10})
  await expect(page.locator('.seed-drag')).toBeVisible()
  await page.mouse.up()
  await expect(wheat).not.toHaveAttribute('aria-description',/^6 available/)
  await button('Settings').click()
  const slider=page.getByRole('slider',{name:'Overall UI Scale'})
  await slider.press('End')
  await expect(slider).toHaveValue('130')
  expect(await slider.evaluate(element=>element.dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,cancelable:true})))).toBe(true)
  const panel=page.locator('.sheet-body')
  expect(await panel.evaluate(element=>{element.scrollTop=element.scrollHeight;return element.scrollTop})).toBeGreaterThan(0)
})
