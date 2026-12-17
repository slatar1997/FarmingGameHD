import { expect, test, type Page } from '@playwright/test'
import { developedFarm, originalFarmId, slotInfo, storedFarm, writeSaveRecords } from './fixtures/recoveryFarm'

test.use({hasTouch:true,isMobile:true})

const button=(page:Page,name:string)=>page.getByRole('button',{name,exact:true})
const fixture=()=>{
  const game=developedFarm()
  return {game,slot:slotInfo(game),primary:{revision:12,slotId:originalFarmId,game}}
}
async function boot(page:Page,records:Record<string,unknown>={}){
  const {slot,primary}=fixture()
  await page.goto('/farm-192.png')
  await writeSaveRecords(page,{primary,'farm-session':{active:slot.id,slots:[slot]},...records})
  await page.goto('/')
  await expect(page.locator('.map-hud')).toBeVisible()
}
async function openStorage(page:Page){
  await button(page,'Settings').click()
  await page.getByText('Storage & performance',{exact:true}).click()
}

for(const mode of ['granted','denied','unsupported'] as const) test('reports storage protection '+mode,async({page})=>{
  await page.addInitScript(mode=>{
    let count=0, granted=false
    Object.defineProperty(navigator,'storage',{value:{
      estimate:async()=>({usage:5242880,quota:104857600}),
      ...(mode==='unsupported'?{}:{
        persisted:async()=>granted,
        persist:async()=>{count++;granted=mode==='granted'||count>1;return granted},
      }),
    }})
    Object.defineProperty(window,'persistenceRequests',{get:()=>count})
  },mode)
  await boot(page)
  await openStorage(page)
  const group=page.locator('.storage-performance')
  await expect(group.getByText(mode==='granted'?'Protected':mode==='denied'?'Not Granted':'Unsupported',{exact:true})).toBeVisible()
  await expect(group.getByText('5 MB',{exact:true})).toBeVisible()
  if(mode==='denied'){
    expect(await page.evaluate(()=>Reflect.get(window,'persistenceRequests'))).toBe(1)
    await page.reload()
    await openStorage(page)
    expect(await page.evaluate(()=>Reflect.get(window,'persistenceRequests'))).toBe(0)
    await button(page,'Request Storage Protection').click()
    await expect(group.getByText('Not Granted',{exact:true})).toBeVisible()
    expect(await page.evaluate(()=>Reflect.get(window,'persistenceRequests'))).toBe(1)
  }
})

test('rotates verified update checkpoints and preserves active caches and unresolved records',async({page,context})=>{
  await page.addInitScript(()=>{
    const key='farm-village/preferences'
    if(!localStorage.getItem(key)) localStorage.setItem(key,JSON.stringify({automaticMaintenance:false,autoFullscreen:false}))
  })
  const {slot,primary}=fixture()
  await boot(page,{
    backup:primary,
    'farm-preserved:update:unresolved':{slot,primary},
    'farm-preserved:update:quarantine':{slot,primary:{...primary,game:{schemaVersion:999}},completed:true},
    'farm-preserved:manual':{slot,primary},
    ...Object.fromEntries([1,2,3,4,5].map(n=>['farm-preserved:update:'+n,{slot:{...slot,savedAt:slot.savedAt+n},primary,completed:true}])),
  })
  await page.waitForFunction(()=>!!navigator.serviceWorker.controller)
  const legacy=await page.evaluate(async()=>{
    const registration=await navigator.serviceWorker.ready
    const name='workbox-precache-v2-'+registration.scope
    await (await caches.open(name)).put('/old-copy',new Response('obsolete'))
    await (await caches.open('unrelated-test')).put('/untouched',new Response('unrelated'))
    return name
  })
  await page.evaluate(()=>Object.defineProperty(document,'hidden',{configurable:true,value:false}))
  const observer=await context.newPage()
  await observer.goto('/farm-192.png')
  await openStorage(page)
  const cleanup=button(page,'Safe Cleanup')
  await cleanup.click()
  const message=page.getByText('Estimated save space reclaimed',{exact:false})
  await expect(message).toBeVisible()
  expect(await page.evaluate(name=>caches.has(name),legacy)).toBe(true)
  const stored=await storedFarm(page)
  expect(stored.keys.filter(key=>String(key).startsWith('farm-preserved:update:'))).toEqual([
    'farm-preserved:update:4','farm-preserved:update:5','farm-preserved:update:quarantine','farm-preserved:update:unresolved',
  ])
  expect(stored.primary).toEqual(primary)
  expect(stored.keys).toContain('farm-preserved:manual')
  await observer.close()
  await cleanup.click()
  await expect.poll(()=>page.evaluate(name=>caches.has(name),legacy)).toBe(false)
  expect(await page.evaluate(()=>caches.has('unrelated-test'))).toBe(true)
  await context.setOffline(true)
  await page.reload()
  await expect(page.locator('.map-hud')).toContainText('1,749')
  expect((await storedFarm(page)).index.active).toBe(slot.id)
})

test('a quota exception keeps the durable primary and offline progress',async({page})=>{
  await page.addInitScript(()=>{
    const put=IDBObjectStore.prototype.put
    let fail=false
    window.addEventListener('quota-test',()=>{fail=true})
    IDBObjectStore.prototype.put=function(value:unknown,key?:IDBValidKey){
      if(fail&&key==='primary') throw new DOMException('Injected quota failure','QuotaExceededError')
      return put.call(this,value,key)
    }
  })
  const {primary}=fixture()
  await boot(page)
  await page.evaluate(()=>window.dispatchEvent(new Event('quota-test')))
  await button(page,'Settings').click()
  await button(page,'Save Game').click()
  await expect(page.getByText('Could not save. Try again.',{exact:true})).toBeVisible()
  expect((await storedFarm(page)).primary).toEqual(primary)
  await page.reload()
  await expect(page.locator('.map-hud')).toContainText('1,749')
})

test('runs maintenance after startup without changing the saved farm',async({page})=>{
  const {primary,slot}=fixture()
  await boot(page,Object.fromEntries([1,2,3,4].map(n=>[
    'farm-preserved:update:automatic-'+n,{slot:{...slot,savedAt:slot.savedAt+n},primary,completed:true},
  ])))
  await expect.poll(async()=>(await storedFarm(page)).checkpoints.length,{timeout:12_000}).toBe(2)
  expect((await storedFarm(page)).primary).toEqual(primary)
  expect(await page.evaluate(()=>Number(localStorage.getItem('farm-village/storage-maintenance')))).toBeGreaterThan(0)
})
