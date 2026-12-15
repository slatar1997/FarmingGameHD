import { expect, test, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { project } from '../src/game/core/grid'
import { starterSave, structure } from './fixtures/farm'

const output=process.env.UI_CAPTURE??'test-results'
const baseline=process.env.UI_BASELINE==='1'
const {levels}=JSON.parse(readFileSync('src/data/progression.json','utf8')) as {levels:Array<{nextXP:number;reward:number}>}

async function tapTile(page:Page,x:number,y:number){
  const bounds=(await page.locator('canvas').boundingBox())!
  const at=project({x,y}),center=project({x:24.5,y:24.5})
  const zoom=Math.max(.45,Math.min(1.2,bounds.width/890,bounds.height/610))
  await page.locator('canvas').click({position:{x:bounds.width/2+(at.x-center.x)*zoom,y:bounds.height/2+(at.y-center.y)*zoom}})
}

test('captures equivalent bilingual seed, pet, placement, awards, level-up and portrait states',async({page})=>{
  test.setTimeout(70000)
  await page.clock.install()
  await page.emulateMedia({reducedMotion:'reduce'})
  await page.setViewportSize({width:844,height:390})
  await page.goto('/')
  for(const lang of ['en','th'] as const){
    const text=(en:string,th:string)=>lang==='en'?en:th
    const button=(en:string,th:string)=>page.getByRole('button',{name:text(en,th),exact:true})
    const close=button('Close panel','ปิดแผง')
    const capture=(name:string)=>page.screenshot({path:`${output}/details/${lang}-${name}.png`,animations:'disabled'})
    await button('Settings','การตั้งค่า').click()
    const time=await page.evaluate(()=>Date.now())
    const game=starterSave(time)
    game.level=19
    game.xp=levels[18].nextXP-1
    game.coins=1440
    game.stock.bread=3
    game.stock.strawberry_jam=2
    game.objects.find(object=>object.id==='plot-1')!.plant={crop:'wheat',planted:time-31000,ready:time-1000}
    game.objects.push(structure('qa-pets','pet_shelter',26,27))
    game.herd.push({id:'qa-dog',species:'dog',shelter:'qa-pets'})
    await page.locator('input[type=file]').setInputFiles({
      name:'landscape-review.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(game)),
    })
    await button('Replace farm','แทนที่ฟาร์ม').click()
    await expect(page.getByText(text('Save restored.','กู้คืนเซฟแล้ว'),{exact:true})).toBeVisible()
    await close.click()

    await page.setViewportSize({width:568,height:320})
    await button('Center','จัดกึ่งกลาง').click()
    await button('Plant','ปลูก').click()
    const seed=button('Corn','ข้าวโพด')
    await seed.click()
    await expect(seed).toHaveAttribute('aria-pressed','true')
    if(!baseline) await expect(seed).toContainText(text('1:00','1 นาที'))
    await capture('seed-568')
    await button('Plant','ปลูก').click()

    await tapTile(page,24,25)
    if(!baseline) await expect(page.locator('.notice')).toContainText(text('Level up 20','เลื่อนระดับ 20'))
    await capture('level-up-568')
    await page.clock.fastForward(5200)

    await page.setViewportSize({width:844,height:390})
    await button('Center','จัดกึ่งกลาง').click()
    await tapTile(page,27,28)
    await expect(page.getByRole('region',{name:text('Pet shelter','บ้านสัตว์เลี้ยง')})).toBeVisible()
    await capture('pets-844')
    await close.click()

    await button('Menu','เมนู').click()
    await button('Missions','ภารกิจ').click()
    await button('Awards','รางวัล').click()
    await capture('awards-844')
    await close.click()
    if(!baseline){
      await page.getByRole('button',{name:new RegExp(text('Player progression','ความก้าวหน้า'))}).click()
      await expect(page.getByText(text('Next level 21','ระดับถัดไป 21'),{exact:true})).toBeVisible()
      await capture('progression-844')
      await close.click()
    }

    await button('Menu','เมนู').click()
    await button('Build','ก่อสร้าง').click()
    await page.locator('.item-row').filter({hasText:text('Garden plot','แปลงเพาะปลูก')})
      .getByRole('button',{name:text('Place','วาง'),exact:true}).click()
    await tapTile(page,23,26)
    await expect(button('Confirm','ยืนยัน')).toBeEnabled()
    await capture('placement-844')
    await button('Cancel','ยกเลิก').click()
    await page.setViewportSize({width:390,height:844})
    await expect(page.getByRole('heading',{name:text('Turn your device','หมุนอุปกรณ์')})).toBeVisible()
    await capture('portrait')
    await page.setViewportSize({width:844,height:390})
    if(lang==='en') await button('Switch language','เปลี่ยนภาษา').click()
  }
})

test('restores keyboard focus, retains inventory filters on language switch and guards expensive animal purchases',async({page})=>{
  await page.setViewportSize({width:568,height:320})
  await page.goto('/')
  await page.addStyleTag({content:'.landscape { --left:28px; --right:32px; --top:12px; --bottom:16px; }'})
  const warehouse=page.getByRole('button',{name:'Warehouse',exact:true})
  await warehouse.focus()
  await warehouse.press('Enter')
  await expect(page.getByRole('button',{name:'Close panel',exact:true})).toBeFocused()
  const bounds=(await page.getByRole('region',{name:'Warehouse',exact:true}).boundingBox())!
  expect(bounds.x+bounds.width).toBeLessThanOrEqual(568-32)
  expect(bounds.y+bounds.height).toBeLessThanOrEqual(320-16)
  expect(await page.locator('.sheet-body').evaluate(node=>node.scrollWidth)).toBeLessThanOrEqual(
    await page.locator('.sheet-body').evaluate(node=>node.clientWidth))
  await page.getByRole('searchbox',{name:'Find items'}).fill('wheat')
  await page.getByRole('button',{name:'Switch language'}).click()
  await expect(page.getByRole('searchbox',{name:'ค้นหาสินค้า'})).toHaveValue('wheat')
  await expect(page.locator('.stock-card')).toHaveCount(1)
  await page.getByRole('searchbox',{name:'ค้นหาสินค้า'}).press('Escape')
  await expect(page.getByRole('button',{name:'โกดัง',exact:true})).toBeFocused()
  await page.getByRole('button',{name:'เปลี่ยนภาษา'}).click()
  await page.locator('[data-building="henhouse"]').click()
  await page.getByRole('button',{name:'Buy',exact:true}).click()
  await expect(page.locator('.map-hud')).toContainText('500')
  await page.getByRole('button',{name:'Cancel',exact:true}).click()
  await expect(page.locator('.animal-actions .item-row')).toHaveCount(2)
  await page.getByRole('button',{name:'Buy',exact:true}).click()
  await page.getByRole('button',{name:'Confirm',exact:true}).click()
  await expect(page.locator('.animal-actions .item-row')).toHaveCount(3)

  await page.getByRole('button',{name:'Settings',exact:true}).click()
  const time=await page.evaluate(()=>Date.now())
  const game=starterSave(time)
  game.xp=levels[0].nextXP-1
  game.objects.find(object=>object.id==='plot-1')!.plant={crop:'wheat',planted:time-31000,ready:time-1000}
  await page.locator('input[type=file]').setInputFiles({
    name:'near-level-up.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(game)),
  })
  await page.getByRole('button',{name:'Replace farm',exact:true}).click()
  await expect(page.getByText('Save restored.',{exact:true})).toBeVisible()
  await page.getByRole('button',{name:'Close panel',exact:true}).click()
  await tapTile(page,24,25)
  const notice=page.locator('.notice')
  await expect(notice).toContainText('Level up 2 · +40 coins')
  await expect(notice).toContainText('Unlocked Carrot')
  await page.getByRole('button',{name:/Player progression/}).click()
  await page.getByText('Unlocked at level 2',{exact:true}).click()
  await expect(page.getByRole('region',{name:'Progression'}).getByText('Bakery',{exact:true})).toBeVisible()
})
