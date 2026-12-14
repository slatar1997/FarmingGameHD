import { expect, test } from '@playwright/test'

test('plays a crop cycle, sells and completes a delivery', async ({ page }) => {
  await page.clock.install()
  await page.goto('/')
  const canvas=page.locator('canvas')
  await expect(canvas).toBeVisible()
  const rect=(await canvas.boundingBox())!
  await canvas.click({position:{x:rect.width/2-15,y:rect.height/2}})
  await page.getByRole('button',{name:'Plant Wheat'}).click()
  await expect(page.getByRole('button',{name:'Harvest',exact:true}).last()).toBeDisabled()
  await page.clock.fastForward(31000)
  await page.getByRole('button',{name:'Harvest',exact:true}).last().click()
  await page.getByRole('button',{name:'Warehouse',exact:true}).click()
  await page.getByRole('button',{name:'Sell Wheat',exact:true}).click()
  await page.getByRole('button',{name:'Orders',exact:true}).click()
  const delivery=page.getByRole('button',{name:'Deliver',exact:true}).and(page.locator('button:enabled')).first()
  await expect(delivery).toBeVisible()
  await delivery.click()
  await expect(page.getByText('New delivery in', {exact:false})).toBeVisible()
  await page.getByRole('button',{name:'Missions',exact:true}).click()
  await expect(page.locator('.mission-list li.done')).toHaveCount(4)
  await page.screenshot({path:'test-results/phase4-landscape.png'})
})
