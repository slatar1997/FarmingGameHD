import { expect, test } from '@playwright/test'

const starterIds=['home','storage','henhouse','starter-mill']
test('identifies each starter building with nonoverlapping English and Thai signs',async({page})=>{
  await page.goto('/')
  for(const viewport of [{width:568,height:320},{width:844,height:390}]){
    await page.setViewportSize(viewport)
    await page.getByRole('button',{name:'Center',exact:true}).click()
    const boxes=[]
    for(const id of starterIds){
      const button=page.locator(`.farm-sign[data-building="${id}"]`)
      await expect(button).toBeVisible()
      boxes.push((await button.boundingBox())!)
    }
    for(const [i,a] of boxes.entries()) for(const b of boxes.slice(i+1)){
      expect(a.x<b.x+b.width && a.x+a.width>b.x && a.y<b.y+b.height && a.y+a.height>b.y).toBe(false)
    }
  }
  await expect(page.locator('.farm-sign[data-building="starter-mill"]')).toHaveText('Feed mill')
  await page.locator('.farm-sign[data-building="starter-mill"]').click()
  await expect(page.getByRole('heading',{name:'Feed mill'})).toBeVisible()
  await page.getByRole('button',{name:'Close panel'}).click()
  await page.getByRole('button',{name:'Switch language'}).click()
  await expect(page.locator('.farm-sign[data-building="starter-mill"]')).toHaveText('โรงอาหารสัตว์')
  await page.screenshot({path:'test-results/redesigned-farm-th.png'})
})

test('chickens move visibly inside their pen and respect reduced motion',async({page})=>{
  await page.goto('/')
  const map=page.locator('canvas')
  const coop=page.locator('.farm-sign[data-building="henhouse"]')
  await expect(coop).toBeVisible()
  const sign=(await coop.boundingBox())!
  const pen={x:Math.floor(sign.x+sign.width/2-56),y:Math.floor(sign.y-78),width:112,height:76}
  const first=await page.screenshot({clip:pen})
  await expect.poll(async()=>!(await page.screenshot({clip:pen})).equals(first),{timeout:3000}).toBe(true)
  await page.emulateMedia({reducedMotion:'reduce'})
  await page.getByRole('button',{name:'Center',exact:true}).click()
  const settled=await map.screenshot()
  await page.waitForTimeout(240)
  expect((await map.screenshot()).equals(settled)).toBe(true)
})
