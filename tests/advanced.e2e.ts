import { expect, test, type Page } from '@playwright/test'
import type { Game } from '../src/game/core/state'
import { project } from '../src/game/core/grid'
import { starterSave, structure } from './fixtures/farm'

async function importFarm(page:Page,game:Game){
  await page.getByRole('button',{name:'Settings',exact:true}).click()
  await page.locator('input[type=file]').setInputFiles({name:'farm.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(game))})
  await page.getByRole('button',{name:'Replace farm'}).click()
  await expect(page.getByText('Save restored.')).toBeVisible()
  await page.getByRole('button',{name:'Close panel'}).click()
}

function tapGrid(page:Page,x:number,y:number){
  const at=project({x,y})
  const center=project({x:24.5,y:24.5})
  const zoom=390/610
  return page.locator('canvas').click({position:{x:422+(at.x-center.x)*zoom,y:195+(at.y-center.y)*zoom}})
}

test('buys and places a bakery, collects its output and moves it',async({page})=>{
  await page.clock.install()
  await page.goto('/')
  const now=await page.evaluate(()=>Date.now())
  await importFarm(page,{...starterSave(now),level:2,coins:900})
  await page.getByRole('button',{name:'Build',exact:true}).click()
  await page.locator('.item-row').filter({hasText:'Bakery'}).getByRole('button',{name:'Place'}).click()
  await tapGrid(page,22,24)
  await page.getByRole('button',{name:'Confirm',exact:true}).click()
  await tapGrid(page,23,25)
  await expect(page.getByRole('heading',{name:'Bakery'})).toBeVisible()
  await page.getByRole('button',{name:'Make Bread',exact:true}).click()
  await page.clock.fastForward(46000)
  await page.getByRole('button',{name:'Collect',exact:true}).click()
  await page.getByRole('button',{name:'Move this object'}).click()
  await tapGrid(page,25,27)
  await page.getByRole('button',{name:'Confirm',exact:true}).click()
  await tapGrid(page,26,28)
  await expect(page.getByRole('heading',{name:'Bakery'})).toBeVisible()
  await page.getByRole('button',{name:'Warehouse',exact:true}).click()
  await expect(page.locator('.item-row').filter({hasText:'Bread'})).toContainText('1 ×')
})

test('uses an imported high-level farm to pick orchard fruit and feed a pet',async({page})=>{
  await page.clock.install()
  await page.goto('/')
  const now=await page.evaluate(()=>Date.now())
  const farm={...starterSave(now-1801000),level:20,coins:9000,stock:{bread:3}}
  farm.objects.push({...structure('apple-tree','orchard_apple',21,24),ready:now-1000},structure('pets','pet_shelter',26,27))
  farm.herd.push({id:'farm-dog',species:'dog',shelter:'pets'})
  await importFarm(page,farm)
  await tapGrid(page,21,24)
  await expect(page.getByRole('heading',{name:'Apple tree'})).toBeVisible()
  await page.getByRole('button',{name:'Collect',exact:true}).click()
  await page.getByRole('button',{name:'Close panel'}).click()
  await tapGrid(page,27,28)
  await expect(page.getByRole('heading',{name:'Pet shelter'})).toBeVisible()
  await page.getByRole('button',{name:'Feed',exact:true}).click()
  await expect(page.getByRole('button',{name:'Feed',exact:true})).toBeDisabled()
  await page.getByRole('button',{name:'Warehouse',exact:true}).click()
  await expect(page.locator('.item-row').filter({hasText:'Apple'})).toContainText('2 ×')
  await expect(page.locator('.item-row').filter({hasText:'Bread'})).toContainText('2 ×')
  await page.screenshot({path:'test-results/p2-orchard-inventory.png'})
})
