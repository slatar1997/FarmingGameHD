import { expect, test, type Page } from '@playwright/test'
import { climateAt, climateEpoch } from '../src/game/core/climate'
import { project } from '../src/game/core/grid'
import { starterSave, structure } from './fixtures/farm'

const captures=process.env.FX_CAPTURE??'test-results/motion'
const shot=(page:Page,name:string)=>page.screenshot({path:`${captures}/${name}.png`})
const button=(page:Page,name:string)=>page.getByRole('button',{name,exact:true})
async function screen(page:Page,x:number,y:number){
  const rect=(await page.locator('canvas').boundingBox())!
  const at=project({x,y}),center=project({x:24.5,y:24.5})
  const zoom=Math.max(.45,Math.min(1.2,rect.width/890,rect.height/610))
  return {x:rect.x+rect.width/2+(at.x-center.x)*zoom,y:rect.y+rect.height/2+(at.y-center.y)*zoom}
}
async function resize(page:Page,width:number,height:number){
  await page.setViewportSize({width,height})
  await button(page,'Center').click()
}
async function tap(page:Page,x:number,y:number){
  const at=await screen(page,x,y)
  await page.touchscreen.tap(at.x,at.y)
}

test.use({hasTouch:true})

test('shows bounded swipe effects, active machinery, collection and one delivery on five landscape sizes',async({page,context})=>{
  test.setTimeout(65000)
  let weather=climateAt(climateEpoch)
  while(weather.weather!=='sunny') weather=climateAt(weather.end)
  await page.clock.install({time:weather.start+1000})
  await page.goto('/')
  const client=await context.newCDPSession(page)
  const close=()=>button(page,'Close panel').click()
  await resize(page,568,320)
  await button(page,'Plant').click()
  await button(page,'Wheat').click()
  await tap(page,24,25)
  await shot(page,'568-plant')

  const sweep=async(from:{x:number;y:number},to:{x:number;y:number})=>{
    await client.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[from]})
    await client.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[to]})
    await client.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
  }
  await resize(page,640,360)
  await sweep(await screen(page,24,26),await screen(page,26,26))
  await shot(page,'640-swipe-plant')
  await button(page,'Plant').click()
  await page.clock.fastForward(31500)

  await resize(page,844,390)
  await sweep(await screen(page,24,26),await screen(page,26,26))
  const warehouse=page.locator('.reward-flight[data-reward="warehouse"]')
  await expect(warehouse).toHaveCount(1)
  await expect(warehouse).toContainText('+6')
  await shot(page,'844-swipe-harvest')
  await page.clock.fastForward(850)
  await expect(warehouse).toHaveCount(0)

  const mill=page.locator('[data-building="starter-mill"]')
  await expect(mill).toHaveAttribute('data-status','Idle')
  await shot(page,'844-machine-idle')
  await mill.click()
  await button(page,'Make Chicken feed').click()
  await close()
  await expect(mill).toHaveAttribute('data-status','Working')
  const canvas=page.locator('canvas')
  for(let frame=0;frame<6;frame++){
    await shot(page,`844-mill-frame-${frame}`)
    await page.clock.runFor(120)
  }
  const active=await canvas.screenshot()
  await page.clock.runFor(230)
  expect((await canvas.screenshot()).equals(active)).toBe(false)
  await page.clock.fastForward(31000)
  await expect(mill).toHaveAttribute('data-status','Ready')
  await expect(button(page,'Collect Chicken feed').locator('img')).toBeVisible()
  await shot(page,'844-machine-ready')
  await mill.click()
  await button(page,'Collect').click()
  await expect(warehouse).toContainText('+3')
  await close()

  await resize(page,932,430)
  await page.locator('[data-building="henhouse"]').click()
  await button(page,'Feed').first().click()
  await expect(page.getByText('Fed',{exact:true}).first()).toBeVisible()
  await close()
  for(let frame=0;frame<4;frame++){
    await shot(page,`932-feed-frame-${frame}`)
    await page.clock.runFor(145)
  }
  await page.clock.fastForward(121000)
  await page.locator('[data-building="henhouse"]').click()
  await button(page,'Collect').click()
  await expect(warehouse).toContainText('+1')
  await shot(page,'932-collect')
  await close()

  await resize(page,1024,768)
  await button(page,'Orders').click()
  const delivery=button(page,'Deliver').and(page.locator('button:enabled')).first()
  await expect(delivery).toBeVisible()
  await delivery.click()
  await expect(page.getByText('Delivered',{exact:true})).toBeVisible()
  const truck=page.locator('.truck-departure')
  await expect(truck).toBeVisible()
  await close()
  await expect(truck).toHaveCSS('opacity','1')
  await shot(page,'1024-delivery')
  await page.emulateMedia({reducedMotion:'reduce'})
  await expect(page.locator('.truck-departure')).toBeHidden()
  await expect(page.locator('.reward-flight')).toHaveCount(0)
  await expect(page.locator('.farm-environment')).toHaveAttribute('data-active','false')
  const scene=()=>canvas.screenshot({style:'.climate-badge strong { visibility: hidden }'})
  const settled=await scene()
  await page.clock.runFor(300)
  expect((await scene()).equals(settled)).toBe(true)
})

declare global {
  interface Window {
    observedAudio:{context?:AudioContext;loops:number;notes:number;gains:number[]}
    hideFarm?:boolean
  }
}

