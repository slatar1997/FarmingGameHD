import { publicAsset } from '../publicAsset'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import assets from '../../public/assets/assets-manifest.json'
import { achievementIndex, achievements, animals, animalIndex, buildings, buildingIndex, crops, cropIndex, customerIndex, dailyIndex, goodIndex, goods, maxLevel, missions, orchardIndex, orchards, petIndex, pets, recipes, recipeIndex } from '../data/catalogue'
import { type Action } from '../game/core/actions'
import { adjacentZone } from '../game/core/grid'
import { canRecover } from '../game/core/management'
import { capacity, clock, expansionCosts, expansionLevels, hasStock, quantity, queueCosts, queueLevels, stockUsed, warehouseCosts, warehouseLevels, warehouseTiers, type FarmObject, type Game } from '../game/core/state'
import { AnimalSweep } from './AnimalSweep'
import { Trade } from './Trade'
import { useFarm } from '../store/farm'
import { Icon } from './icons'
import { countdown, label, tr, type Locale } from './labels'

type Props = { game:Game; lang:Locale; now:number; send:(action:Action)=>boolean }
const spritePaths: Record<string,{path:string}> = assets
export function SpriteIcon({sprite}:{sprite:string}) {
  const file = spritePaths[sprite]
  return file ? <img className="item-sprite" src={publicAsset(file.path)} alt="" draggable={false}/> : null
}
export function Sheet({title,close,children,lang,compact=false}:{title:string;close:()=>void;children:ReactNode;lang:Locale;compact?:boolean}) {
  const closeButton = useRef<HTMLButtonElement>(null)
  useEffect(()=>{
    const before = document.activeElement
    closeButton.current?.focus({preventScroll:true})
    return ()=> { if(before instanceof HTMLElement && before.isConnected) before.focus({preventScroll:true}) }
  },[])
  return <section className={compact?"sheet sheet-compact":"sheet"} aria-label={title} onKeyDown={event=>{ if(event.key==='Escape') close() }}>
    <header className="sheet-header"><h2>{title}</h2><button ref={closeButton} className="icon-button" onClick={close} aria-label={tr(lang,'Close panel','ปิดแผง')}><Icon name="close"/></button></header>
    <div className="sheet-body">{children}</div>
  </section>
}
function Row({name,sprite,detail,children}:{name:string;sprite?:string;detail?:string;children?:ReactNode}) {
  return <article className="item-row">{sprite && <SpriteIcon sprite={sprite}/>}<div className="item-copy"><strong>{name}</strong>{detail && <small>{detail}</small>}</div>{children}</article>
}
export function Market({game,lang,send}:Props) {
  const [selling,setSelling]=useState(false)
  const free=capacity(game)-stockUsed(game)
  const coin=tr(lang,'coins each','เหรียญต่อชิ้น')
  const feed=goodIndex.chicken_feed
  const seedRow=(crop:typeof crops[number])=>{
    const price=crop.price*2
    const name=label(lang,crop.name)
    return <Row key={crop.id} sprite={crop.id+'-2'} name={name}
      detail={crop.level>game.level?tr(lang,'Level ','ระดับ ')+crop.level:price+' '+coin+' · '+quantity(game,crop.id)+' '+tr(lang,'owned','ในโกดัง')}>
      <Trade lang={lang} name={name} buy price={price} max={crop.level>game.level?0:Math.min(free,Math.floor(game.coins/price))}
        commit={count=>send({type:'buySeed',item:crop.id,count})}/>
    </Row>
  }
  return <>
    <InventoryCapacity game={game} lang={lang}/>
    <nav className="panel-tabs" aria-label={tr(lang,'Market actions','รายการในตลาด')}>
      <button aria-pressed={!selling} onClick={()=>setSelling(false)}>{tr(lang,'Seeds & supplies','เมล็ดและอาหารสัตว์')}</button>
      <button aria-pressed={selling} onClick={()=>setSelling(true)}>{tr(lang,'Sell stock','ขายสินค้า')}</button>
    </nav>
    {selling ? <Inventory game={game} lang={lang} send={send} now={0} market/> : <>
    {crops.filter(crop=>crop.level<=game.level).map(seedRow)}
    <Row sprite={feed.sprite} name={tr(lang,'Starter chicken feed','อาหารไก่สำรอง')} detail={'10 '+coin+' · '+quantity(game,feed.id)+' '+tr(lang,'owned','ในโกดัง')}>
      <Trade lang={lang} name={label(lang,feed.name)} buy price={10} max={Math.min(free,Math.floor(game.coins/10))}
        commit={count=>send({type:'buyFeed',count})}/>
    </Row>
    {crops.some(crop=>crop.level>game.level) && <details className="locked-seeds">
      <summary>{tr(lang,'Locked seeds','เมล็ดที่ยังไม่ปลดล็อก')}</summary>
      {crops.filter(crop=>crop.level>game.level).map(seedRow)}
    </details>}
    {canRecover(game) && <button onClick={()=>send({type:'recoverSeeds'})}>{tr(lang,'Recover starter seeds','รับเมล็ดกู้เกม')}</button>}
    </>}
  </>
}

