import { expect, test, type Page } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { starterSave } from './fixtures/farm'

async function seedDamagedFarm(page:Page,backup:unknown){
  await page.goto('/farm-192.png')
  await page.evaluate(async game=>{
    const db=await new Promise<IDBDatabase>((resolve,reject)=>{
      const open=indexedDB.open('farm-village',1)
      open.onupgradeneeded=()=>open.result.createObjectStore('snapshots')
      open.onsuccess=()=>resolve(open.result)
      open.onerror=()=>reject(open.error)
    })
    await new Promise<void>((resolve,reject)=>{
      const writes=db.transaction('snapshots','readwrite')
      writes.objectStore('snapshots').put({revision:4,game:{schemaVersion:1,coins:-1}},'primary')
      writes.objectStore('snapshots').put({revision:3,game},'backup')
      writes.oncomplete=()=>resolve()
      writes.onerror=()=>reject(writes.error)
    })
    db.close()
  },backup)
}

test('opens the last known good save after primary corruption',async({page},info)=>{
  await seedDamagedFarm(page,{...starterSave(Date.now()),coins:735})
  await page.addInitScript(()=>{
    const open=IDBFactory.prototype.open
    const handler=Object.getOwnPropertyDescriptor(IDBRequest.prototype,'onsuccess')!
    IDBFactory.prototype.open=function(name,version){
      const request=open.call(this,name,version)
      if(name==='farm-village') Object.defineProperty(request,'onsuccess',{
        set(callback){handler.set!.call(request,(event:Event)=>setTimeout(()=>callback.call(request,event),1000))}
      })
      return request
    }
  })
  await page.goto('/')
  await expect(page.getByText('Loading saved farm…')).toBeVisible()
  await page.screenshot({path:info.outputPath('loading.png')})
  await expect(page.getByText('Recovered the last good backup.')).toBeVisible()
  await expect(page.locator('.map-hud')).toContainText('735')
  await page.getByRole('button',{name:'Settings',exact:true}).click()
  await page.getByRole('region',{name:'Save management'}).getByText('Recovered the last good backup.').scrollIntoViewIfNeeded()
  await page.screenshot({path:info.outputPath('backup-recovery.png'),animations:'disabled'})
  await page.getByRole('button',{name:'Close panel'}).click()
  await page.getByRole('button',{name:'Warehouse',exact:true}).click()
  await page.getByRole('button',{name:'Sell Wheat',exact:true}).click()
  await expect(page.locator('.map-hud')).toContainText('758')
})


test('keeps an unreadable active farm available for export until a player chooses recovery',async({page},info)=>{
  await seedDamagedFarm(page,{schemaVersion:1,coins:-2})
  await page.goto('/')
  await expect(page.getByText('Save could not be opened. Export recovery data in Settings.')).toBeVisible()
  await expect(page.getByRole('button',{name:'Save Game',exact:true})).toBeDisabled()
  const recovery=page.getByRole('button',{name:'Export recovery data',exact:true})
  await recovery.scrollIntoViewIfNeeded()
  await page.screenshot({path:info.outputPath('unreadable-farm.png'),animations:'disabled'})
  const [exported]=await Promise.all([page.waitForEvent('download'),recovery.click()])
  expect(JSON.parse(await readFile((await exported.path())!,'utf-8'))).toEqual({schemaVersion:1,coins:-1})
  await page.getByRole('button',{name:'New Game',exact:true}).click()
  await page.getByRole('button',{name:'Create farm',exact:true}).click()
  await expect(page.getByText('Save could not be opened. Export recovery data in Settings.')).toHaveCount(0)
  await page.getByRole('button',{name:'Settings',exact:true}).click()
  await page.getByRole('button',{name:'Load Game',exact:true}).click()
  await expect(page.getByRole('button',{name:'Load Farm 1',exact:true})).toBeVisible()
  await expect(page.locator('.map-hud')).toContainText('500')
})