async function watchAudio(page:Page){
  await page.addInitScript(()=>{
    window.observedAudio={loops:0,notes:0,gains:[]}
    const original=window.AudioContext
    window.AudioContext=class extends original {
      constructor(options?:AudioContextOptions){
        super(options)
        window.observedAudio.context=this
      }
      createGain(){
        const gain=super.createGain()
        const param=gain.gain
        const index=window.observedAudio.gains.push(param.value)-1
        const set=param.setTargetAtTime.bind(param)
        param.setTargetAtTime=(value,time,constant)=>{
          window.observedAudio.gains[index]=value
          return set(value,time,constant)
        }
        const ramp=param.linearRampToValueAtTime.bind(param)
        param.linearRampToValueAtTime=(value,time)=>{
          window.observedAudio.gains[index]=value
          return ramp(value,time)
        }
        return gain
      }
      createBufferSource(){
        const source=super.createBufferSource()
        const start=source.start.bind(source)
        source.start=(...args)=>{
          if(source.loop) window.observedAudio.loops++
          start(...args)
        }
        return source
      }
      createOscillator(){
        const oscillator=super.createOscillator()
        const start=oscillator.start.bind(oscillator)
        oscillator.start=(...args)=>{
          window.observedAudio.notes++
          start(...args)
        }
        return oscillator
      }
    }
  })
}

test('mixes two local loops after interaction, suspends hidden audio and preserves controls offline',async({page,context})=>{
  await watchAudio(page)
  await page.goto('/')
  expect(await page.evaluate(()=>window.observedAudio.loops)).toBe(0)
  await button(page,'Settings').click()
  await expect(page.getByText('Ready to play offline',{exact:true})).toBeVisible()
  await expect.poll(()=>page.evaluate(()=>window.observedAudio.loops)).toBe(2)
  await expect.poll(()=>page.evaluate(()=>window.observedAudio.notes)).toBeGreaterThan(0)
  const music=page.getByRole('slider',{name:'Music volume',exact:true})
  await music.focus()
  await music.press('Home')
  await expect.poll(()=>page.evaluate(()=>window.observedAudio.gains[2])).toBe(0)
  expect(await page.evaluate(()=>window.observedAudio.gains[3])).toBeGreaterThan(0)
  await page.getByRole('checkbox',{name:'Mute game sounds'}).check()
  await expect.poll(()=>page.evaluate(()=>window.observedAudio.gains[0])).toBe(0)

  await page.evaluate(()=>{
    Object.defineProperty(document,'hidden',{configurable:true,get:()=>Boolean(window.hideFarm)})
    window.hideFarm=true
    document.dispatchEvent(new Event('visibilitychange'))
  })
  await expect.poll(()=>page.evaluate(()=>window.observedAudio.context?.state)).toBe('suspended')
  await page.evaluate(()=>{
    window.hideFarm=false
    document.dispatchEvent(new Event('visibilitychange'))
  })
  await expect.poll(()=>page.evaluate(()=>window.observedAudio.context?.state)).toBe('running')
  expect(await page.evaluate(()=>window.observedAudio.loops)).toBe(2)

  await context.setOffline(true)
  await page.reload()
  await button(page,'Settings').click()
  await expect(music).toHaveValue('0')
  await expect(page.getByRole('checkbox',{name:'Mute game sounds'})).toBeChecked()
  expect(await page.evaluate(()=>window.observedAudio.loops)).toBe(0)
  await page.getByRole('checkbox',{name:'Mute game sounds'}).uncheck()
  await expect.poll(()=>page.evaluate(()=>window.observedAudio.loops)).toBe(1)
  await button(page,'Close panel').click()
  await button(page,'Plant').click()
  await button(page,'Wheat').click()
  await tap(page,24,25)
  await expect(page.locator('.notice')).toContainText('Planted')
  await expect.poll(()=>page.evaluate(()=>window.observedAudio.notes)).toBeGreaterThan(0)
})

test('Canvas 2D animates a fed pet and reports a level reward from the saved farm',async({page})=>{
  await page.addInitScript(()=>{
    const getContext=HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext=function(this:HTMLCanvasElement,...args:Parameters<typeof getContext>){
      if(String(args[0]).startsWith('webgl')) return null
      return Reflect.apply(getContext,this,args)
    } as typeof getContext
  })
  await page.clock.install()
  await page.goto('/')
  await expect(page.locator('canvas')).toHaveAttribute('data-renderer','canvas2d')
  await button(page,'Settings').click()
  const time=await page.evaluate(()=>Date.now())
  const fixture=starterSave(time)
  fixture.xp=49
  fixture.stock.bread=3
  fixture.objects.push(structure('test-pets','pet_shelter',26,27))
  fixture.herd.push({id:'test-dog',species:'dog',shelter:'test-pets'})
  await page.locator('input[type=file]').setInputFiles({
    name:'motion-fixture.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(fixture)),
  })
  await button(page,'Replace farm').click()
  await expect(page.getByText('Save restored.')).toBeVisible()
  await button(page,'Close panel').click()
  await tap(page,27,28)
  await expect(page.getByRole('heading',{name:'Pet shelter'})).toBeVisible()
  await button(page,'Feed').click()
  await expect(page.locator('.notice')).toContainText('Level up 2')
  const xp=page.locator('[data-reward="xp"]')
  await expect(xp).toContainText('+5 XP')
  await button(page,'Close panel').click()
  for(let frame=0;frame<4;frame++){
    await shot(page,`canvas-pet-frame-${frame}`)
    await page.clock.runFor(90)
  }
})
