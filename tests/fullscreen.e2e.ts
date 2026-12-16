import { expect, test } from '@playwright/test'

test.use({hasTouch:true,isMobile:true,viewport:{width:568,height:320}})

test('taps into native fullscreen and back out while retaining the game controls',async({page})=>{
  await page.goto('/')
  const game=page.locator('.game')
  const fullscreen=page.getByRole('button',{name:'Fullscreen',exact:true})
  const center=page.getByRole('button',{name:'Center',exact:true})
  await expect(center).toBeVisible()
  const enterIcon=await fullscreen.locator('path').getAttribute('d')
  expect(enterIcon).not.toBe(await center.locator('path').getAttribute('d'))
  const bounds=(await fullscreen.boundingBox())!
  expect(bounds.width).toBeGreaterThanOrEqual(44)
  expect(bounds.x+bounds.width).toBeLessThanOrEqual(568)
  await fullscreen.tap()
  await expect(game).toHaveAttribute('data-fullscreen','true')
  expect(await page.evaluate(()=>document.fullscreenElement?.className)).toBe('game')
  await expect(page.locator('canvas')).toBeVisible()
  await page.getByRole('button',{name:'Warehouse',exact:true}).tap()
  await expect(page.getByRole('region',{name:'Warehouse'})).toBeVisible()
  await page.getByRole('button',{name:'Close panel'}).tap()
  const exit=page.getByRole('button',{name:'Exit fullscreen',exact:true})
  expect(await exit.locator('path').getAttribute('d')).not.toBe(enterIcon)
  await exit.tap()
  await expect(game).toHaveAttribute('data-fullscreen','false')
  expect(await page.evaluate(()=>document.fullscreenElement)).toBeNull()
})

test('shows a localised explanation when fullscreen is rejected',async({page})=>{
  await page.addInitScript(()=>{
    Object.defineProperty(Element.prototype,'requestFullscreen',{
      value:()=>Promise.reject(new DOMException('Fullscreen blocked','NotAllowedError')),
    })
  })
  await page.goto('/')
  await page.getByRole('button',{name:'Switch language'}).tap()
  await page.getByRole('button',{name:'เต็มจอ',exact:true}).tap()
  await expect(page.getByRole('status').filter({hasText:'เบราว์เซอร์บล็อกโหมดเต็มจอ'})).toBeVisible()
  await expect(page.locator('.game')).toHaveAttribute('data-fullscreen','false')
  await expect(page.locator('canvas')).toBeVisible()
})

test('offers the iPhone home screen option when the browser has no fullscreen API',async({page})=>{
  await page.addInitScript(()=>{
    Object.defineProperty(navigator,'userAgent',{value:'iPhone'})
    Object.defineProperty(Element.prototype,'requestFullscreen',{value:undefined})
    Object.defineProperty(Element.prototype,'webkitRequestFullscreen',{value:undefined})
  })
  await page.goto('/')
  await page.getByRole('button',{name:'Fullscreen',exact:true}).tap()
  await expect(page.getByRole('status').filter({hasText:'Add to Home Screen'})).toBeVisible()
  await expect(page.locator('.game')).toHaveAttribute('data-fullscreen','false')
})
