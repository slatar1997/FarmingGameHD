import { expect, test, type Page } from '@playwright/test'
import { climateAt, climateEpoch, seasonLength, type Weather } from '../src/game/core/climate'
import { project } from '../src/game/core/grid'
import { starterSave } from './fixtures/farm'

const output=process.env.CLIMATE_CAPTURE??'test-results/climate'
const button=(page:Page,name:string)=>page.getByRole('button',{name,exact:true})
const close=(page:Page)=>button(page,'Close panel').click()
function findWeather(id:Weather){
  for(let time=climateEpoch;time<climateEpoch+seasonLength*64;){
    const event=climateAt(time)
    if(event.weather===id) return event
    time=event.end
  }
  throw Error(id+' fixture unavailable')
}
function screen(x:number,y:number,width:number,height:number){
  const zoom=Math.max(.45,Math.min(1.2,width/890,height/610))
  const center=project({x:24.5,y:24.5}), tile=project({x,y})
  return {x:width/2+(tile.x-center.x)*zoom,y:height/2+(tile.y-center.y)*zoom}
}
async function importGame(page:Page,game:ReturnType<typeof starterSave>){
  await button(page,'Settings').click()
  await page.locator('input[type=file]').setInputFiles({name:'climate-fixture.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(game))})
  await button(page,'Replace farm').click()
  await expect(page.getByText('Save restored.',{exact:true})).toBeVisible()
  await close(page)
}
test.use({hasTouch:true,isMobile:true})

test('preserves weather on reload, advances offline, and shows four seasons and rain and snow in landscape',async({page,context})=>{
  await page.setViewportSize({width:568,height:320})
  const start=climateEpoch+60_000
  await page.clock.install({time:start})
  await page.goto('/')
  const badge=button(page,'Weather and seasons')
  const environment=page.locator('.farm-environment')
  await page.waitForFunction(()=>navigator.serviceWorker.controller!==null)
  await badge.tap()
  const seasonHeader=page.locator(".climate-details .section-caption").last()
  await expect(seasonHeader).toContainText("Spring")
  await expect(seasonHeader.locator("b")).toHaveText(/^3:5[89]:[0-5][0-9]$/)
  await expect(page.getByText("Each season lasts 4 real-time hours.")).toBeVisible()
  await close(page)
  const saved=(await badge.getAttribute('aria-description'))!.split(' · ').slice(0,2)
  await page.reload()
  expect((await badge.getAttribute('aria-description'))!.split(' · ').slice(0,2)).toEqual(saved)
  await context.setOffline(true)
  const frames=['spring','summer','autumn','winter'].map((name,index)=>({name,time:start+index*seasonLength}))
  // Find rain/snow after the four-season run without moving the wall clock backward.
  for(const id of ['rain','snow'] as const){
    for(let time=frames.at(-1)!.time+1000;;){
      const stage=climateAt(time)
      if(stage.weather===id){frames.push({name:id,time:Math.max(time,stage.start+1000)});break}
      time=stage.end
    }
  }
  for(const frame of frames){
    await page.clock.setSystemTime(frame.time)
    await page.reload()
    const event=climateAt(frame.time)
    await expect(environment).toHaveAttribute('data-season',event.season)
    await expect(environment).toHaveAttribute('data-weather',event.weather)
    if(frame.name==='rain'||frame.name==='snow'){
      await expect(environment.locator('.climate-particles i').first()).toBeAttached()
    }
    await page.screenshot({path:`${output}/568-${frame.name}.png`})
  }
  await badge.tap()
  const panel=page.getByRole('region',{name:'Weather and seasons'})
  await expect(panel.getByText('Animal production speed -5%')).toBeVisible()
  await expect(panel.getByText('Food processing speed +10%')).toBeVisible()
  await close(page)
  await button(page,'Settings').click()
  await page.getByRole('combobox',{name:'Graphics quality'}).selectOption('low')
  await close(page)
  expect(await environment.locator('.climate-particles i').count()).toBeLessThanOrEqual(12)
  await page.emulateMedia({reducedMotion:'reduce'})
  await expect(environment.locator('.climate-particles')).toHaveCount(0)
  await button(page,'Switch language').tap()
  await button(page,'อากาศและฤดูกาล').tap()
  await expect(page.getByText('ความเร็วการผลิตของสัตว์ -5%')).toBeVisible()
  await page.screenshot({path:output+'/568-snow-th.png'})
})

test('clears a natural tree, builds on its tile and keeps the clearing through a season change',async({page})=>{
  const time=climateEpoch+120_000
  await page.clock.install({time})
  await page.setViewportSize({width:932,height:430})
  await page.goto('/')
  await expect(page.getByRole('button',{name:'Inspect Farmhouse'})).toBeVisible()
  const tree=screen(20,22,932,430)
  await page.touchscreen.tap(tree.x,tree.y-22)
  await expect(page.getByRole('heading',{name:'Natural tree'})).toBeVisible()
  await expect(page.getByRole('region',{name:'Natural tree'})).toHaveCSS('opacity','1')
  await page.screenshot({path:output+'/932-tree.png'})
  const chop=button(page,'Chop tree · 3 wood')
  await chop.tap()
  await expect(page.locator('.notice')).toContainText('Wood gathered')
  await expect(page.getByRole('heading',{name:'Natural tree'})).toHaveCount(0)
  await button(page,'Warehouse').click()
  await button(page,'Material Storage').tap()
  await expect(page.locator('.stock-card').filter({hasText:'Wood'})).toContainText('3 ×')
  await close(page)
  await button(page,'Menu').click()
  await button(page,'Build').click()
  await page.locator('.building-card').filter({hasText:'Garden plot'}).getByRole('button',{name:'Place',exact:true}).click()
  await page.touchscreen.tap(tree.x,tree.y)
  await expect(button(page,'Confirm')).toBeEnabled()
  await button(page,'Confirm').tap()
  await page.clock.runFor(1200)
  await page.clock.setSystemTime(time+seasonLength)
  await page.reload()
  await expect(page.getByRole('button',{name:'Inspect Farmhouse'})).toBeVisible()
  await page.touchscreen.tap(tree.x,tree.y)
  await expect(page.getByRole('heading',{name:'Garden plot'})).toBeVisible()
})

test('tracks a general planting quest by swipe and replaces its slot after an offline minute',async({page,context})=>{
  const time=climateEpoch+300_000
  await page.clock.install({time})
  await page.goto('/')
  const game:ReturnType<typeof starterSave>={...starterSave(time),quests:[
    {revision:1,availableAt:time,goal:{kind:'planted',baseline:0,level:1}},
    {revision:1,availableAt:time,goal:{kind:'fed',baseline:0,level:1}},
    {revision:1,availableAt:time,goal:{kind:'woodGathered',baseline:0,level:1}},
  ]}
  await importGame(page,game)
  await button(page,'Plant').click()
  await button(page,'Wheat').click()
  const finger=await context.newCDPSession(page)
  const bounds=page.viewportSize()!
  const touch=(x:number,y:number)=>({...screen(x,y,bounds.width,bounds.height),id:1})
  await finger.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[touch(24,25)]})
  for(const [x,y] of [[26,25],[26,26],[25,26]])
    await finger.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[touch(x,y)]})
  await finger.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
  await expect(button(page,'Seeds for Wheat')).toHaveAttribute('aria-description','1 available')
  const quests=async()=>{
    await button(page,'Menu').click()
    await button(page,'Missions').click()
    await button(page,'Quests').click()
  }
  await quests()
  await expect(page.getByRole('progressbar',{name:'Goal progress'})).toHaveCount(3)
  await expect(page.getByRole('region',{name:'Missions'})).toHaveCSS('opacity','1')
  await page.screenshot({path:output+'/844-quests.png'})
  await button(page,'Claim').tap()
  await expect(page.getByText('Next quest',{exact:true})).toBeVisible()
  await expect(button(page,'Claim')).toHaveCount(0)
  await page.waitForFunction(()=>navigator.serviceWorker.controller!==null)
  await page.clock.runFor(1200)
  await context.setOffline(true)
  await page.clock.fastForward(61_000)
  await page.reload()
  await quests()
  await expect(page.getByRole('progressbar',{name:'Goal progress'})).toHaveCount(3)
  await expect(button(page,'Claim')).toHaveCount(0)
})

