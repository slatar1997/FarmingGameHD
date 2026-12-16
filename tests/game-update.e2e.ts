import { createServer } from 'node:http'
import { existsSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { extname, resolve, sep } from 'node:path'
import { expect, test } from '@playwright/test'

const pages='/FarmingGameHD/'
const rootA=process.env.FARM_BUILD_A
const rootB=process.env.FARM_BUILD_B
test.skip(!rootA||!rootB||!existsSync(rootA)||!existsSync(rootB),'Two production Pages builds are required.')

test('checks fresh metadata, retries a failed download and resumes the same active farm in a distinct Pages build',async({page,context},testInfo)=>{
  test.setTimeout(75_000)
  const a=resolve(rootA!), b=resolve(rootB!)
  const buildA=JSON.parse(await readFile(a+'/version.json','utf-8'))
  const buildB=JSON.parse(await readFile(b+'/version.json','utf-8'))
  expect(buildA.id).not.toBe(buildB.id)
  const readEntry=async(root:string)=>(await readFile(root+'/index.html','utf-8')).match(/src="\/FarmingGameHD\/(assets\/index-[^"]+\.js)"/)?.[1]
  const previousEntry=await readEntry(a)
  const entry=await readEntry(b)
  if(!entry||!previousEntry) throw Error('Pages entry asset not found')
  let deployed=a
  let metadataPublished=true
  let failDownload=false
  let staleWorker=false
  let staleWorkerServed=false
  let deniedDownloads=0
  let downloadGate:Promise<void>|undefined
  let finishDownload:(()=>void)|undefined
  const types:Record<string,string>={'.js':'text/javascript','.html':'text/html','.json':'application/json',
    '.css':'text/css','.png':'image/png','.webp':'image/webp','.woff2':'font/woff2','.woff':'font/woff',
    '.webmanifest':'application/manifest+json','.mp3':'audio/mpeg','.wav':'audio/wav'}
  const server=createServer(async(request,response)=>{
    const url=new URL(request.url??'/','http://localhost')
    if(!url.pathname.startsWith(pages)){response.writeHead(404).end();return}
    const name=url.pathname.slice(pages.length)||'index.html'
    if(name==='version.json'&&!metadataPublished){response.writeHead(404).end();return}
    const legacyWorker=name==='worker-build-'+buildA.id+'.js'
    const staleScript=name==='sw.js'&&staleWorker&&!staleWorkerServed
    if(staleScript) staleWorkerServed=true
    const root=staleScript||legacyWorker||name==='version.json'&&!url.searchParams.has('check')?a:deployed
    const path=resolve(root,name)
    if(!path.startsWith(root+sep)){response.writeHead(404).end();return}
    if(root===b&&name===entry){
      if(failDownload){
        deniedDownloads++
        const content=await readFile(path)
        response.writeHead(200,{'Content-Type':'text/javascript','Content-Length':content.length})
        response.write(content.subarray(0,256),()=>response.destroy())
        return
      }
      await downloadGate
    }
    try{
      const content=await readFile(path)
      response.writeHead(200,{'Content-Type':types[extname(path)]??'application/octet-stream',
        'Cache-Control':name==='version.json'?'public,max-age=86400':'no-cache'})
      response.end(content)
    }catch{response.writeHead(404).end()}
  })
  await new Promise<void>(done=>server.listen(0,'127.0.0.1',done))
  const address=server.address()
  if(!address||typeof address==='string') throw Error('No test server')
  const url='http://127.0.0.1:'+address.port+pages
  const choose=(name:string)=>page.getByRole('button',{name,exact:true})
  const check=()=>choose('Check for Updates').click()
  const settings=()=>choose('Settings').click()
  const close=()=>choose('Close panel').click()
  const coin=(amount:number)=>expect(page.locator('.map-hud')).toContainText(String(amount))
  await page.addInitScript(()=>{
    const put=IDBObjectStore.prototype.put
    let interrupt=false
    window.addEventListener('fail-farm-save',()=>{interrupt=true})
    window.addEventListener('allow-farm-save',()=>{interrupt=false})
    IDBObjectStore.prototype.put=function(value:unknown,key?:IDBValidKey){
      const request=put.call(this,value,key)
      if(interrupt&&this.name==='snapshots'&&key==='primary') this.transaction.abort()
      return request
    }
  })
  let navigations=0
  page.on('framenavigated',frame=>{if(frame===page.mainFrame()) navigations++})
  try{
    await page.goto(url)
    await settings()
    await expect(page.locator('[data-build-id]')).toHaveText(buildA.id)
    await expect(page.getByText('Ready to play offline')).toBeVisible()
    await check()
    await expect(page.getByText('Latest published version installed.')).toBeVisible()
    expect(navigations).toBe(1)
    metadataPublished=false
    await check()
    await expect(page.getByText('No newer published build could be verified.')).toBeVisible()
    expect(navigations).toBe(1)
    metadataPublished=true
    // Put stale metadata in the HTTP and Cache Storage caches, the same URL without a nonce.
    await page.evaluate(async()=>{
      const cache=await caches.open('legacy-version-cache')
      await cache.add('/FarmingGameHD/version.json')
    })
    await choose('New Game').click()
    await choose('Create farm').click()
    await expect(choose('Settings')).toBeVisible()
    await choose('Warehouse').click()
    await choose('Sell Wheat').click()
    await coin(523)
    await close()
    await settings()
    await expect(page.locator('.farm-details').first()).toContainText('Farm 2')
    await page.locator('.farm-details').first().scrollIntoViewIfNeeded()
    await page.screenshot({path:testInfo.outputPath('continue-farm.png'),animations:'disabled'})
    const farmId=await page.locator('.farm-details').first().getAttribute('data-save-id')

    await context.setOffline(true)
    await check()
    await expect(page.getByText('No internet connection. Try again when online.')).toBeVisible()
    expect(navigations).toBe(1)
    await context.setOffline(false)
    deployed=b
    await choose('Retry update check').click()
    await expect(page.getByText('New version available.')).toBeVisible()
    await expect(page.getByText('Published '+buildB.version+' · '+buildB.id)).toBeVisible()
    await page.getByText('New version available.').scrollIntoViewIfNeeded()
    await page.screenshot({path:testInfo.outputPath('available-update.png'),animations:'disabled'})
    staleWorker=process.env.FARM_STALE_WORKER==='1'
    failDownload=true
    await choose('Update Game').click()
    await expect(page.getByText('Update failed. The download or cache setup did not finish.')).toBeVisible({timeout:50_000})
    expect(deniedDownloads).toBeGreaterThan(0)
    expect(staleWorkerServed).toBe(staleWorker)
    await expect(page.locator('[data-build-id]')).toHaveText(buildA.id)
    await coin(523)

    failDownload=false
    await page.evaluate(()=>window.dispatchEvent(new Event('fail-farm-save')))
    downloadGate=new Promise<void>(resolve=>{finishDownload=resolve})
    await choose('Update Game').click()
    await expect(page.getByText('Downloading update…')).toBeVisible()
    await page.getByText('Downloading update…').scrollIntoViewIfNeeded()
    await page.screenshot({path:testInfo.outputPath('download-in-progress.png'),animations:'disabled'})
    finishDownload?.()
    await expect(page.getByText('Update failed. Your farm could not be verified on disk.')).toBeVisible({timeout:15_000})
    expect(navigations).toBe(1)
    await page.evaluate(()=>window.dispatchEvent(new Event('allow-farm-save')))
    await choose('Update Game').click()
    await expect(page.getByText('Update completed.')).toBeVisible({timeout:15_000})
    expect(navigations).toBe(2)
    await coin(523)
    expect(await page.evaluate(async old=>!!await caches.match('/FarmingGameHD/'+old),previousEntry)).toBe(false)
    expect(await page.evaluate(()=>caches.has('legacy-version-cache'))).toBe(true)
    await settings()
    await expect(page.locator('[data-build-id]')).toHaveText(buildB.id)
    await expect(page.locator('.farm-details').first()).toHaveAttribute('data-save-id',farmId!)
    await check()
    await expect(page.getByText('Latest published version installed.')).toBeVisible()
    expect(navigations).toBe(2)

    await context.setOffline(true)
    await page.reload()
    await coin(523)
    await settings()
    await expect(page.locator('[data-build-id]')).toHaveText(buildB.id)
    await expect(page.locator('.farm-details').first()).toHaveAttribute('data-save-id',farmId!)
    await testInfo.attach('build transition',{contentType:'application/json',body:JSON.stringify({buildA,buildB,farmId,coins:523,scope:pages})})
  }finally{
    finishDownload?.()
    await page.close()
    await new Promise<void>(done=>server.close(()=>done()))
  }
})
