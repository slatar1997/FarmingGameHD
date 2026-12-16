import { expect, test, type Page } from '@playwright/test'
import { uiSizeOptions } from '../src/storage/uiSizing'
import { project } from '../src/game/core/grid'
import { starterSave } from './fixtures/farm'

test.use({hasTouch:true,isMobile:true})
const output=process.env.UI_CAPTURE??'test-results'
const variants=[
  {width:568,height:320,th:true,values:[130,150,130,130]},
  {width:844,height:390,th:false,values:[80,80,90,80]},
  {width:1024,height:768,th:true,values:[120,130,115,90]},
]

async function verifyBounds(page:Page,width:number,height:number,selectors:string[],inset=0){
  const boxes=await Promise.all(selectors.map(selector=>page.locator(selector).boundingBox()))
  for(const box of boxes){
    expect(box).not.toBeNull()
    expect(box!.x).toBeGreaterThanOrEqual(inset-.5)
    expect(box!.x+box!.width).toBeLessThanOrEqual(width-inset+.5)
    expect(box!.y).toBeGreaterThanOrEqual(inset-.5)
    expect(box!.y+box!.height).toBeLessThanOrEqual(height-inset+.5)
  }
  for(const [index,a] of boxes.entries()) for(const b of boxes.slice(index+1)){
    expect(a!.x+a!.width<=b!.x+.5 || b!.x+b!.width<=a!.x+.5 || a!.y+a!.height<=b!.y+.5 || b!.y+b!.height<=a!.y+.5).toBe(true)
  }
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(width)
}

