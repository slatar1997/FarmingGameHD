import { expect, test } from '@playwright/test'
import { developedFarm, originalFarmId, slotInfo, writeSaveRecords } from './fixtures/recoveryFarm'

test.use({deviceScaleFactor:2})

test('keeps resolution modes, stops hidden rendering and restores an actual WebGL context',async({page})=>{
  await page.addInitScript(()=>{
    let frames=0
    const clear=WebGL2RenderingContext.prototype.clear
    WebGL2RenderingContext.prototype.clear=function(...args){
      frames++
      return clear.apply(this,args)
    }
    Object.defineProperty(window,'renderSubmissions',{get:()=>frames})
  })
  const submitted=()=>page.evaluate(()=>Reflect.get(window,'renderSubmissions') as number)
  const farm=developedFarm()
  await page.goto('/farm-192.png')
  await writeSaveRecords(page,{primary:{revision:3,slotId:originalFarmId,game:farm},
    'farm-session':{active:originalFarmId,slots:[slotInfo(farm)]}})
  await page.goto('/')
  const canvas=page.locator('canvas')
  await expect(canvas).toHaveAttribute('data-renderer','webgl')
  await expect.poll(submitted).toBeGreaterThan(0)
  const scale=()=>canvas.evaluate((node:HTMLCanvasElement)=>node.width/node.clientWidth)
  await expect.poll(scale).toBe(1.5)
  const settings=page.getByRole('button',{name:'Settings',exact:true})
  await settings.click()
  const quality=page.getByRole('combobox',{name:'Graphics quality'})
  await quality.selectOption('low')
  await expect.poll(scale).toBe(1)
  await quality.selectOption('medium')
  await expect.poll(scale).toBe(1.5)
  await quality.selectOption('high')
  await expect.poll(scale).toBe(2)
  await quality.selectOption('auto')
  await page.getByRole('button',{name:'Close panel'}).click()
  await page.evaluate(()=>{
    Object.defineProperty(document,'hidden',{configurable:true,get:()=>true})
    document.dispatchEvent(new Event('visibilitychange'))
  })
  const hidden=await submitted()
  await page.waitForTimeout(230)
  expect(await submitted()).toBe(hidden)
  await page.evaluate(()=>{
    Reflect.deleteProperty(document,'hidden')
    document.dispatchEvent(new Event('visibilitychange'))
  })
  await expect.poll(submitted).toBeGreaterThan(hidden)
  await canvas.evaluate((node:HTMLCanvasElement)=>{
    const extension=node.getContext('webgl2')?.getExtension('WEBGL_lose_context')
    if(!extension) throw new Error('The Chromium test needs WEBGL_lose_context')
    Reflect.set(window,'farmContextExtension',extension)
    extension.loseContext()
  })
  await expect(page.getByText('The graphics context was interrupted.',{exact:false})).toBeVisible()
  await expect.poll(()=>canvas.evaluate((node:HTMLCanvasElement)=>node.getContext('webgl2')?.isContextLost())).toBe(true)
  const lost=await submitted()
  await page.evaluate(()=>Reflect.get(window,'farmContextExtension').restoreContext())
  await expect(page.getByText('The graphics context was interrupted.',{exact:false})).toBeHidden()
  await expect.poll(submitted).toBeGreaterThan(lost)
  await expect(page.getByRole('button',{name:/Inspect Chicken coop/})).toBeVisible()
})

test('commits the newest farm in a sale burst and keeps a valid earlier backup',async({page})=>{
  await page.addInitScript(()=>{
    const put=IDBObjectStore.prototype.put
    const revisions:number[]=[]
    Reflect.set(window,'farmWriteRevisions',revisions)
    IDBObjectStore.prototype.put=function(value:unknown,key?:IDBValidKey){
      if(this.name==='snapshots'&&key==='primary'){
        const revision=(value as {revision:number}).revision
        this.transaction.addEventListener('complete',()=>revisions.push(revision))
      }
      return put.call(this,value,key)
    }
  })
  await page.goto('/')
  const revisions=()=>page.evaluate(()=>Reflect.get(window,'farmWriteRevisions') as number[])
  await expect.poll(async()=>(await revisions()).length).toBe(1)
  await page.getByRole('button',{name:'Warehouse',exact:true}).click()
  await page.getByRole('button',{name:'Sell Wheat',exact:true}).evaluate((button:HTMLButtonElement)=>{
    for(let i=0;i<6;i++) button.click()
  })
  const snapshots=()=>page.evaluate(async()=>{
    const database=await new Promise<IDBDatabase>((resolve,reject)=>{
      const open=indexedDB.open('farm-village',1)
      open.onsuccess=()=>resolve(open.result)
      open.onerror=()=>reject(open.error)
    })
    const store=database.transaction('snapshots').objectStore('snapshots')
    const read=(key:string)=>new Promise<number>((resolve,reject)=>{
      const request=store.get(key)
      request.onsuccess=()=>resolve(request.result?.game.coins)
      request.onerror=()=>reject(request.error)
    })
    try{return await Promise.all([read('primary'),read('backup')])}finally{database.close()}
  })
  await expect.poll(snapshots).toEqual([538,523])
  expect(await revisions()).toEqual([1,2,3])
  await page.reload()
  await expect(page.locator('.map-hud')).toContainText('538')
})
