import { createServer } from 'node:http'
import { existsSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { extname, resolve, sep } from 'node:path'
import { developedFarm, originalFarmId, savedTime, slotInfo, storedFarm, writeSaveRecords } from './fixtures/recoveryFarm'
import { chromium, expect, test } from '@playwright/test'

const pages='/FarmingGameHD/'
const rootA=process.env.FARM_BUILD_A
const rootB=process.env.FARM_BUILD_B
test.skip(!rootA||!rootB||!existsSync(rootA)||!existsSync(rootB),'Two production Pages builds are required.')

test('checks fresh metadata, retries a failed download and resumes the same active farm in a distinct Pages build',async({page:initialPage,context:initialContext},testInfo)=>{
  test.setTimeout(120_000)
  const reopenBrowser=process.env.FARM_CLOSE_DURING_UPDATE==='1'
  const transactional=reopenBrowser||process.env.FARM_CHECKPOINT_UPDATE==='1'
  const launchProfile=()=>chromium.launchPersistentContext(testInfo.outputPath('update-profile'),{
    executablePath:process.env.CHROMIUM_PATH||(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),
    viewport:{width:844,height:390},args:['--no-sandbox','--enable-unsafe-swiftshader'],
  })
  let context=reopenBrowser?await launchProfile():initialContext
  let page=reopenBrowser?context.pages()[0]:initialPage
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
  let gatedDownloads=0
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
      if(downloadGate){
        gatedDownloads++
        await downloadGate
        if(failDownload){response.destroy();return}
      }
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
  const game=developedFarm()
  const checkFarm=async()=>{
    const current=await storedFarm(page)
    expect(current.index.active).toBe(originalFarmId)
    for(const key of ['coins','level','xp','stock','objects','herd','stats','quests'] as const)
      expect(current.primary.game[key]).toEqual(game[key])
    expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('farm-village/preferences')!).quality)).toBe('low')
    return current
  }
  const configureFaults=()=>context.addInitScript(()=>{
    const put=IDBObjectStore.prototype.put
    let interrupt=false
    window.addEventListener('fail-farm-save',()=>{interrupt=true})
    window.addEventListener('allow-farm-save',()=>{interrupt=false})
    let activationBlocked=false
    window.addEventListener('block-farm-activation',()=>{activationBlocked=true})
    window.addEventListener('allow-farm-activation',()=>{activationBlocked=false})
    const post=ServiceWorker.prototype.postMessage
    ServiceWorker.prototype.postMessage=function(message:unknown,options?:unknown){
      if(activationBlocked&&(message as {type?:string})?.type==='SKIP_WAITING') throw Error('Activation test interruption')
      Reflect.apply(post,this,options===undefined?[message]:[message,options])
    }
    IDBObjectStore.prototype.put=function(value:unknown,key?:IDBValidKey){
      const request=put.call(this,value,key)
      if(interrupt&&this.name==='snapshots'&&key==='primary') this.transaction.abort()
      return request
    }
  })
  let navigations=0
  const countNavigation=()=>page.on('framenavigated',frame=>{if(frame===page.mainFrame()) navigations++})
  try{
    await configureFaults()
    await page.clock.install({time:savedTime})
    await page.goto(url+'farm-192.png')
    await writeSaveRecords(page,{primary:{revision:10,game},'farm-session':{active:originalFarmId,slots:[slotInfo(game)]}})
    await page.evaluate(()=>localStorage.setItem('farm-village/preferences',JSON.stringify({quality:'low',autoFullscreen:false})))
    countNavigation()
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
    await checkFarm()
    await expect(page.locator('.farm-details').first()).toContainText('Orchard Farm')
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
    await checkFarm()

    failDownload=false
    if(transactional){
      for(const closeTab of reopenBrowser?[true]:[false,true]){
        gatedDownloads=0
        downloadGate=new Promise<void>(resolve=>{finishDownload=resolve})
        await choose('Update Game').click()
        await expect.poll(()=>gatedDownloads).toBeGreaterThan(0)
        expect((await checkFarm()).checkpoints.some(copy=>copy.slot.id===originalFarmId&&copy.primary.game.level===8)).toBe(true)
        failDownload=true
        if(!closeTab) await context.setOffline(true)
        finishDownload?.()
        if(reopenBrowser){
          await context.close()
          context=await launchProfile()
          page=context.pages()[0]
          await page.clock.install({time:savedTime})
          await page.goto(url)
          await expect(page.locator('.map-hud')).toContainText('1,749')
          await checkFarm()
          return
        }
        if(closeTab){
          await page.close()
          page=await context.newPage()
          await page.clock.install({time:savedTime})
          countNavigation()
          await page.goto(url)
        }else await page.reload()
        downloadGate=undefined
        failDownload=false
        await checkFarm()
        await context.setOffline(false)
        await settings()
        await check()
      }
    }
    await page.evaluate(()=>window.dispatchEvent(new Event('fail-farm-save')))
    await choose('Update Game').click()
    await expect(page.getByText('Update failed. Your farm could not be verified on disk.')).toBeVisible({timeout:15_000})
    await checkFarm()
    await page.evaluate(()=>window.dispatchEvent(new Event('allow-farm-save')))
    if(transactional){
      await page.evaluate(()=>window.dispatchEvent(new Event('block-farm-activation')))
      await choose('Update Game').click()
      await expect(page.getByText('Update failed. The browser could not activate the update. Your save backup was kept.')).toBeVisible()
      await checkFarm()
      await expect(page.locator('[data-build-id]')).toHaveText(buildA.id)
      await page.evaluate(()=>window.dispatchEvent(new Event('allow-farm-activation')))
    }
    const beforeReload=navigations
    await choose('Update Game').click()
    await expect(page.getByText('Update completed.')).toBeVisible({timeout:15_000})
    expect(navigations).toBe(beforeReload+1)
    await checkFarm()
    expect(await page.evaluate(async old=>!!await caches.match('/FarmingGameHD/'+old),previousEntry)).toBe(false)
    expect(await page.evaluate(()=>caches.has('legacy-version-cache'))).toBe(true)
    await settings()
    await expect(page.locator('[data-build-id]')).toHaveText(buildB.id)
    await expect(page.locator('.farm-details').first()).toHaveAttribute('data-save-id',farmId!)
    await check()
    await expect(page.getByText('Latest published version installed.')).toBeVisible()
    expect(navigations).toBe(beforeReload+1)

    await context.setOffline(true)
    await page.reload()
    await checkFarm()
    await settings()
    await expect(page.locator('[data-build-id]')).toHaveText(buildB.id)
    await expect(page.locator('.farm-details').first()).toHaveAttribute('data-save-id',farmId!)
    await testInfo.attach('build transition',{contentType:'application/json',body:JSON.stringify({buildA,buildB,farmId,coins:1749,scope:pages})})
  }finally{
    finishDownload?.()
    if(reopenBrowser) await context.close()
    else await page.close()
    server.closeAllConnections()
    await new Promise<void>(done=>server.close(()=>done()))
  }
})
