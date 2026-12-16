import { expect, test } from '@playwright/test'

test('production preview caches the app and restores a queued job across an offline reload', async ({ page, context }) => {
  await page.clock.install()
  await page.goto('/')
  await page.getByRole('button',{name:'Settings',exact:true}).click()
  await expect(page.getByText('Ready to play offline')).toBeVisible()
  await page.evaluate(()=>navigator.serviceWorker.ready)
  await page.getByRole('button',{name:'Close panel'}).click()
  const canvas=page.locator('canvas')
  await canvas.click({position:{x:268,y:195}})
  await expect(page.getByRole('heading',{name:'Feed mill'})).toBeVisible()
  await page.getByRole('button',{name:'Make Chicken feed',exact:true}).click()
  await expect(page.getByRole('button',{name:'Collect',exact:true})).toBeDisabled()
  await expect.poll(() => page.evaluate(()=>new Promise<number>((resolve,reject)=>{
    const open=indexedDB.open('farm-village',1)
    open.onerror=()=>reject(open.error)
    open.onsuccess=()=>{
      const request=open.result.transaction('snapshots').objectStore('snapshots').get('primary')
      request.onsuccess=()=>{
        resolve(request.result?.game.objects.find((item:{id:string})=>item.id==='starter-mill')?.jobs.length??0)
        open.result.close()
      }
      request.onerror=()=>reject(request.error)
    }
  }))).toBe(1)
  await context.setOffline(true)
  await page.clock.fastForward(35000)
  await page.reload()
  await expect(page.getByText('Ready since your last visit: 1')).toBeVisible()
  await canvas.click({position:{x:268,y:195}})
  await page.getByRole('button',{name:'Collect',exact:true}).click()
  await page.getByRole('button',{name:'Warehouse',exact:true}).click()
  await expect(page.locator('.item-row').filter({hasText:'Chicken feed'})).toContainText('5 ×')
})
test('only one tab writes and invalid imports leave the active farm intact', async ({ page,context }) => {
  await page.goto('/')
  await page.getByRole('button',{name:'Settings',exact:true}).click()
  await page.locator('input[type=file]').setInputFiles({name:'invalid.json',mimeType:'application/json',buffer:Buffer.from('{"schemaVersion":1}')})
  await expect(page.getByText('Invalid save file.')).toBeVisible()
  const second=await context.newPage()
  await second.goto('/')
  await expect(second.getByText('This farm is open in another tab.')).toBeVisible()
  await second.getByRole('button',{name:'Settings',exact:true}).click()
  await expect(second.locator('input[type=file]')).toBeDisabled()
  await expect(second.getByRole('button',{name:'Save Game',exact:true})).toBeDisabled()
  await expect(second.getByRole('button',{name:'New Game',exact:true})).toBeDisabled()
  await second.close()
})
