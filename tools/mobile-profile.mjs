import { chromium, expect } from '@playwright/test'
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { starterSave, structure } from '../tests/fixtures/farm.ts'

const url=process.env.PROFILE_URL??'http://localhost:4173/'
const output=process.env.PROFILE_OUTPUT??'test-results/mobile-profile'
const slowdown=Number(process.env.PROFILE_CPU??4)
await mkdir(output,{recursive:true})
const browser=await chromium.launch({
  executablePath:process.env.CHROMIUM_PATH??'/usr/bin/chromium',
  args:['--no-sandbox','--enable-unsafe-swiftshader'],
})
const summarize=values=>{
  if(!values.length) return {count:0}
  const sorted=[...values].sort((a,b)=>a-b)
  const at=p=>Number(sorted[Math.min(sorted.length-1,Math.ceil(p*sorted.length)-1)].toFixed(2))
  return {count:values.length,p50:at(.5),p95:at(.95),max:at(1)}
}
const button=(page,name)=>page.getByRole('button',{name,exact:true})
try{
  const context=await browser.newContext({viewport:{width:844,height:390},deviceScaleFactor:2,hasTouch:true,isMobile:true})
  const page=await context.newPage()
  await page.addInitScript(()=>{
    if(!localStorage.getItem('farm-village/preferences'))
      localStorage.setItem('farm-village/preferences',JSON.stringify({lang:'en',dayNight:false,tutorialStep:5}))
    const probe=window.farmProbe={frames:[],gpu:[],commits:0,clones:[],transactions:[],puts:0,raf:[],firstDraw:0,
      allocated:0,textures:{},input:[],gpuSupported:false,renderer:'WebGL renderer unavailable'}
    window.__REACT_DEVTOOLS_GLOBAL_HOOK__={supportsFiber:true,inject(){return 1},onCommitFiberRoot(){probe.commits++}}
    const gl=WebGL2RenderingContext.prototype
    let previous,latestMove
    const pending=[]
    if(window.top===window){
      window.addEventListener('pointermove',e=>{latestMove=e.timeStamp},{capture:true,passive:true})
      let last=0
      const track=time=>{if(last) probe.raf.push(time-last);last=time;requestAnimationFrame(track)}
      requestAnimationFrame(track)
    }
    const clear=gl.clear
    gl.clear=function(...args){
      if(!probe.firstDraw){
        probe.firstDraw=performance.now()
        const debug=this.getExtension('WEBGL_debug_renderer_info')
        probe.renderer=debug?this.getParameter(debug.UNMASKED_RENDERER_WEBGL):this.getParameter(this.RENDERER)
      }
      previous={at:performance.now(),draws:0,bytes:0,vertices:0}
      probe.frames.push(previous)
      if(latestMove!==undefined){probe.input.push(performance.now()-latestMove);latestMove=undefined}
      const ext=this.getExtension('EXT_disjoint_timer_query_webgl2')
      probe.gpuSupported=Boolean(ext)
      if(ext){
        while(pending.length&&this.getQueryParameter(pending[0],this.QUERY_RESULT_AVAILABLE)){
          const query=pending.shift()
          if(!this.getParameter(ext.GPU_DISJOINT_EXT)) probe.gpu.push(this.getQueryParameter(query,this.QUERY_RESULT)/1e6)
          this.deleteQuery(query)
        }
        if(probe.frames.length%20===1&&pending.length<4){
          const query=this.createQuery()
          this.beginQuery(ext.TIME_ELAPSED_EXT,query)
          queueMicrotask(()=>{this.endQuery(ext.TIME_ELAPSED_EXT);pending.push(query)})
        }
      }
      return clear.apply(this,args)
    }
    for(const name of ['drawArrays','drawElements']){
      const draw=gl[name]
      gl[name]=function(...args){
        if(previous){previous.draws++;previous.vertices+=args[name==='drawArrays'?2:1]}
        return draw.apply(this,args)
      }
    }
    const update=gl.bufferSubData,allocate=gl.bufferData
    gl.bufferSubData=function(...args){
      if(previous) previous.bytes+=args[4]?args[4]*args[2].BYTES_PER_ELEMENT:args[2]?.byteLength??0
      return update.apply(this,args)
    }
    gl.bufferData=function(...args){
      probe.allocated+=typeof args[1]==='number'?args[1]:args[1]?.byteLength??0
      return allocate.apply(this,args)
    }
    const texture=gl.texStorage2D
    gl.texStorage2D=function(...args){
      const [,levels,format,width,height]=args
      probe.textures[format+':'+width+'×'+height]={width,height,levels}
      return texture.apply(this,args)
    }
    const clone=window.structuredClone
    window.structuredClone=function(...args){
      const before=performance.now()
      try{return clone.apply(this,args)}finally{probe.clones.push(performance.now()-before)}
    }
    const tx=IDBDatabase.prototype.transaction
    IDBDatabase.prototype.transaction=function(...args){
      const before=performance.now()
      const result=tx.apply(this,args)
      result.addEventListener('complete',()=>probe.transactions.push([result.mode,performance.now()-before]))
      return result
    }
    const put=IDBObjectStore.prototype.put
    IDBObjectStore.prototype.put=function(...args){if(this.name==='snapshots') probe.puts++;return put.apply(this,args)}
  })
  const cdp=await context.newCDPSession(page)
  await cdp.send('Performance.enable')
  await cdp.send('Emulation.setCPUThrottlingRate',{rate:slowdown})
  await page.goto(url)
  await expect(page.locator('canvas')).toHaveAttribute('data-renderer','webgl')
  await button(page,'Settings').click()
  await expect(page.getByText('Ready to play offline',{exact:true})).toBeVisible()
  const startup=await page.evaluate(()=>({
    firstDraw:window.farmProbe.firstDraw,renderer:window.farmProbe.renderer,textures:window.farmProbe.textures,initialAllocatedBytes:window.farmProbe.allocated,
    resources:performance.getEntriesByType('resource').filter(x=>x.initiatorType==='script'||/scene-atlas|\.(?:css|js)$/.test(x.name))
      .map(x=>({file:x.name.split('/').at(-1),encoded:x.encodedBodySize,decoded:x.decodedBodySize})),
  }))
  await button(page,'Close panel').click()
  const touch=(type,x,y)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x,y}]})
  async function pan(){
    await touch('touchStart',421,184)
    for(let i=1;i<=38;i++){
      const factor=i<=19?i:38-i
      await touch('touchMove',421+factor*5,184+factor*2)
      await page.waitForTimeout(12)
    }
    await touch('touchEnd')
  }
  const metrics=async()=>Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map(row=>[row.name,row.value]))
  async function measure(task){
    await page.evaluate(()=>{
      const q=window.farmProbe
      for(const field of ['frames','gpu','raf','input','clones','transactions']) q[field]=[]
      q.commits=0;q.puts=0
    })
    const before=await metrics()
    await task()
    const after=await metrics()
    const p=await page.evaluate(()=>window.farmProbe)
    return {rafMs:summarize(p.raf),submittedMs:summarize(p.frames.slice(1).map((f,i)=>f.at-p.frames[i].at)),
      draws:Math.max(0,...p.frames.map(f=>f.draws)),vertices:summarize(p.frames.map(f=>f.vertices)),
      uploadedBytes:summarize(p.frames.map(f=>f.bytes)),touchToSubmitMs:summarize(p.input),
      gpuMs:summarize(p.gpu),gpuTimerAvailable:p.gpuSupported,reactCommits:p.commits,
      cloneMs:summarize(p.clones),saveMs:summarize(p.transactions.filter(([mode])=>mode==='readwrite').map(([,ms])=>ms)),
      restoreReadMs:summarize(p.transactions.filter(([mode])=>mode==='readonly').map(([,ms])=>ms)),puts:p.puts,
      wallMs:Math.round((after.Timestamp-before.Timestamp)*1000),scriptMs:Math.round((after.ScriptDuration-before.ScriptDuration)*1000),
      taskMs:Math.round((after.TaskDuration-before.TaskDuration)*1000),layoutMs:Math.round((after.LayoutDuration-before.LayoutDuration)*1000),
      heapMiB:Number((after.JSHeapUsedSize/1048576).toFixed(2))}
  }
  const starter={idle:await measure(()=>page.waitForTimeout(1400)),pan:await measure(pan)}
  await button(page,'Center').click()
  await page.screenshot({path:join(output,'starter-844.png'),animations:'disabled'})
  const now=await page.evaluate(()=>Date.now())
  const farm={...starterSave(now),level:50,coins:50000,zones:[12,13,14,9,4,3,2,1,0,5,6,7,8,11,10,15,16,17,18,19,24,23,22,21,20]}
  for(let y=14;y<35;y++) for(let x=14;x<35;x++){
    if(farm.objects.some(row=>{const n=row.definition==='plot'?1:2;return x>=row.x&&x<row.x+n&&y>=row.y&&y<row.y+n}) || (x+y)%5===0) continue
    const crop=(x+y)%2===0?'wheat':'corn'
    const planted=farm.objects.length%3===0?now-60000:now
    farm.objects.push({...structure('dense-'+x+'-'+y,'plot',x,y),plant:{crop,planted,ready:planted+(crop==='wheat'?30000:60000)}})
  }
  await button(page,'Settings').click()
  await page.locator('input[type=file]').setInputFiles({name:'dense.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(farm))})
  const importSave=await measure(async()=>{
    await button(page,'Replace farm').click()
    await expect(page.getByText('Save restored.')).toBeVisible()
    await page.waitForTimeout(250)
  })
  await button(page,'Close panel').click()
  await button(page,'Center').click()
  const dense={idle:await measure(()=>page.waitForTimeout(1400)),pan:await measure(pan)}
  await button(page,'Center').click()
  await page.screenshot({path:join(output,'dense-844.png'),animations:'disabled'})
  await button(page,'Orders').click()
  await page.waitForTimeout(250)
  dense.orders=await measure(()=>page.waitForTimeout(2800))
  await button(page,'Close panel').click()
  await button(page,'Center').click()
  const planted=await page.evaluate(ids=>{
    const canvas=document.querySelector('canvas')
    const box=canvas.getBoundingClientRect()
    const zoom=Math.max(.45,Math.min(1.2,box.width/890,box.height/610))
    return ids.map(([x,y])=>({x:box.left+box.width/2+(x-y)*48*zoom,y:box.top+box.height/2+(x+y-49)*24*zoom}))
      .filter(({x,y})=>y>150&&y<340&&document.elementFromPoint(x,y)===canvas).slice(0,8)
  },farm.objects.filter(x=>x.plant?.ready<=now).map(x=>[x.x,x.y]))
  if(planted.length<6) throw Error('The harvest profile needs at least six exposed ripe crops')
  dense.harvest=await measure(async()=>{
    for(const at of planted) await page.touchscreen.tap(at.x,at.y)
    await expect(button(page,'Warehouse')).toContainText((14+2*planted.length)+'/80')
    await page.waitForTimeout(550)
  })
  await context.setOffline(true)
  const time=Date.now()
  await page.reload()
  await expect(button(page,/Player progression.*50/)).toBeVisible()
  const restore=await page.evaluate(()=>({restoredLevel50:true,readMs:window.farmProbe.transactions.filter(([mode])=>mode==='readonly').map(([,ms])=>ms),firstDrawMs:window.farmProbe.firstDraw}))
  const report={browser:browser.version(),viewport:'844×390',deviceScaleFactor:2,cpuThrottling:slowdown,
    gpu:startup.renderer,objects:farm.objects.length,startup,starter,dense,importSave,
    offlineRestore:{...restore,automationWallMs:Date.now()-time}}
  await writeFile(join(output,'measurements.json'),JSON.stringify(report,null,2)+'\n')
  console.log(JSON.stringify(report))
}finally{await browser.close()}
