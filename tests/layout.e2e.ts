import { expect, test } from '@playwright/test'

const sizes=[[568,320],[640,360],[667,375],[740,360],[800,360],[844,390],[873,393],[915,412],[932,430],[1024,768],[1280,800],[1920,1080]]

test('keeps menus usable across the viewport matrix in English and Thai',async({page})=>{
  await page.goto('/')
  for(const locale of ['en','th']){
    const menu=locale==='en'?'Market':'ตลาด'
    const panel=page.getByRole('region',{name:menu,exact:true})
    for(const [width,height] of sizes){
      await page.setViewportSize({width,height})
      await page.getByRole('button',{name:locale==='en'?'Menu':'เมนู',exact:true}).click()
      await page.getByRole('button',{name:menu,exact:true}).click()
      await expect(panel).toBeVisible()
      const bounds=(await panel.boundingBox())!
      expect(bounds.x+bounds.width).toBeLessThanOrEqual(width)
      expect(bounds.y+bounds.height).toBeLessThanOrEqual(height)
      expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(width)
      if(width===568||width===844) await page.screenshot({path:'test-results/market-'+locale+'-'+width+'.png'})
      await page.getByRole('button',{name:locale==='en'?'Close panel':'ปิดแผง'}).click()
    }
    if(locale==='en') await page.getByRole('button',{name:'Switch language'}).click()
  }
})
test('pinch release preserves the selected plot and does not plant',async({page,context})=>{
  await page.goto('/')
  const canvas=page.locator('canvas')
  await expect(canvas).toBeVisible()
  await canvas.click({position:{x:407,y:195}})
  await expect(page.locator('[data-selection]')).toHaveText('Garden plot')
  const client=await context.newCDPSession(page)
  await client.send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:2})
  await client.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:370,y:200,id:1},{x:470,y:210,id:2}]})
  await client.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:330,y:170,id:1},{x:510,y:240,id:2}]})
  await client.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
  await expect(page.locator('[data-selection]')).toHaveText('Garden plot')
  await expect(page.getByRole('button',{name:'Plant Wheat'})).toBeEnabled()
})
