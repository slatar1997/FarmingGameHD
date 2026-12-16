import { expect, test } from '@playwright/test'

test('renders the farm, picks a plot and gates portrait gameplay', async ({ page }) => {
  await page.addInitScript(()=>localStorage.setItem('farm-village/preferences',JSON.stringify({autoLandscape:false})))
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  await page.goto('/')
  const canvas = page.locator('canvas')
  await expect(canvas).toBeVisible()
  await expect(page.getByRole('alert')).toHaveCount(0)
  const bounds = (await canvas.boundingBox())!
  await canvas.click({ position: { x: bounds.width/2-15, y: bounds.height/2 } })
  await expect(page.getByRole('group',{name:'Seeds',exact:true})).toBeVisible()
  await page.getByRole('button', { name: 'Zoom in' }).click()
  await page.getByRole('button', { name: 'Center' }).click()
  await page.mouse.move(450, 210)
  await page.mouse.down()
  await page.mouse.move(560, 270, { steps: 8 })
  await page.mouse.up()
  await expect(page.getByRole('group',{name:'Seeds',exact:true})).toBeVisible()
  await page.setViewportSize({ width: 390, height: 844 })
  await expect(page.getByText('Turn your device')).toBeVisible()
  await expect(canvas).toBeHidden()
  await page.setViewportSize({ width: 844, height: 390 })
  await expect(canvas).toBeVisible()
  await page.getByRole('button', { name: 'Center' }).click()
  await page.screenshot({ path: 'test-results/phase2-landscape.png' })
  expect(errors).toEqual([])
})

test('draws the farm and lets players harvest when WebGL is unavailable',async({page})=>{
  await page.addInitScript(()=>{
    const original=HTMLCanvasElement.prototype.getContext as (this:HTMLCanvasElement,type:string,...args:unknown[])=>unknown
    Object.defineProperty(HTMLCanvasElement.prototype,'getContext',{value:function(this:HTMLCanvasElement,type:string,...args:unknown[]){
      return type.startsWith('webgl')?null:original.call(this,type,...args)
    }})
  })
  await page.clock.install()
  await page.goto('/')
  const canvas=page.locator('canvas[data-renderer="canvas2d"]')
  await expect(canvas).toBeVisible()
  await expect.poll(()=>canvas.evaluate(element=>{
    const map=element as HTMLCanvasElement
    const context=map.getContext('2d')!
    const {data}=context.getImageData(Math.floor(map.width/2)-40,Math.floor(map.height/2)-10,80,30)
    return new Set(Array.from({length:data.length/4},(_,i)=>data[i*4])).size
  })).toBeGreaterThan(12)
  await page.getByRole('button',{name:'Plant',exact:true}).click()
  const bag=(await page.getByRole('button',{name:'Wheat',exact:true}).boundingBox())!
  await page.mouse.move(bag.x+bag.width/2,bag.y+bag.height/2)
  await page.mouse.down()
  await page.mouse.move(bag.x+bag.width/2,bag.y+bag.height/2-18)
  await page.mouse.move(407,195)
  await page.mouse.up()
  await page.clock.fastForward(31000)
  const bubbles=page.locator('.farm-crop-bubble:visible')
  await expect(bubbles.first()).toBeVisible()
  const count=await bubbles.count()
  await bubbles.first().click()
  await expect(bubbles).toHaveCount(count-1)
  await expect(page.getByRole('alert')).toHaveCount(0)
})
