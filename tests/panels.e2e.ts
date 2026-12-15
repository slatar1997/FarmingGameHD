import { expect, test } from '@playwright/test'
import { project } from '../src/game/core/grid'

const captures=process.env.UI_CAPTURE??'test-results'
const matrix=[[568,320],[640,360],[667,375],[740,360],[800,360],[844,390],[873,393],[915,412],[932,430],[1024,768],[1280,800],[1920,1080]]
const screens=[
  {key:'inventory',en:'Warehouse',th:'โกดัง'},
  {key:'orders',en:'Orders',th:'ออเดอร์'},
  {key:'build',en:'Build',th:'ก่อสร้าง'},
  {key:'missions',en:'Missions',th:'ภารกิจ'},
  {key:'settings',en:'Settings',th:'การตั้งค่า'},
]
test('captures key bilingual panels across the landscape viewport matrix',async({page})=>{
  test.setTimeout(180000)
  await page.goto('/')
  for(const lang of ['en','th'] as const){
    const close=lang==='en'?'Close panel':'ปิดแผง'
    for(const [width,height] of matrix){
      await page.setViewportSize({width,height})
      await page.getByRole('button',{name:lang==='en'?'Center':'จัดกึ่งกลาง',exact:true}).click()
      const root=captures+'/screens/'+lang+'-'+width+'-'
      await page.screenshot({path:root+'farm.png',animations:'disabled'})
      for(const panel of screens){
        if(panel.key==='build'||panel.key==='missions') await page.getByRole('button',{name:lang==='en'?'Menu':'เมนู',exact:true}).click()
        await page.getByRole('button',{name:panel[lang],exact:true}).click()
        const region=page.getByRole('region',{name:panel[lang],exact:true})
        await expect(region).toBeVisible()
        const bounds=(await region.boundingBox())!
        expect(bounds.x+bounds.width).toBeLessThanOrEqual(width)
        expect(bounds.y+bounds.height).toBeLessThanOrEqual(height)
        await page.screenshot({path:root+panel.key+'.png',animations:'disabled'})
        await page.getByRole('button',{name:close}).click()
      }
      const zoom=Math.max(.45,Math.min(1.2,width/890,height/610))
      const at=project({x:22,y:27})
      const center=project({x:24.5,y:24.5})
      await page.locator('canvas').click({position:{x:width/2+(at.x-center.x)*zoom,y:height/2+(at.y-center.y)*zoom}})
      await expect(page.getByRole('heading',{name:lang==='en'?'Feed mill':'โรงอาหารสัตว์'})).toBeVisible()
      await page.screenshot({path:root+'production.png',animations:'disabled'})
      await page.getByRole('button',{name:close}).click()
    }
    if(lang==='en') await page.getByRole('button',{name:'Switch language'}).click()
  }
})

test('captures updated farm, market and animal sheets on compact phones',async({page})=>{
  test.setTimeout(90000)
  await page.goto('/')
  for(const lang of ['en','th'] as const){
    const english=lang==='en'
    for(const [width,height] of [[568,320],[640,360],[844,390],[932,430]]){
      await page.setViewportSize({width,height})
      await page.getByRole('button',{name:english?'Center':'จัดกึ่งกลาง',exact:true}).click()
      const root=captures+'/polish/'+lang+'-'+width+'-'
      await page.screenshot({path:root+'farm.png',animations:'disabled'})
      await page.locator('[data-building="henhouse"]').click()
      await expect(page.locator('.animal-actions')).toBeVisible()
      await page.screenshot({path:root+'animals.png',animations:'disabled'})
      const close=page.getByRole('button',{name:english?'Close panel':'ปิดแผง'})
      await close.click()
      await page.getByRole('button',{name:english?'Menu':'เมนู',exact:true}).click()
      await page.getByRole('button',{name:english?'Market':'ตลาด',exact:true}).click()
      await page.getByRole('button',{name:english?'Quantity for Wheat':'จำนวนของ ข้าวสาลี',exact:true}).click()
      const panel=page.locator('.sheet-body')
      expect(await panel.evaluate(node=>node.scrollWidth<=node.clientWidth)).toBe(true)
      await page.screenshot({path:root+'market.png',animations:'disabled'})
      await close.click()
    }
    if(english) await page.getByRole('button',{name:'Switch language'}).click()
  }
})