for(const {width,height,th,values} of variants){
  test(`applies independent UI sizes and keeps gameplay controls in bounds at ${width}×${height}`,async({page,context})=>{
    await page.setViewportSize({width,height})
    await page.goto('/')
    const button=(en:string,thai:string)=>page.getByRole('button',{name:th?thai:en,exact:true})
    const settings=()=>button('Settings','การตั้งค่า')
    const close=()=>button('Close panel','ปิดแผง')
    const shot=(name:string)=>page.screenshot({animations:'disabled',path:`${output}/scale/${width}-${name}.png`})
    if(th) await page.getByRole('button',{name:'Switch language',exact:true}).tap()
    const inset=width===568?14:0
    if(inset) await page.addStyleTag({content:`.landscape { --left:${inset}px;--right:${inset}px;--top:${inset}px;--bottom:${inset}px; }`})
    const pixels=()=>page.locator('canvas').evaluate(node=>{
      const canvas=node as HTMLCanvasElement
      return [canvas.width,canvas.height]
    })
    const original=await pixels()
    await settings().tap()
    const time=await page.evaluate(()=>Date.now())
    const fixture=starterSave(time)
    fixture.objects.find(object=>object.id==='starter-mill')!.jobs=[{recipe:'chicken_feed',start:time-31000,end:time-1000}]
    await page.locator('input[type=file]').setInputFiles({name:'scale-fixture.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(fixture))})
    await button('Replace farm','แทนที่ฟาร์ม').click()
    await expect(page.getByText(th?'กู้คืนเซฟแล้ว':'Save restored.',{exact:true})).toBeVisible()
    await close().click()
    const bubble=page.locator('[data-farm-action="collect"][data-farm-target="starter-mill"]')
    const bubbleBefore=await bubble.locator('img').evaluate(img=>img.getBoundingClientRect().width)
    await settings().tap()
    const sliders=uiSizeOptions.map(({name})=>page.getByRole('slider',{name:name[th?1:0],exact:true}))
    for(const slider of sliders) await expect(slider).toHaveValue('100')
    for(const [index,{id,min,max}] of uiSizeOptions.entries()){
      const slider=sliders[index]
      const value=values[index]
      await slider.press('Home')
      await expect(slider).toHaveValue(String(min))
      if(value===max) await slider.press('End')
      else for(let size=min;size<value;size+=5) await slider.press('ArrowRight')
      await expect(slider).toHaveValue(String(value))
      await expect(slider).toHaveAttribute('aria-valuetext',value+'%')
      await expect(page.locator('.game')).toHaveCSS(`--${id==='overall'?'ui':id==='controls'?'control':id==='bubbles'?'bubble':id}-scale`,String(value/100))
    }
    expect(await pixels()).toEqual(original)
    await verifyBounds(page,width,height,['.hud-resources','.hud-tools','.sheet:not(.sheet-exit)','.farm-dock','.map-controls'],inset)
    await shot('settings')
    await close().click()
    await expect(bubble).toBeVisible()
    const bubbleAfter=await bubble.locator('img').evaluate(img=>img.getBoundingClientRect().width)
    expect(bubbleAfter/bubbleBefore).toBeCloseTo(values[3]/100,1)
    await shot('farm')
    await button('Plant','ปลูก').tap()
    await button('Wheat','ข้าวสาลี').tap()
    await verifyBounds(page,width,height,['.farm-dock','.seed-bag','.seed-picker','.map-controls'],inset)
    await shot('seeds')
    const seedBag=button('Seeds for Wheat','ถุงเมล็ด ข้าวสาลี')
    await seedBag.tap()
    const touch=await context.newCDPSession(page)
    const center=project({x:24.5,y:24.5})
    const zoom=Math.max(.45,Math.min(1.2,width/890,height/610))
    const at=(x:number,y:number)=>{
      const point=project({x,y})
      return {x:width/2+(point.x-center.x)*zoom,y:height/2+(point.y-center.y)*zoom,id:1}
    }
    await touch.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[at(24,25)]})
    await touch.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[at(26,25)]})
    await touch.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
    await expect(seedBag).toHaveAttribute('aria-description',th?'มี 3 เมล็ด':'3 available')
    await shot('active-seed')
    await button('Plant','ปลูก').click()
    await button('Warehouse','โกดัง').click()
    await expect(page.getByRole('region',{name:th?'โกดัง':'Warehouse'})).toBeVisible()
    await shot('warehouse')
    await close().click()

    if(width===844){
      await page.waitForFunction(()=>navigator.serviceWorker.controller!==null)
      await context.setOffline(true)
    }
    await page.reload()
    await settings().click()
    for(const [index,slider] of sliders.entries()) await expect(slider).toHaveValue(String(values[index]))
    await button('Reset to Default','คืนค่าเริ่มต้น').click()
    for(const slider of sliders) await expect(slider).toHaveValue('100')
    expect(await pixels()).toEqual(original)
    if(width===568){
      await page.setViewportSize({width:320,height:568})
      await expect(page.getByRole('heading',{name:'หมุนอุปกรณ์'})).toBeVisible()
      await page.setViewportSize({width,height})
      await expect(page.getByRole('region',{name:'การตั้งค่า'})).toBeVisible()
    }
  })
}

test('reopens the last coastal activity and keeps the coast, weather and market routes available',async({page})=>{
  await page.goto('/')
  const button=(name:string)=>page.getByRole('button',{name,exact:true})
  const close=()=>button('Close panel').click()
  await button('Menu').click()
  await button('Coast & trade').click()
  const coast=page.getByRole('group',{name:'Coastal activities'})
  const dock=coast.getByRole('button').nth(1)
  await dock.click()
  await expect(dock).toHaveAttribute('aria-pressed','true')
  await page.screenshot({path:`${output}/scale/844-coast.png`,animations:'disabled'})
  await close()
  await button('Menu').click()
  await button('Coast & trade').click()
  await expect(dock).toHaveAttribute('aria-pressed','true')
  await close()
  await button('Settings').click()
  await page.getByRole('checkbox',{name:'Weather ambience'}).check()
  await expect(page.getByRole('checkbox',{name:'Day and night'})).toBeChecked()
  await page.screenshot({path:`${output}/scale/844-weather.png`,animations:'disabled'})
  await close()
  await button('Market').click()
  await expect(button('Buy supplies')).toBeVisible()
  await page.screenshot({path:`${output}/scale/844-market.png`,animations:'disabled'})
})
