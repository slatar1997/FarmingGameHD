import { expect, test } from '@playwright/test'

test('renders the farm, picks a plot and gates portrait gameplay', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  await page.goto('/')
  const canvas = page.locator('canvas')
  await expect(canvas).toBeVisible()
  await expect(page.getByRole('alert')).toHaveCount(0)
  const bounds = (await canvas.boundingBox())!
  await canvas.click({ position: { x: bounds.width/2-15, y: bounds.height/2 } })
  await expect(page.locator('[data-selection]')).toHaveText('Garden plot')
  await page.getByRole('button', { name: 'Zoom in' }).click()
  await page.getByRole('button', { name: 'Center' }).click()
  await page.mouse.move(450, 210)
  await page.mouse.down()
  await page.mouse.move(560, 270, { steps: 8 })
  await page.mouse.up()
  await expect(page.locator('[data-selection]')).toHaveText('Garden plot')
  await page.setViewportSize({ width: 390, height: 844 })
  await expect(page.getByText('Turn your device')).toBeVisible()
  await expect(canvas).toBeHidden()
  await page.setViewportSize({ width: 844, height: 390 })
  await expect(canvas).toBeVisible()
  await page.getByRole('button', { name: 'Center' }).click()
  await page.screenshot({ path: 'test-results/phase2-landscape.png' })
  expect(errors).toEqual([])
})