test('crossfades weather audio and releases retired loops before resuming from a hidden tab',async({page})=>{
  const rain=findWeather('rain')
  await page.clock.install({time:rain.start-15_000})
  await page.addInitScript(()=>{
    const original=AudioContext.prototype.createBufferSource
    const automation=AudioParam.prototype.linearRampToValueAtTime
    const state={loops:0,starts:0,stops:0,thunder:0,fades:[] as number[],context:null as AudioContext|null}
    Object.assign(window,{climateAudio:state})
    AudioContext.prototype.createBufferSource=function(){
      state.context=this
      const source=original.apply(this)
      const start=source.start.bind(source)
      const stop=source.stop.bind(source)
      source.start=(...args)=>{
        if(source.loop){
          state.loops++;state.starts++
          source.addEventListener('ended',()=>state.loops--)
        }else if(source.buffer&&Math.abs(source.buffer.duration-4)<.05) state.thunder++
        start(...args)
      }
      source.stop=(...args)=>{
        if(source.loop) state.stops++
        stop(...args)
      }
      return source
    }
    AudioParam.prototype.linearRampToValueAtTime=function(value,time){
      if(state.context) state.fades.push(time-state.context.currentTime)
      return automation.call(this,value,time)
    }
  })
  const sound=()=>page.evaluate(()=>{
    const state=Reflect.get(window,'climateAudio')
    return {loops:state.loops,starts:state.starts,stops:state.stops,thunder:state.thunder,fades:state.fades as number[],context:state.context?.state}
  })
  await page.goto('/')
  await button(page,'Plant').click()
  await expect.poll(async()=>(await sound()).loops).toBe(2)
  await page.clock.setSystemTime(rain.start+1500)
  await page.clock.runFor(1100)
  await expect.poll(async()=>(await sound()).starts).toBe(3)
  await expect.poll(async()=>(await sound()).stops).toBeGreaterThanOrEqual(1)
  expect((await sound()).fades.some(value=>value>=1&&value<=3)).toBe(true)
  await expect.poll(async()=>(await sound()).loops,{timeout:5000}).toBe(2)
  await page.evaluate(()=>{
    Object.defineProperty(document,'hidden',{configurable:true,value:true})
    document.dispatchEvent(new Event('visibilitychange'))
  })
  await expect.poll(async()=>(await sound()).context).toBe('suspended')
  await page.clock.setSystemTime(rain.end+1000)
  await page.evaluate(()=>{
    Object.defineProperty(document,'hidden',{configurable:true,value:false})
    document.dispatchEvent(new Event('visibilitychange'))
  })
  await expect.poll(async()=>(await sound()).context).toBe('running')
  await expect.poll(async()=>(await sound()).loops,{timeout:5000}).toBe(2)
  const environment=page.locator('.farm-environment')
  await expect(environment).toHaveAttribute('data-weather',climateAt(rain.end).weather)
  let storm=climateAt(rain.end)
  while(storm.weather!=='storm') storm=climateAt(storm.end)
  const thunderDownload=page.waitForResponse(response=>response.url().endsWith('/weather-thunder.mp3')&&response.ok())
  await page.clock.setSystemTime(storm.start+1000)
  await page.clock.runFor(1100)
  await thunderDownload
  await expect(environment).toHaveAttribute('data-weather','storm')
  expect((await sound()).thunder).toBe(0)
  await page.clock.fastForward(23000)
  await expect.poll(async()=>(await sound()).thunder).toBe(1)
})
