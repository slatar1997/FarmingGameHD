import { expect, test } from '@playwright/test'
import { project } from '../src/game/core/grid'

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
  expect(await page.evaluate(()=>document.fullscreenElement?.id)).toBe('root')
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

test('Continue requests fullscreen in the original tap and locks landscape only after entry',async({page})=>{
  await page.addInitScript(()=>{
    Object.defineProperty(screen.orientation,'lock',{value:(orientation:string)=>{
      document.documentElement.dataset.orientationRequest=orientation
      document.documentElement.dataset.lockInFullscreen=String(document.fullscreenElement?.id==='root')
      return Promise.resolve()
    }})
    const request=Element.prototype.requestFullscreen
    Element.prototype.requestFullscreen=function(options){
      document.documentElement.dataset.activation=String(navigator.userActivation.isActive)
      return request.call(this,options)
    }
  })
  await page.goto('/')
  await page.getByRole('button',{name:'Settings',exact:true}).tap()
  await page.getByRole('button',{name:'Continue Game',exact:true}).tap()
  await expect(page.locator('.game')).toHaveAttribute('data-fullscreen','true')
  await expect(page.locator('html')).toHaveAttribute('data-activation','true')
  await expect(page.locator('html')).toHaveAttribute('data-orientation-request','landscape')
  await expect(page.locator('html')).toHaveAttribute('data-lock-in-fullscreen','true')
  await page.getByRole('button',{name:'Exit fullscreen',exact:true}).tap()
  await page.getByRole('button',{name:'Warehouse',exact:true}).tap()
  await expect(page.locator('.game')).toHaveAttribute('data-fullscreen','false')
})

test('keeps fullscreen and restores the active farm across a save-slot change',async({page})=>{
  await page.goto('/')
  const button=(name:string)=>page.getByRole('button',{name,exact:true})
  await button('Settings').tap()
  const original=await page.locator('.farm-details').first().getAttribute('data-save-id')
  await button('New Game').tap()
  await button('Create farm').tap()
  await expect(page.locator('.game')).toHaveAttribute('data-fullscreen','true')
  await expect(button('Settings')).toBeVisible()
  await button('Settings').tap()
  await expect(page.locator('.farm-details').first()).not.toHaveAttribute('data-save-id',original!)
  await button('Load Game').tap()
  await button('Load Farm 1').tap()
  await expect(page.locator('.game')).toHaveAttribute('data-fullscreen','true')
  await button('Settings').tap()
  await expect(page.locator('.farm-details').first()).toHaveAttribute('data-save-id',original!)
})

test('rotates an unsupported portrait browser and preserves touch planting and harvesting',async({page,context},info)=>{
  await page.setViewportSize({width:390,height:844})
  await page.addInitScript(()=>{
    Object.defineProperty(Element.prototype,'requestFullscreen',{value:undefined})
    Object.defineProperty(screen.orientation,'lock',{value:undefined})
  })
  await page.clock.install({time:new Date('2026-06-01T10:00:00Z')})
  await page.goto('/')
  const viewport=page.locator('.game-viewport')
  await expect(viewport).toHaveAttribute('data-rotated','true')
  const canvas=page.locator('canvas')
  await expect(canvas).toBeVisible()
  expect(await canvas.boundingBox()).toMatchObject({width:390,height:844})
  const touch=await context.newCDPSession(page)
  const send=(type:'touchStart'|'touchMove'|'touchEnd',x?:number,y?:number)=>touch.send('Input.dispatchTouchEvent',{
    type,touchPoints:x===undefined?[]:[{x,y:y!,id:1}],
  })
  const button=(name:string)=>page.getByRole('button',{name,exact:true})
  await button('Plant').tap()
  const seed=button('Wheat')
  const bag=(await seed.boundingBox())!
  await send('touchStart',bag.x+bag.width/2,bag.y+bag.height/2)
  await send('touchMove',bag.x+bag.width/2+16,bag.y+bag.height/2)
  const center=project({x:24.5,y:24.5})
  const tile=(x:number,y:number):[number,number]=>{
    const at=project({x,y}), scale=390/610
    return [195-(at.y-center.y)*scale,422+(at.x-center.x)*scale]
  }
  await send('touchMove',...tile(22,28))
  await send('touchMove',...tile(22,25))
  const plots=[tile(24,25),tile(25,25),tile(26,25)]
  for(const [x,y] of plots) await send('touchMove',x,y)
  await send('touchEnd')
  await expect(button('Seeds for Wheat')).toHaveAttribute('aria-description','3 available')
  await page.screenshot({path:info.outputPath('rotated-farm.png')})
  await button('Plant').tap()
  await page.clock.fastForward(31_000)
  await send('touchStart',...plots[0])
  for(const [x,y] of plots.slice(1)) await send('touchMove',x,y)
  await send('touchEnd')
  await button('Warehouse').tap()
  await expect(page.locator('.item-row').filter({hasText:'Wheat'})).toContainText('9 ×')
  await button('Close panel').tap()
  await button('Settings').tap()
  await expect(button('Save Game')).toBeInViewport()
  await page.screenshot({path:info.outputPath('rotated-settings.png')})
  await page.getByRole('checkbox',{name:'Auto Landscape'}).uncheck()
  await expect(page.getByText('Turn your device')).toBeVisible()
  await page.setViewportSize({width:844,height:390})
  await expect(canvas).toBeVisible()
  await page.reload()
  await page.setViewportSize({width:390,height:844})
  await expect(page.getByText('Turn your device')).toBeVisible()
})

test('enters fullscreen on the first normal farm action when a save resumes directly',async({page})=>{
  await page.goto('/')
  await page.getByRole('button',{name:'Plant',exact:true}).tap()
  await expect(page.locator('.game')).toHaveAttribute('data-fullscreen','true')
  await expect(page.getByRole('group',{name:'Seeds',exact:true})).toBeVisible()
})
