import { expect, test } from '@playwright/test'
import { project } from '../src/game/core/grid'

test('feeds a chicken, collects one egg and starts no automatic second cycle',async({page})=>{
  await page.clock.install()
  await page.goto('/')
  const canvas=page.locator('canvas')
  const at=project({x:28,y:24})
  const center=project({x:24.5,y:24.5})
  await canvas.click({position:{x:422+(at.x-center.x)*390/610,y:195+(at.y-center.y)*390/610}})
  await expect(page.getByRole('heading',{name:'Chicken coop'})).toBeVisible()
  const hen=page.locator('.item-row').filter({hasText:'Chicken 1'})
  await hen.getByRole('button',{name:'Feed'}).click()
  await expect(hen.getByRole('button',{name:'Feed'})).toBeDisabled()
  await page.clock.fastForward(121000)
  await hen.getByRole('button',{name:'Collect'}).click()
  await expect(hen.getByText('Hungry')).toBeVisible()
  await page.clock.fastForward(121000)
  await expect(hen.getByRole('button',{name:'Collect'})).toHaveCount(0)
  await page.getByRole('button',{name:'Warehouse',exact:true}).click()
  await expect(page.locator('.item-row').filter({hasText:'Egg'})).toContainText('1 ×')
})
