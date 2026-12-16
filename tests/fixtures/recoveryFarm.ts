import type { Page } from '@playwright/test'
import { climateEpoch, climateReady, legacySeasonLength } from '../../src/game/core/climate'
import { starterSave, structure } from './farm'

export const originalFarmId='saved-farm-level-eight'
export const savedTime=climateEpoch+8*60*60_000

export function developedFarm(legacy=false){
  const game=starterSave(savedTime)
  game.level=8
  game.xp=11
  game.coins=1749
  game.stock={wheat:6,corn:8,chicken_feed:3,egg:2}
  game.herd[0].ready=savedTime+120_000
  game.herd[0].climate=1
  game.stats={planted:3}
  game.quests=[
    {revision:1,availableAt:savedTime,goal:{kind:'planted',baseline:1,level:8}},
    {revision:1,availableAt:savedTime,goal:{kind:'fed',baseline:0,level:8}},
    {revision:1,availableAt:savedTime,goal:{kind:'harvested',baseline:0,level:8}},
  ]
  const plot=game.objects.find(item=>item.id==='plot-1')!
  plot.plant={crop:'wheat',planted:savedTime,ready:climateReady(savedTime,30_000,'crop',legacy?legacySeasonLength:undefined),climate:1}
  const mill=game.objects.find(item=>item.id==='starter-mill')!
  mill.jobs=[{recipe:'chicken_feed',start:savedTime,end:savedTime+30_000,climate:1}]
  const bakery=structure('bakery-test','bakery',22,23)
  bakery.jobs=[{recipe:'bread',start:savedTime,end:climateReady(savedTime,45_000,'food',legacy?legacySeasonLength:undefined),climate:1}]
  game.objects.push(bakery,structure('yard-oak','decor_oak',24,23))
  return game
}

export async function writeSaveRecords(page:Page, records:Record<string,unknown>){
  await page.evaluate(async records=>{
    const db=await new Promise<IDBDatabase>((resolve,reject)=>{
      const open=indexedDB.open('farm-village',1)
      open.onupgradeneeded=()=>open.result.createObjectStore('snapshots')
      open.onsuccess=()=>resolve(open.result)
      open.onerror=()=>reject(open.error)
    })
    await new Promise<void>((resolve,reject)=>{
      const transaction=db.transaction('snapshots','readwrite')
      const store=transaction.objectStore('snapshots')
      for(const [key,value] of Object.entries(records)) store.put(value,key)
      transaction.oncomplete=()=>resolve()
      transaction.onabort=()=>reject(transaction.error)
    })
    db.close()
  },records)
}

export function slotInfo(game:ReturnType<typeof developedFarm>){
  return {id:originalFarmId,name:'Orchard Farm',level:game.level,createdAt:game.lastTime,savedAt:game.lastTime,schemaVersion:1}
}

export async function storedFarm(page:Page){
  return page.evaluate(async()=>{
    const db=await new Promise<IDBDatabase>((resolve,reject)=>{
      const open=indexedDB.open('farm-village',1)
      open.onsuccess=()=>resolve(open.result)
      open.onerror=()=>reject(open.error)
    })
    const store=db.transaction('snapshots').objectStore('snapshots')
    const get=<T>(req:IDBRequest<T>)=>new Promise<T>((resolve,reject)=>{
      req.onsuccess=()=>resolve(req.result)
      req.onerror=()=>reject(req.error)
    })
    const [primary,index,keys,ownership]=await Promise.all([
      get(store.get('primary')),get(store.get('farm-session')),get(store.getAllKeys()),get(store.get('farm-writer')),
    ])
    const checkpoints=await Promise.all(keys.filter(key=>String(key).startsWith('farm-preserved:update:')).map(key=>get(store.get(key))))
    const autosaves=await Promise.all(keys.filter(key=>String(key).startsWith('farm-preserved:auto:')).map(key=>get(store.get(key))))
    db.close()
    return {primary,index,keys,ownership,checkpoints,autosaves}
  })
}