const fruitIds=new Set(orchards.map(row=>row.id))
const productIds=new Set(animals.map(row=>row.product))
const feedIds=new Set(animals.map(row=>row.feed))
const categories=[['all','All','ทั้งหมด'],['produce','Crops & fruit','พืชและผลไม้'],['animal','Animal goods','ผลิตผลสัตว์'],
  ['feed','Feed','อาหารสัตว์'],['crafted','Processed','ของแปรรูป']] as const
function categoryOf(id:string) {
  if(cropIndex[id] || fruitIds.has(id)) return 'produce'
  if(productIds.has(id)) return 'animal'
  return feedIds.has(id)?'feed':'crafted'
}
function InventoryCapacity({game,lang}:{game:Game;lang:Locale}) {
  const used=stockUsed(game), limit=capacity(game)
  return <div className="capacity"><strong>{used} / {limit}</strong>
    <span>{limit-used} {tr(lang,'free','ที่ว่าง')}</span>
    <progress aria-label={tr(lang,'Storage usage','พื้นที่โกดังที่ใช้')} value={used} max={limit}/></div>
}
export function Inventory({game,lang,send,market=false}:Props & {market?:boolean}) {
  const [search,setSearch]=useState('')
  const [category,setCategory]=useState('all')
  const [sort,setSort]=useState('name')
  const query=search.trim().toLocaleLowerCase(lang)
  const stock=goods.filter(good=>quantity(game,good.id)>0)
  const filtered=stock.filter(good=>(category==='all'||categoryOf(good.id)===category) &&
    good.name.some(name=>name.toLocaleLowerCase(lang).includes(query)))
  filtered.sort((a,b)=>(sort==='quantity'?quantity(game,b.id)-quantity(game,a.id):sort==='value'?b.price-a.price:0) ||
    label(lang,a.name).localeCompare(label(lang,b.name),lang))
  return <>
    {!market && <InventoryCapacity game={game} lang={lang}/>}
    <div className="inventory-filters">
      <input type="search" aria-label={tr(lang,'Find items','ค้นหาสินค้า')} placeholder={tr(lang,'Find items','ค้นหาสินค้า')} value={search} onChange={event=>setSearch(event.target.value)}/>
      <select aria-label={tr(lang,'Item category','หมวดสินค้า')} value={category} onChange={event=>setCategory(event.target.value)}>
        {categories.map(([id,en,th])=><option key={id} value={id}>{tr(lang,en,th)}</option>)}
      </select>
      <select aria-label={tr(lang,'Sort items','เรียงสินค้า')} value={sort} onChange={event=>setSort(event.target.value)}>
        <option value="name">{tr(lang,'Name','ชื่อ')}</option>
        <option value="quantity">{tr(lang,'Quantity','จำนวน')}</option>
        <option value="value">{tr(lang,'Unit price','ราคาต่อชิ้น')}</option>
      </select>
    </div>
    {filtered.length ? filtered.map(good=><Row key={good.id} sprite={good.sprite} name={label(lang,good.name)}
      detail={quantity(game,good.id)+' × · '+good.price+' '+tr(lang,'coins each','เหรียญต่อชิ้น')}>
      <Trade lang={lang} name={label(lang,good.name)} price={good.price} max={good.level<=game.level?quantity(game,good.id):0}
        commit={count=>send({type:'sell',item:good.id,count})}/>
    </Row>) : <p className="empty">{stock.length?tr(lang,'No matching items','ไม่พบสินค้า'):tr(lang,'Your warehouse is empty.','โกดังยังว่างอยู่')}</p>}
    {!market && <button className="wide" disabled={warehouseCosts[game.warehouseTier]===undefined || game.level<warehouseLevels[game.warehouseTier] || game.coins<warehouseCosts[game.warehouseTier]} onClick={()=>send({type:'upgradeWarehouse'})}>
      {warehouseCosts[game.warehouseTier]===undefined ? tr(lang,'Maximum capacity','ความจุสูงสุด') : tr(lang,'Upgrade to ','เพิ่มความจุเป็น ')+warehouseTiers[game.warehouseTier+1]+' · '+warehouseCosts[game.warehouseTier]+' '+tr(lang,'coins','เหรียญ')+(game.level<warehouseLevels[game.warehouseTier]?' · '+tr(lang,'Level ','ระดับ ')+warehouseLevels[game.warehouseTier]:'')}
    </button>}
  </>
}
export function Build({game,lang,choose,land}:Props & {choose:(id:string)=>void;land:()=>void}) {
  const [kind,setKind]=useState('production')
  const tabs=[['production','Farm','ฟาร์ม'],['orchard','Orchard','สวนผลไม้'],['decoration','Decor','ของประดับ'],['land','Land','ที่ดิน']]
  return <>
    <nav className="panel-tabs" aria-label={tr(lang,'Build categories','หมวดสิ่งก่อสร้าง')}>
      {tabs.map(([id,en,th])=><button key={id} aria-pressed={kind===id} onClick={()=>id==='land'?land():setKind(id)}>{tr(lang,en,th)}</button>)}
    </nav>
    {buildings.filter(row=>row.cost>0 && (kind==='production'?!['decoration','orchard'].includes(row.kind):row.kind===kind)).map(row=><Row key={row.id} sprite={row.sprite} name={label(lang,row.name)}
      detail={row.size+'×'+row.size+' · '+row.cost+' '+tr(lang,'coins','เหรียญ')+(row.level>game.level?' · '+tr(lang,'Level ','ระดับ ')+row.level:'')}>
      <button disabled={row.level>game.level || row.cost>game.coins} onClick={()=>choose(row.id)}>{tr(lang,'Place','วาง')}</button>
    </Row>)}
  </>
}
export function Land({game,lang,send,highlight}:Props & {highlight?:number}) {
  const tier=game.zones.length-1
  const choices=Array.from({length:25},(_,zone)=>zone).filter(zone=>!game.zones.includes(zone)&&game.zones.some(other=>adjacentZone(zone,other)))
  const price=expansionCosts[tier]
  return price===undefined ? <p className="empty">{tr(lang,'All available land is unlocked.','ปลดล็อกที่ดินครบแล้ว')}</p> : <>
    <p className="empty">{tr(lang,'Expand into a neighboring zone.','ขยายไปยังพื้นที่ติดกัน')}</p>
    {choices.sort((a,b)=>Number(b===highlight)-Number(a===highlight)).map(zone=><Row key={zone} name={tr(lang,'Zone','โซน')+' '+(zone+1)}
      detail={price+' '+tr(lang,'coins','เหรียญ')+' · '+tr(lang,'Level ','ระดับ ')+expansionLevels[tier]}>
      <button disabled={game.coins<price || game.level<expansionLevels[tier]} onClick={()=>send({type:'expand',zone})}>{tr(lang,'Expand','ขยาย')}</button>
    </Row>)}
  </>
}
const orderSources=new Map([
  ...animals.map(animal=>[animal.product,animal.shelter] as const),
  ...orchards.map(orchard=>[orchard.id,orchard.building] as const),
  ...recipes.map(recipe=>[recipe.id,recipe.building] as const),
])
export function Orders({game,lang,send,now,openSource}:Props & {openSource:(source:string)=>void}) {
  const [delivered,setDelivered]=useState<Record<number,number>>({})
  const time=clock(game,now)
  return <div className="order-grid">{game.orders.map((slot,index)=>{
    const order=slot.order
    const complete=!order && delivered[index]===slot.refillAt
    const ready=!!order && hasStock(game,order.lines)
    return <article className="order-card" key={index} data-state={ready?'ready':complete?'delivered':order?'missing':'waiting'}>
      <strong>{order?.customer && customerIndex[order.customer]
        ? label(lang,customerIndex[order.customer].name)
        : tr(lang,'Order ','ออเดอร์ ')+(index+1)}</strong>
      <p className="order-state">{ready?tr(lang,'Ready to deliver','พร้อมส่ง'):complete?tr(lang,'Delivered','ส่งแล้ว'):
        order?tr(lang,'Items missing','ของยังไม่ครบ'):tr(lang,'Waiting for a new order','รอออเดอร์ใหม่')}</p>
      {order ? <>
        <ul>{Object.entries(order.lines).map(([id,n])=>{
          const owned=quantity(game,id)
          const source=orderSources.get(id)??'market'
          return <li key={id}>
            <div>{label(lang,goodIndex[id].name)} <b>{owned}/{n}</b></div>
            {owned<n && <div className="order-missing">
              <small>{tr(lang,'Need ','ขาดอีก ')}{n-owned}</small>
              <button className="secondary" aria-label={tr(lang,'Find ','หาที่มาของ ')+label(lang,goodIndex[id].name)}
                onClick={()=>openSource(source)}>{source==='market'?tr(lang,'Market','ตลาด'):label(lang,buildingIndex[source].name)}</button>
            </div>}
          </li>
        })}</ul>
        <small>+{order.coins} {tr(lang,'coins','เหรียญ')} · +{order.xp} XP</small>
        <div className="actions"><button disabled={!ready} onClick={()=>{
          if(send({type:'order',slot:index})) setDelivered(previous=>({...previous,[index]:useFarm.getState().game.orders[index].refillAt}))
        }}>{tr(lang,'Deliver','ส่งของ')}</button>
          <button className="secondary" onClick={()=>send({type:'rejectOrder',slot:index})}>{tr(lang,'Skip','ข้าม')}</button></div>
      </> : <p>{tr(lang,'New delivery in ','ออเดอร์ใหม่ใน ')}{countdown(slot.refillAt-time)}</p>}
    </article>
  })}</div>
}
export function Missions({game,lang,send}:Props) {
  const [tab,setTab]=useState('missions')
  const daily=game.daily
  const tabs=[['missions','Farm','ฟาร์ม'],['daily','Daily','รายวัน'],['awards','Awards','รางวัล'],['stats','Stats','สถิติ']]
  return <>
    <nav className="panel-tabs" aria-label={tr(lang,'Mission categories','หมวดภารกิจ')}>
      {tabs.map(([id,en,th])=><button key={id} aria-pressed={tab===id} onClick={()=>setTab(id)}>{tr(lang,en,th)}</button>)}
    </nav>
    {tab==='missions' && <ol className="mission-list">{missions.map(({id,name,coins,xp})=>
      <li key={id} className={game.missions.some(done=>done===id)?'done':undefined}><Icon name="missions"/><span>{label(lang,name)}</span>
        <small>{game.missions.some(done=>done===id)?tr(lang,'Complete','เสร็จแล้ว'):coins+' '+tr(lang,'coins','เหรียญ')+' · '+xp+' XP'}</small></li>
    )}</ol>}
    {tab==='daily' && daily?.tasks.map(id=>{
      const goal=dailyIndex[id]
      const progress=(game.stats[goal.stat]??0)-(daily.baseline[goal.stat]??0)
      return <Row key={id} name={label(lang,goal.name)} detail={Math.min(progress,goal.threshold)+'/'+goal.threshold+' · '+goal.coins+' '+tr(lang,'coins','เหรียญ')}>
        <button disabled={progress<goal.threshold||daily.claimed.includes(id)} onClick={()=>send({type:'claimDaily',id})}>
          {daily.claimed.includes(id)?tr(lang,'Claimed','รับแล้ว'):tr(lang,'Claim','รับรางวัล')}
        </button>
      </Row>
    })}
    {tab==='awards' && achievements.map(item=>{
      const goal=achievementIndex[item.id]
      const progress=game.stats[goal.stat]??0
      return <Row key={goal.id} name={label(lang,goal.name)+' · '+goal.id.at(-1)} detail={Math.min(progress,goal.threshold)+'/'+goal.threshold+' · '+goal.coins+' '+tr(lang,'coins','เหรียญ')}>
        <button disabled={progress<goal.threshold||game.achievements.includes(goal.id)} onClick={()=>send({type:'claimAchievement',id:goal.id})}>
          {game.achievements.includes(goal.id)?tr(lang,'Claimed','รับแล้ว'):tr(lang,'Claim','รับรางวัล')}
        </button>
      </Row>
    })}
    {tab==='stats' && <>
      <p className="empty">{tr(lang,'Level','ระดับ')} {game.level}/{maxLevel}</p>
      {achievements.filter(goal=>goal.id.endsWith('_1')).map(goal=><Row key={goal.id} name={label(lang,goal.name)} detail={(game.stats[goal.stat]??0).toLocaleString(lang)}/>)}
      <Row name={tr(lang,'Coins spent','เหรียญที่ใช้')} detail={(game.stats.spent??0).toLocaleString(lang)}/>
    </>}
  </>
}
export function Context({game,lang,now,object,send,move}:Props & {object:FarmObject;move:()=>void}) {
  const row=buildingIndex[object.definition]
  const time=clock(game,now)
  const free=capacity(game)-stockUsed(game)
  const herd=game.herd.filter(animal=>animal.shelter===object.id)
  const readyAnimals=herd.filter(animal=>animal.ready!==undefined && animal.ready<=time)
  const readyJobs=object.jobs.filter(job=>job.end<=time)
  if(row.kind==='warehouse') return <><Inventory game={game} lang={lang} send={send} now={now}/><button className="secondary wide" onClick={move}>{tr(lang,'Move this object','ย้ายสิ่งนี้')}</button></>
  return <>
    {row.kind==='plot' && (object.plant ?
      <Row name={label(lang,cropIndex[object.plant.crop].name)} sprite={object.plant.crop+'-2'}
        detail={object.plant.ready<=time?(free<2?tr(lang,'Need 2 free storage spaces','ต้องมีที่ว่างในโกดัง 2 ช่อง'):tr(lang,'Ready to harvest','พร้อมเก็บเกี่ยว')):
          tr(lang,'Growing · ','กำลังโต · ')+countdown(object.plant.ready-time)}>
        <button disabled={object.plant.ready>time || free<2} onClick={()=>send({type:'harvest',plot:object.id})}>{tr(lang,'Harvest','เก็บเกี่ยว')}</button>
      </Row> : crops.filter(crop=>crop.level<=game.level).map(crop=>
        <Row key={crop.id} name={label(lang,crop.name)} sprite={crop.id+'-2'} detail={quantity(game,crop.id)+' '+tr(lang,'available','ในโกดัง')+' · '+countdown(crop.seconds*1000)}>
          <button disabled={!quantity(game,crop.id)} onClick={()=>send({type:'plant',plot:object.id,crop:crop.id})} aria-label={tr(lang,'Plant ','ปลูก ')+label(lang,crop.name)}>{tr(lang,'Plant','ปลูก')}</button>
        </Row>))}
    {row.kind==='machine' && <>
      <h3>{tr(lang,'Production queue','คิวผลิต')} · {object.jobs.length}/{2+object.queueTier}</h3>
      {object.jobs.length===0 && <p className="empty">{tr(lang,'Choose a recipe below.','เลือกสูตรด้านล่าง')}</p>}
      {readyJobs.length>0 && free<recipeIndex[readyJobs[0].recipe].amount && <p className="empty">{tr(lang,'Make room in the warehouse to collect.','เพิ่มที่ว่างในโกดังก่อนเก็บสินค้า')}</p>}
      {readyJobs.length>1 && <button className="wide" disabled={free<recipeIndex[readyJobs[0].recipe].amount}
        onClick={()=>{for(const job of readyJobs){
          if(useFarm.getState().game.objects.find(item=>item.id===object.id)?.jobs[0]?.end!==job.end) break
          if(!send({type:'collectJob',machine:object.id})) break
        }}}>{tr(lang,'Collect ready jobs','เก็บงานที่เสร็จแล้ว')} · {readyJobs.length}</button>}
      {object.jobs.map((job,index)=><Row key={job.recipe+'-'+job.start} name={label(lang,goodIndex[job.recipe].name)} sprite={goodIndex[job.recipe].sprite}
        detail={job.end<=time?tr(lang,'Ready','พร้อมเก็บ'):job.start>time?tr(lang,'Starts in ','เริ่มใน ')+countdown(job.start-time):tr(lang,'Finishes in ','เสร็จใน ')+countdown(job.end-time)}>
        <button disabled={index!==0 || job.end>time || free<recipeIndex[job.recipe].amount} onClick={()=>send({type:'collectJob',machine:object.id})}>{tr(lang,'Collect','เก็บ')}</button>
      </Row>)}
      <h3>{tr(lang,'Recipes','สูตรผลิต')}</h3>
      {recipes.filter(recipe=>recipe.building===row.id).map(recipe=>{
        const locked=recipe.level>game.level, full=object.jobs.length>=2+object.queueTier
        const missing=!hasStock(game,recipe.inputs)
        const reason=locked?tr(lang,'Unlocks at level ','ปลดล็อกระดับ ')+recipe.level:full?tr(lang,'Queue full','คิวเต็ม'):
          missing?tr(lang,'Need ingredients','วัตถุดิบไม่พอ'):undefined
        const ingredients=Object.entries(recipe.inputs).map(([id,n])=>label(lang,goodIndex[id].name)+' '+quantity(game,id)+'/'+n)
        return <Row key={recipe.id} name={label(lang,goodIndex[recipe.id].name)+' ×'+recipe.amount}
          sprite={goodIndex[recipe.id].sprite} detail={ingredients.join(' · ')+' · '+countdown(recipe.seconds*1000)+(reason?' · '+reason:'')}>
          <button disabled={!!reason} aria-label={tr(lang,'Make ','ผลิต ')+label(lang,goodIndex[recipe.id].name)}
            onClick={()=>send({type:'enqueue',machine:object.id,recipe:recipe.id})}>{tr(lang,'Make','ผลิต')}</button>
        </Row>
      })}
      {queueCosts[object.queueTier]!==undefined && <button className="secondary wide" disabled={game.level<queueLevels[object.queueTier] || game.coins<queueCosts[object.queueTier]}
        onClick={()=>send({type:'upgradeQueue',machine:object.id})}>{tr(lang,'Upgrade queue','อัปเกรดคิว')} · {queueCosts[object.queueTier]} · Lv {queueLevels[object.queueTier]}</button>}
    </>}
    {row.kind==='shelter' && <>
      {herd.length>1 && <p className="empty">{tr(lang,'Swipe across Feed or Collect buttons.','ลากผ่านปุ่มให้อาหารหรือปุ่มเก็บ')}</p>}
      {readyAnimals.length>1 && <button className="wide" disabled={free===0}
        onClick={()=>{for(const animal of readyAnimals.slice(0,free)) if(!send({type:'collectAnimal',animal:animal.id})) break}}>
        {tr(lang,'Collect ready products','เก็บผลิตผลที่พร้อม')} · {Math.min(readyAnimals.length,free)}/{readyAnimals.length}
      </button>}
      <AnimalSweep send={send}>{herd.map((animal,index)=>{
        const species=animalIndex[animal.species]
        const ready=animal.ready!==undefined && animal.ready<=time
        const feed=label(lang,goodIndex[species.feed].name)+' '+quantity(game,species.feed)+'/1'
        const detail=ready ? label(lang,goodIndex[species.product].name)+' · '+(free>0?tr(lang,'Ready to collect','พร้อมเก็บ'):tr(lang,'Storage full','โกดังเต็ม')) :
          animal.ready===undefined?tr(lang,'Hungry','หิว')+' · '+feed:tr(lang,'Producing · ','กำลังผลิต · ')+countdown(animal.ready-time)
        const action=ready?'collectAnimal':'feed'
        return <Row key={animal.id} sprite={species.id+'-0'} name={label(lang,species.name)+' '+(index+1)} detail={detail}>
          <button data-animal={animal.id} data-action={action} disabled={ready?free===0:animal.ready!==undefined||!quantity(game,species.feed)}
            onClick={()=>send({type:action,animal:animal.id})}>{ready?tr(lang,'Collect','เก็บ'):tr(lang,'Feed','ให้อาหาร')}</button>
        </Row>
      })}</AnimalSweep>
      {animals.filter(animal=>animal.shelter===row.id).map(animal=><Row key={animal.id} name={label(lang,animal.name)} detail={animal.cost+' '+tr(lang,'coins','เหรียญ')}>
        <button disabled={game.coins<animal.cost || game.herd.filter(item=>item.shelter===object.id).length>=4} onClick={()=>send({type:'buyAnimal',species:animal.id,shelter:object.id})}>{tr(lang,'Buy','ซื้อ')}</button>
      </Row>)}
    </>}
    {row.kind==='orchard' && (()=>{
      const orchard=orchardIndex[row.id]
      const fruit=goodIndex[orchard.id]
      const ready=(object.ready??Infinity)<=time
      return <Row name={label(lang,fruit.name)+' ×2'} sprite={fruit.sprite} detail={ready?tr(lang,'Ripe','สุกแล้ว'):countdown((object.ready??time)-time)}>
        <button disabled={!ready} onClick={()=>send({type:'collectFruit',object:object.id})}>{tr(lang,'Collect','เก็บ')}</button>
      </Row>
    })()}
    {row.kind==='pet_shelter' && <>
      <h3>{tr(lang,'Your pets','สัตว์เลี้ยงของคุณ')}</h3>
      <AnimalSweep send={send}>{herd.map((animal,index)=>{
        const pet=petIndex[animal.species]
        const waiting=animal.petFed===undefined?0:animal.petFed+21600000-time
        return <Row key={animal.id} sprite={pet.id+'-0'} name={label(lang,pet.name)+' '+(index+1)}
          detail={waiting>0?tr(lang,'Fed · ','ให้อาหารแล้ว · ')+countdown(waiting):label(lang,goodIndex[pet.food].name)+' '+quantity(game,pet.food)+'/1 · +5 XP'}>
          <button data-animal={animal.id} data-action="feedPet" disabled={waiting>0||!quantity(game,pet.food)} onClick={()=>send({type:'feedPet',animal:animal.id})}>{tr(lang,'Feed','ให้อาหาร')}</button>
        </Row>
      })}
      </AnimalSweep>
      {pets.map(pet=><Row key={pet.id} sprite={pet.id+'-0'} name={label(lang,pet.name)} detail={pet.cost+' '+tr(lang,'coins','เหรียญ')+' · '+tr(lang,'Level ','ระดับ ')+pet.level}>
        <button disabled={pet.level>game.level||game.coins<pet.cost||game.herd.filter(animal=>animal.shelter===object.id).length>=4} onClick={()=>send({type:'buyPet',species:pet.id,shelter:object.id})}>{tr(lang,'Adopt','รับเลี้ยง')}</button>
      </Row>)}
    </>}
    {row.kind==='house' && <p className="empty">{tr(lang,'Your home in Farm Village.','บ้านของคุณในหมู่บ้านฟาร์ม')}</p>}
    <button className="secondary wide" onClick={move}>{tr(lang,'Move this object','ย้ายสิ่งนี้')}</button>
  </>
}
