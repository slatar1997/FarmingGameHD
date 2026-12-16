import { expect, test } from '@playwright/test'

test('an interrupted save transaction leaves the previous primary available',async({page})=>{
  await page.addInitScript(()=>{
    const original=IDBObjectStore.prototype.put
    let fail=false
    window.addEventListener('interrupt-next-farm-write',()=>{fail=true})
    IDBObjectStore.prototype.put=function(this:IDBObjectStore,value:unknown,key?:IDBValidKey) {
      const request=original.call(this,value,key)
      if(fail&&this.name==='snapshots'&&key==='primary'){
        this.transaction.abort()
      }
      return request
    }
  })
  await page.goto('/')
  await expect.poll(()=>page.evaluate(async()=>{
    const db=await new Promise<IDBDatabase>((resolve,reject)=>{
      const request=indexedDB.open('farm-village',1)
      request.onsuccess=()=>resolve(request.result)
      request.onerror=()=>reject(request.error)
    })
    return new Promise<number>((resolve,reject)=>{
      const get=db.transaction('snapshots').objectStore('snapshots').get('primary')
      get.onsuccess=()=>{resolve(get.result?.game.coins??0);db.close()}
      get.onerror=()=>reject(get.error)
    })
  })).toBe(500)
  await page.evaluate(()=>window.dispatchEvent(new Event('interrupt-next-farm-write')))
  await page.getByRole('button',{name:'Warehouse',exact:true}).click()
  await page.getByRole('button',{name:'Sell Wheat',exact:true}).click()
  await expect(page.getByText('Could not save to this device.')).toBeVisible()
  await page.getByRole('button',{name:'Settings',exact:true}).click()
  await page.getByRole('button',{name:'New Game',exact:true}).click()
  await page.getByRole('button',{name:'Create farm',exact:true}).click()
  await expect(page.getByText('Could not open this save. Your farm data was kept.')).toBeVisible()
  await expect(page.locator('.farm-details').first()).toContainText('Farm 1')
  await page.reload()
  await expect(page.locator('.map-hud')).toContainText('500')
  await page.getByRole('button',{name:'Warehouse',exact:true}).click()
  await expect(page.locator('.item-row').filter({hasText:'Wheat'})).toContainText('6 ×')
})
