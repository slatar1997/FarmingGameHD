import { climateAt, climateEpoch } from '../src/game/core/climate'
import { expect, test, type Page } from '@playwright/test'
import { project } from '../src/game/core/grid'
import type { Game } from '../src/game/core/state'
import { starterSave, structure } from './fixtures/farm'

const captures=process.env.COAST_CAPTURES??'test-results/coast'
const button=(page:Page,name:string)=>page.getByRole('button',{name,exact:true})
const hub=async(page:Page)=>{
  await button(page,'Menu').click()
  await button(page,'Coast & trade').click()
}
const close=(page:Page)=>button(page,'Close panel').click()
async function tapTile(page:Page,x:number,y:number) {
  const box=(await page.locator('canvas').boundingBox())!
  const point=project({x,y}),center=project({x:24.5,y:24.5})
  const zoom=Math.max(.45,Math.min(1.2,box.width/890,box.height/610))
  await page.touchscreen.tap(box.x+box.width/2+(point.x-center.x)*zoom,box.y+box.height/2+(point.y-center.y)*zoom)
}
const top=(page:Page)=>page.locator('.sheet-body').evaluate(node=>{node.scrollTop=0})

async function importGame(page:Page,game:Game) {
  await button(page,'Settings').click()
  await page.locator('input[type=file]').setInputFiles({name:'coastal-farm.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(game))})
  await button(page,'Replace farm').click()
  await expect(page.getByText('Save restored.',{exact:true})).toBeVisible()
  await close(page)
}

test.use({hasTouch:true})

test('casts and reels on a compact phone, then cooks fish and interacts with a pet',async({page})=>{
  await page.setViewportSize({width:568,height:320})
  await page.clock.install({time:new Date('2026-05-01T12:00:00Z')})
  await page.goto('/')
  const game=starterSave(await page.evaluate(()=>Date.now()))
  game.level=18
  game.coins=5000
  game.stock={...game.stock,pond_perch:2,tomato:1,carrot:1,bread:2}
  game.objects.push(structure('test-bakery','bakery',22,23),structure('test-pets','pet_shelter',26,27))
  game.herd.push({id:'test-dog',species:'dog',shelter:'test-pets',bond:4})
  await importGame(page,game)
  await hub(page)
  await button(page,'Unlock').tap()
  await button(page,'Confirm').tap()
  await button(page,'Buy Crumb bait').tap()
  await button(page,'Cast line').tap()
  await expect(page.getByText(/Bite in/)).toBeVisible()
  await top(page)
  await page.screenshot({path:captures+'/568-fishing.png'})
  await page.clock.fastForward(26000)
  await button(page,'Reel in').tap()
  await expect(page.locator('.notice')).toContainText('Fish caught')
  await expect(page.getByText(/Cast again in/)).toBeVisible()
  await close(page)
  await page.setViewportSize({width:844,height:390})
  await button(page,'Center').tap()
  await tapTile(page,22.5,23.5)
  await expect(page.getByRole('heading',{name:'Bakery'})).toBeVisible()
  await button(page,'Make Fish stew').tap()
  await page.clock.fastForward(241000)
  await button(page,'Collect').tap()
  await close(page)
  await button(page,'Warehouse').tap()
  await expect(page.locator('.item-row').filter({hasText:'Fish stew'})).toContainText('1 ×')
  await close(page)
  await page.setViewportSize({width:932,height:430})
  await button(page,'Center').tap()
  await page.locator('[data-building="test-pets"]').tap()
  await button(page,'Feed').tap()
  await expect(page.getByText('Affection 6/6',{exact:true})).toBeVisible()
  await page.screenshot({path:captures+'/932-pets.png',animations:'disabled'})
  await button(page,'Claim pet gift').tap()
  await expect(button(page,'Claim pet gift')).toHaveCount(0)
  await button(page,'Play').tap()
  await expect(page.getByText('Affection 1/6',{exact:true})).toBeVisible()
})

test('loads and ships cargo, settles NPC sales and plays cached ambience offline',async({page,context})=>{
  await page.setViewportSize({width:844,height:390})
  let weather=climateAt(climateEpoch)
  while(weather.weather!=='rain') weather=climateAt(weather.end)
  await page.clock.install({time:weather.start+1000})
  await page.goto('/')
  await button(page,'Settings').click()
  await expect(page.getByText('Ready to play offline',{exact:true})).toBeVisible()
  await close(page)
  const time=await page.evaluate(()=>Date.now())
  const game=starterSave(time)
  game.coins=3000
  game.level=20
  game.stock.egg=2
  game.coast={shop:[],boat:{arrives:time,shipment:{lines:{wheat:3,corn:2,egg:1},cargo:{},departs:time+20*60_000}}}
  await importGame(page,game)
  await hub(page)
  await button(page,'Boat delivery').tap()
  await button(page,'Load one Wheat').tap()
  await expect(page.getByText(/1\/3 loaded/)).toBeVisible()
  await top(page)
  await page.screenshot({path:captures+'/844-boat.png',animations:'disabled'})
  for(const item of ['Wheat','Corn','Egg']) await button(page,'Load '+item).tap()
  await button(page,'Send boat').tap()
  await expect(page.getByText('Shipment delivered',{exact:true})).toBeVisible()
  await button(page,'Roadside shop').tap()
  await page.getByLabel('Item to list').selectOption('wheat')
  await page.getByLabel('Quantity',{exact:true}).fill('2')
  await button(page,'List goods').tap()
  await expect(page.getByText(/2 listed/)).toBeVisible()
  await page.getByText(/2 listed/).scrollIntoViewIfNeeded()
  await page.screenshot({path:captures+'/844-roadside.png',animations:'disabled'})
  await close(page)
  await button(page,'Settings').tap()
  await page.getByRole('checkbox',{name:'Weather ambience'}).check()
  await page.getByRole('checkbox',{name:'Reduce motion'}).check()
  await close(page)
  await context.setOffline(true)
  await page.clock.fastForward(300000)
  await page.reload()
  await expect(page.locator('.farm-environment')).toHaveAttribute('data-rain','true')
  await expect(page.locator('.climate-particles')).toHaveCount(0)
  expect(await page.evaluate(async()=>{
    const urls=['assets/coast-boat.png','assets/coast-rain.png','audio/cove-rain.wav']
    const responses=await Promise.all(urls.map(url=>fetch(url)))
    const wav=await responses[2].arrayBuffer()
    const audio=new OfflineAudioContext(1,1,16000)
    return responses.every(response=>response.ok) && (await audio.decodeAudioData(wav)).duration===8
  })).toBe(true)
  await hub(page)
  await button(page,'Boat delivery').tap()
  await button(page,'Claim shipment').tap()
  await expect(button(page,'Claim shipment')).toHaveCount(0)
  await button(page,'Roadside shop').tap()
  await button(page,'Collect 8 coins').tap()
  await expect(button(page,'Collect 8 coins')).toHaveCount(0)
  await close(page)
  await button(page,'Switch language').tap()
  await button(page,'เมนู').tap()
  await button(page,'ท่าเรือและค้าขาย').tap()
  await expect(page.getByRole('heading',{name:'ท่าเรือและค้าขาย'})).toBeVisible()
  await page.screenshot({path:captures+'/844-coast-th.png',animations:'disabled'})
})
