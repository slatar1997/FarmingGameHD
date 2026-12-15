import { expect, test, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { mkdir } from 'node:fs/promises'
import type { Animal, Building, Crop, Pet } from '../src/data/catalogue'
import { footprint, zoneOf, cellKey, project } from '../src/game/core/grid'
import { starterSave, structure } from './fixtures/farm'

const { crops, buildings, animals, pets }=JSON.parse(readFileSync('src/data/catalogue.json','utf8')) as {
  crops:Crop[]; buildings:Building[]; animals:Animal[]; pets:Pet[]
}
const buildingIndex=Object.fromEntries(buildings.map(row=>[row.id,row]))

const matrix=[[568,320],[640,360],[740,360],[844,390],[932,430],[1024,768]]
const time=Date.UTC(2026,3,9,12)
const output=process.env.ART_CAPTURE??'test-results/art-review'

async function frame(page:Page,name:string){
  await page.locator('canvas').evaluate(canvas=>new Promise<void>(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>{if(canvas.isConnected)resolve()}))))
  await page.screenshot({path:output+'/'+name+'.png',animations:'disabled'})
}

function exhibition(){
  const game=starterSave(time)
  game.level=50
  game.zones.push(7,11,13)
  Object.assign(game.stock,{egg:2,orange:2,pumpkin:1,goat_milk:2,bread:2,yarn:3,apple_juice:2,garden_salad:2})
  game.objects.filter(row=>row.definition==='plot').forEach((plot,index)=>{
    const crop=crops[index*3]
    const duration=crop.seconds*1000
    const planted=time-Math.floor(duration*[.1,.55,1.05][index%3])
    plot.plant={crop:crop.id,planted,ready:planted+duration}
  })
  const placements=[
    ...buildings.filter(row=>row.kind==='machine' && row.id!=='feed').slice(0,8),
    ...buildings.filter(row=>row.kind==='orchard'),
    ...buildings.filter(row=>row.kind==='shelter' && row.id!=='coop').slice(0,4),
    buildingIndex.pet_shelter,
    ...['pond_tile','pond_corner','windmill_ornament','stone_wall','tree_willow','tulip_bed','swing_seat','fountain_stone','crate_stack','wagon_cargo'].map(id=>buildings.find(row=>row.sprite===id)!),
  ]
  const spots=[
    [24,20],[26,20],[22,23],[27,26],[20,24],[25,28],[24,22],[29,22],
    [23,23],[23,24],[23,25],[23,26],[23,27],[23,28],[23,29],[24,29],
    [28,25],[27,28],[23,16],[26,16],[29,24],[28,20],[25,23],[27,20],
    ...Array.from({length:144},(_,i)=>[19+i%12,19+Math.floor(i/12)]),
  ]
  const occupied=new Set(game.objects.flatMap(object=>footprint(object,buildingIndex[object.definition].size).map(cellKey)))
  for(const row of placements){
    const spot=spots.find(([x,y])=>footprint({x,y},row.size).every(cell=>game.zones.includes(zoneOf(cell)) && !occupied.has(cellKey(cell))))
    if(!spot) continue
    const [x,y]=spot
    footprint({x,y},row.size).forEach(cell=>occupied.add(cellKey(cell)))
    const object=structure('art-'+row.id,row.id,x,y)
    if(row.kind==='orchard') object.ready=time+(x%2===0?-1:60000)
    game.objects.push(object)
    if(row.kind==='pet_shelter') pets.forEach(pet=>game.herd.push({id:'art-'+pet.id,shelter:object.id,species:pet.id}))
    const animal=animals.find(entry=>entry.shelter===row.id)
    if(animal) game.herd.push({id:'art-'+animal.id,shelter:object.id,species:animal.id})
  }
  return game
}

test('captures equivalent farms, zoom extremes, bilingual icons and fallback rendering',async({page,browser})=>{
  test.setTimeout(120000)
  await mkdir(output,{recursive:true})
  await page.clock.setFixedTime(time)
  await page.emulateMedia({reducedMotion:'reduce'})
  await page.goto('/')
  await page.getByRole('button',{name:'Skip tutorial'}).click()
  await expect(page.locator('canvas')).toHaveAttribute('data-renderer','webgl')
  await frame(page,'starter-844')
  for(const x of [24,25]){
    await page.getByRole('button',{name:'Menu',exact:true}).click()
    await page.getByRole('button',{name:'Build',exact:true}).click()
    await page.getByRole('button',{name:'Decor',exact:true}).click()
    const path=buildingIndex.decor_path.name[0]
    await page.locator('.item-row').filter({has:page.getByText(path,{exact:true})}).getByRole('button',{name:'Place'}).click()
    const screen=project({x,y:28})
    const center=project({x:24.5,y:24.5})
    const zoom=390/610
    await page.locator('canvas').click({position:{x:422+(screen.x-center.x)*zoom,y:195+(screen.y-center.y)*zoom}})
    await page.getByRole('button',{name:'Confirm',exact:true}).click()
    await expect(page.locator('.placement')).toHaveCount(0)
  }
  await frame(page,'path-placement-844')
  await page.getByRole('button',{name:'Settings',exact:true}).click()
  await page.locator('input[type=file]').setInputFiles({
    name:'art-farm.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(exhibition())),
  })
  await page.getByRole('button',{name:'Replace farm'}).click()
  await expect(page.getByText('Save restored.')).toBeVisible({timeout:5000})
  await page.getByRole('button',{name:'Close panel'}).click()
  for(const [width,height] of matrix){
    await page.setViewportSize({width,height})
    await page.getByRole('button',{name:'Center',exact:true}).click()
    await frame(page,'exhibition-'+width)
  }
  await page.setViewportSize({width:844,height:390})
  for(const [label,name] of [['Zoom out','min'],['Zoom in','max']]){
    for(let clicks=0;clicks<14;clicks++) await page.getByRole('button',{name:label,exact:true}).click()
    await frame(page,'zoom-'+name)
  }
  await page.getByRole('button',{name:'Center',exact:true}).click()
  await page.getByRole('button',{name:'Warehouse',exact:true}).click()
  await frame(page,'inventory-en')
  await page.getByRole('button',{name:'Switch language'}).click()
  await frame(page,'inventory-th')

  const fallback=await browser.newPage({viewport:{width:844,height:390},reducedMotion:'reduce'})
  try{
    await fallback.addInitScript(()=>{
      const getContext=HTMLCanvasElement.prototype.getContext
      HTMLCanvasElement.prototype.getContext=function(this:HTMLCanvasElement,...args:Parameters<HTMLCanvasElement['getContext']>){
        if(String(args[0]).startsWith('webgl')) return null
        return Reflect.apply(getContext,this,args)
      } as typeof getContext
    })
    await fallback.goto(new URL('/',page.url()).href)
    await expect(fallback.locator('canvas')).toHaveAttribute('data-renderer','canvas2d')
    await fallback.getByRole('button',{name:'Skip tutorial'}).click()
    await frame(fallback,'canvas2d-844')
  }finally{await fallback.close()}
})
