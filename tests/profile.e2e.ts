import { expect, test, type Page } from '@playwright/test'
import { starterSave, structure } from './fixtures/farm'

declare global { interface Window { profileDraws:number; profilePeakDraws:number } }
async function sample(page:Page) {
  return page.evaluate(()=>new Promise<{p50:number;p95:number;draws:number}>((resolve)=>{
    const w=window
    const intervals:number[]=[]
    let last=0
    function frame(time:number){
      if(last) intervals.push(time-last)
      last=time
      if(intervals.length<40) return requestAnimationFrame(frame)
      intervals.sort((a,b)=>a-b)
      resolve({p50:intervals[20],p95:intervals[37],draws:Math.max(w.profilePeakDraws,w.profileDraws)})
    }
    requestAnimationFrame(frame)
  }))
}

test('profiles a starter farm and a dense farm in 844×390 Chromium',async({page},testInfo)=>{
  await page.addInitScript(()=>{
    const w=window
    w.profileDraws=0
    w.profilePeakDraws=0
    const gl=WebGL2RenderingContext.prototype
    // Three.js clears once before submitting each map frame. Count that frame's
    // draw calls even when Chromium batches several frames between samples.
    const clear=gl.clear
    gl.clear=function(...args:Parameters<typeof clear>){
      w.profilePeakDraws=Math.max(w.profilePeakDraws,w.profileDraws)
      w.profileDraws=0
      return clear.apply(this,args)
    }
    const arrays=gl.drawArrays
    const elements=gl.drawElements
    gl.drawArrays=function(...args:Parameters<typeof arrays>){w.profileDraws++;return arrays.apply(this,args)}
    gl.drawElements=function(...args:Parameters<typeof elements>){w.profileDraws++;return elements.apply(this,args)}
  })
  await page.goto('/')
  const canvas=page.locator('canvas')
  await expect(canvas).toBeVisible()
  async function panProfile(){
    await page.evaluate(()=>{window.profilePeakDraws=0;window.profileDraws=0})
    const timing=sample(page)
    await page.mouse.move(420,185)
    await page.mouse.down()
    await page.mouse.move(530,240,{steps:22})
    await page.mouse.move(420,185,{steps:22})
    await page.mouse.up()
    return timing
  }
  const starter=await panProfile()
  const now=await page.evaluate(()=>Date.now())
  const farm={...starterSave(now),level:50,coins:50000,zones:[12,13,14,9,4,3,2,1,0,5,6,7,8,11,10,15,16,17,18,19,24,23,22,21,20]}
  for(let y=14;y<35;y++) for(let x=14;x<35;x++){
    if(farm.objects.some(row=>{const n=row.definition==='plot'?1:2;return x>=row.x&&x<row.x+n&&y>=row.y&&y<row.y+n})) continue
    if((x+y)%5===0) continue
    const crop=(x+y)%2===0?'wheat':'corn'
    farm.objects.push({...structure('dense-'+x+'-'+y,'plot',x,y),plant:{crop,planted:now,ready:now+(crop==='wheat'?30000:60000)}})
  }
  await page.getByRole('button',{name:'Settings',exact:true}).click()
  await page.locator('input[type=file]').setInputFiles({name:'dense.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(farm))})
  await page.getByRole('button',{name:'Replace farm'}).click()
  await expect(page.getByText('Save restored.')).toBeVisible()
  await page.getByRole('button',{name:'Close panel'}).click()
  const dense=await panProfile()
  expect(starter.draws).toBeGreaterThan(0)
  expect(dense.draws).toBeGreaterThan(0)
  expect(dense.draws).toBeLessThanOrEqual(100)
  const measurements={ viewport:'844×390', renderer:'headless Chromium (SwiftShader allowed)', objects:farm.objects.length, starter,dense }
  await testInfo.attach('render measurements',{contentType:'application/json',body:JSON.stringify(measurements,null,2)})
  console.log(JSON.stringify(measurements))
  await page.screenshot({path:'test-results/farm-dense-844.png'})
})
