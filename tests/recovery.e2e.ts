import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, resolve, sep } from 'node:path'
import { expect, test } from '@playwright/test'
import { starterSave } from './fixtures/farm'

test('opens the last known good save after primary corruption',async({page})=>{
  await page.goto('/farm-192.png')
  const backup={...starterSave(Date.now()),coins:735}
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
  await page.goto('/')
  await expect(page.getByText('Recovered the last good backup.')).toBeVisible()
  await expect(page.locator('.map-hud')).toContainText('735')
  await page.getByRole('button',{name:'Warehouse',exact:true}).click()
  await page.getByRole('button',{name:'Sell Wheat',exact:true}).click()
  await expect(page.locator('.map-hud')).toContainText('758')
})

test('activating a new worker version keeps the saved farm',async({page})=>{
  let version=1
  const root=resolve('dist')
  const mimetypes:Record<string,string>={
    '.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json',
    '.webmanifest':'application/manifest+json','.webp':'image/webp','.png':'image/png','.woff2':'font/woff2','.woff':'font/woff',
  }
  const server=createServer(async(request,response)=>{
    const pathname=new URL(request.url??'/','http://localhost').pathname
    const path=resolve(root,'.'+(pathname==='/'?'/index.html':pathname))
    if(!path.startsWith(root+sep)){response.writeHead(404).end();return}
    try{
      const file=await readFile(path)
      response.setHeader('Content-Type',mimetypes[extname(path)]??'application/octet-stream')
      response.setHeader('Cache-Control','no-cache')
      if(pathname==='/sw.js') response.end(Buffer.concat([file,Buffer.from('\n/* worker '+version+' */\n')]))
      else response.end(file)
    }catch{response.writeHead(404).end()}
  })
  await new Promise<void>(resolve=>server.listen(0,'127.0.0.1',resolve))
  const address=server.address()
  if(!address||typeof address==='string') throw Error('Preview test needs a local TCP port.')
  try{
    await page.goto('http://127.0.0.1:'+address.port)
    await page.getByRole('button',{name:'Settings',exact:true}).click()
    await expect(page.getByText('Ready to play offline')).toBeVisible()
    await page.evaluate(()=>navigator.serviceWorker.ready)
    await page.getByRole('button',{name:'Close panel'}).click()
    await page.getByRole('button',{name:'Warehouse',exact:true}).click()
    await page.getByRole('button',{name:'Sell Wheat',exact:true}).click()
    await expect(page.locator('.map-hud')).toContainText('523')
    await page.getByRole('button',{name:'Close panel'}).click()
    await page.getByRole('button',{name:'Settings',exact:true}).click()
    version=2
    await page.evaluate(async()=>{await (await navigator.serviceWorker.ready).update()})
    const update=page.getByRole('button',{name:'Save and update'})
    await expect(update).toBeVisible()
    await Promise.all([page.waitForEvent('load'),update.click()])
    await expect(page.locator('.map-hud')).toContainText('523')
    await page.getByRole('button',{name:'Warehouse',exact:true}).click()
    await expect(page.locator('.item-row').filter({hasText:'Wheat'})).toContainText('5 ×')
  }finally{
    await page.close()
    await new Promise<void>(resolve=>server.close(()=>resolve()))
  }
})
