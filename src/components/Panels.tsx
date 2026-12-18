import { BuildingUpgrade } from './BuildingUpgrade'
import { timberTrees } from '../data/timber'
import { machineQueueCapacity, materialCosts, materialLevels, materialTiers, objectLevel, shelterCapacity, woodPrice } from '../game/core/upgrades'
import type { ObjectiveTarget } from './ObjectiveNotices'
import { recipeReady } from '../game/core/production'
import { challengeProgress } from '../game/core/challenges'
import { animalYield, cropYield } from '../game/core/climate'
import { questPrize, questProgress, questTemplates } from '../game/core/generalQuests'
import { useEffect, useMemo, useState } from 'react'
import { achievementIndex, achievements, animals, animalIndex, baitIndex, buildings, buildingIndex, coast, fishIndex, crops, cropIndex, customerIndex, dailyIndex, goodIndex, goods, levels, maxLevel, missions, orchardIndex, orchards, petIndex, pets, recipes, recipeIndex, seedPrice, starterFeedPrice, timberIndex } from '../data/catalogue'
import { type Action } from '../game/core/actions'
import { adjacentZone } from '../game/core/grid'
import { canRecover } from '../game/core/management'
import { capacity, clock, expansionCosts, expansionLevels, hasStock, achievementWood, dailyWood, missionWood, optionalWood, freeFor, materialCapacity, materialItem, materialUsed, quantity, queueCosts, queueLevels, stockUsed, warehouseCosts, warehouseLevels, warehouseTiers, xpToNext, type FarmObject, type Game } from '../game/core/state'
import { CoinAction, Trade } from './Trade'
import { useFarm } from '../store/farm'
import { Icon } from './icons'
import { Meter, PanelTabs, Row, SpriteIcon, Status } from './GameUI'
import { duration, label, tr, type Locale } from './labels'

type Props = { game:Game; lang:Locale; now:number; send:(action:Action)=>boolean }
export function Market({game,lang,send,plant}:Props & {plant:(id:string)=>void}) {
  const [selling,setSelling]=useState(false)
  const free=capacity(game)-stockUsed(game)
  const coin=tr(lang,'coins each','เหรียญต่อชิ้น')
  const unavailable=free===0?tr(lang,'Storage full','โกดังเต็ม'):tr(lang,'Need more coins','เหรียญไม่พอ')
  const feed=goodIndex.chicken_feed
  const seedRow=(crop:typeof crops[number])=>{
    const price=seedPrice(crop)
    const name=label(lang,crop.name)
    return <Row key={crop.id} sprite={crop.id+'-2'} name={name}
      detail={<>{price} {coin} · {quantity(game,crop.id)} {tr(lang,'owned','ในโกดัง')}
        {crop.level>game.level?<Status tone="neutral">{tr(lang,'Unlocks at level ','ปลดล็อกระดับ ')}{crop.level}</Status>:
          (free===0||game.coins<price)&&<Status tone="warning">{unavailable}</Status>}</>}>
      <Trade lang={lang} name={name} buy price={price} max={crop.level>game.level?0:Math.min(free,Math.floor(game.coins/price))}
        commit={count=>send({type:'buySeed',item:crop.id,count})}/>
    </Row>
  }
  return <>
    <InventoryCapacity game={game} lang={lang}/>
    <PanelTabs label={tr(lang,'Market actions','รายการในตลาด')} active={selling?'sell':'buy'}
      items={[[ 'buy',tr(lang,'Buy supplies','ซื้อเสบียง')],['sell',tr(lang,'Sell stock','ขายสินค้า')]]}
      choose={id=>setSelling(id==='sell')}/>
    {canRecover(game) && <button onClick={()=>send({type:'recoverSeeds'})}>{tr(lang,'Recover starter seeds','รับเมล็ดกู้เกม')}</button>}
    {selling ? <Inventory game={game} lang={lang} send={send} now={0} market/> : <>
    <Row sprite={goodIndex.wood.sprite} name={label(lang,goodIndex.wood.name)}
      detail={woodPrice+' '+coin+' · '+materialUsed(game)+' / '+materialCapacity(game)+' '+tr(lang,'Material Storage','คลังวัสดุ')}>
      <Trade lang={lang} name={label(lang,goodIndex.wood.name)} buy price={woodPrice}
        max={Math.min(freeFor(game,'wood'),Math.floor(game.coins/woodPrice))}
        commit={count=>send({type:'buyWood',count})}/>
    </Row>
    <details className="locked-seeds"><summary>{tr(lang,'Timber saplings','กล้าไม้ใช้สอย')}</summary>
      {timberTrees.map(tree=>{
        const owned=game.saplings?.[tree.id]??0
        const locked=game.level<tree.level
        const name=label(lang,tree.name)
        return <Row key={tree.id} name={name} sprite={tree.sprite}
          detail={<>{duration(lang,tree.minutes*60_000)} · {tree.yield} {label(lang,goodIndex.wood.name)} · {owned} {tr(lang,'saplings','ต้นกล้า')}
            {locked&&<Status>{tr(lang,'Level ','ระดับ ')}{tree.level}</Status>}</>}>
          <Trade lang={lang} name={name} buy price={tree.cost}
            max={locked?0:Math.min(1000-owned,Math.floor(game.coins/tree.cost))}
            commit={count=>send({type:'buySapling',tree:tree.id,count})}/>
          {owned>0&&<button className="secondary" onClick={()=>plant(tree.id)}>{tr(lang,'Plant sapling','ปลูกต้นกล้า')}</button>}
        </Row>
      })}
    </details>
    {crops.filter(crop=>crop.level<=game.level).map(seedRow)}
    <Row sprite={feed.sprite} name={tr(lang,'Starter chicken feed','อาหารไก่สำรอง')} detail={<>{starterFeedPrice} {coin} · {quantity(game,feed.id)} {tr(lang,'owned','ในโกดัง')}
      {(free===0||game.coins<starterFeedPrice)&&<Status tone="warning">{unavailable}</Status>}</>}>
      <Trade lang={lang} name={label(lang,feed.name)} buy price={starterFeedPrice} max={Math.min(free,Math.floor(game.coins/starterFeedPrice))}
        commit={count=>send({type:'buyFeed',count})}/>
    </Row>
    {crops.some(crop=>crop.level>game.level) && <details className="locked-seeds">
      <summary>{tr(lang,'Locked seeds','เมล็ดที่ยังไม่ปลดล็อก')}</summary>
      {crops.filter(crop=>crop.level>game.level).map(seedRow)}
    </details>}
    </>}
  </>
}

const fruitIds=new Set(orchards.map(row=>row.id))
const productIds=new Set(animals.map(row=>row.product))
const feedIds=new Set(animals.map(row=>row.feed))
const categories=[['all','All','ทั้งหมด'],['produce','Produce','พืชผล'],['animal','Animal','จากสัตว์'],
  ['feed','Feed','อาหารสัตว์'],['fish','Fish','ปลา'],['bait','Bait','เหยื่อ'],['crafted','Goods','แปรรูป']] as const
function categoryOf(id:string) {
  if(cropIndex[id] || fruitIds.has(id)) return 'produce'
  if(productIds.has(id)) return 'animal'
  if(fishIndex[id]) return 'fish'
  if(baitIndex[id]) return 'bait'
  return feedIds.has(id)?'feed':'crafted'
}
function InventoryCapacity({game,lang}:{game:Game;lang:Locale}) {
  const used=stockUsed(game), limit=capacity(game)
  return <div className="capacity"><strong>{used} / {limit}</strong>
    <span>{limit-used} {tr(lang,'free','ที่ว่าง')}</span>
    <Meter label={tr(lang,'Storage usage','พื้นที่โกดังที่ใช้')} value={used} max={limit}/></div>
}
export function Inventory({game,lang,send,market=false}:Props & {market?:boolean}) {
  const [materials,setMaterials]=useState(false)
  const tier=game.materialTier??0
  const [search,setSearch]=useState('')
  const [category,setCategory]=useState('all')
  const [sort,setSort]=useState('name')
  const query=search.trim().toLocaleLowerCase(lang)
  const quantities=game.stock
  const stock=useMemo(()=>goods.filter(good=>(quantities[good.id]??0)>0),[quantities])
  const filtered=useMemo(()=>stock.filter(good=>materialItem(good.id)===materials && (materials||category==='all'||categoryOf(good.id)===category) &&
    good.name.some(name=>name.toLocaleLowerCase(lang).includes(query)))
    .sort((a,b)=>(sort==='quantity'?quantities[b.id]-quantities[a.id]:sort==='value'?b.price-a.price:0) ||
      label(lang,a.name).localeCompare(label(lang,b.name),lang)),[stock,materials,category,lang,query,sort,quantities])
  return <>
    <PanelTabs label={tr(lang,'Storage type','ประเภทคลัง')} active={materials?'materials':'warehouse'}
      items={[['warehouse',tr(lang,'Warehouse','โกดัง')],['materials',tr(lang,'Material Storage','คลังวัสดุ')]]}
      choose={id=>{setMaterials(id==='materials');setSearch('')}}/>
    {materials?<div className="capacity"><strong>{materialUsed(game)} / {materialCapacity(game)}</strong>
      <span>{freeFor(game,'wood')} {tr(lang,'free','ที่ว่าง')}</span>
      <Meter label={tr(lang,'Material storage usage','พื้นที่คลังวัสดุที่ใช้')} value={Math.min(materialUsed(game),materialCapacity(game))} max={materialCapacity(game)}/>
    </div>:!market&&<InventoryCapacity game={game} lang={lang}/>}
    {!materials&&<div className="inventory-filters">
      <input type="search" aria-label={tr(lang,'Find items','ค้นหาสินค้า')} placeholder={tr(lang,'Find items','ค้นหาสินค้า')} value={search} onChange={event=>setSearch(event.target.value)}/>
      <select aria-label={tr(lang,'Item category','หมวดสินค้า')} value={category} onChange={event=>setCategory(event.target.value)}>
        {categories.map(([id,en,th])=><option key={id} value={id}>{tr(lang,en,th)}</option>)}
      </select>
      <details className="sort-control">
        <summary aria-label={tr(lang,'Sorting options','ตัวเลือกการเรียง')}><Icon name="sort"/></summary>
        <select aria-label={tr(lang,'Sort items','เรียงสินค้า')} value={sort} onChange={event=>setSort(event.target.value)}>
          <option value="name">{tr(lang,'Name','ชื่อ')}</option>
          <option value="quantity">{tr(lang,'Quantity','จำนวน')}</option>
          <option value="value">{tr(lang,'Unit price','ราคาต่อชิ้น')}</option>
        </select>
      </details>
    </div>}
    {filtered.length ? <div className="inventory-grid">{filtered.map(good=><Row className="stock-card" key={good.id} sprite={good.sprite} name={label(lang,good.name)}
      detail={<><strong className="stock-quantity">{quantity(game,good.id)} ×</strong> · {good.price} {tr(lang,'coins each','เหรียญต่อชิ้น')}
        {good.level>game.level&&<Status>{tr(lang,'Level ','ระดับ ')}{good.level}</Status>}</>}>
      <Trade lang={lang} name={label(lang,good.name)} price={good.price} max={quantity(game,good.id)}
        commit={count=>send({type:'sell',item:good.id,count})}/>
    </Row>)}</div> : <p className="empty">{materials?tr(lang,'Material storage is empty.','คลังวัสดุยังว่างอยู่'):stock.some(item=>!materialItem(item.id))?tr(lang,'No matching items','ไม่พบสินค้า'):tr(lang,'Your warehouse is empty.','โกดังยังว่างอยู่')}</p>}
    {!market&&materials&&<aside className="warehouse-upgrade">
      <div><strong>{tr(lang,'Material Storage upgrade','อัปเกรดคลังวัสดุ')}</strong>
        <div className="item-detail">{materialCosts[tier]===undefined?tr(lang,'Maximum capacity','ความจุสูงสุด'):
          materialTiers[tier+1]+' · '+tr(lang,'Player level ','ระดับผู้เล่น ')+materialLevels[tier]}</div>
      </div>
      {materialCosts[tier]!==undefined&&<CoinAction lang={lang} text={tr(lang,'Upgrade','อัปเกรด')} price={materialCosts[tier]}
        disabled={game.level<materialLevels[tier]||game.coins<materialCosts[tier]}
        commit={()=>send({type:'upgradeMaterials',tier:tier+1})}/>}
    </aside>}
    {!market&&!materials&&<aside className="warehouse-upgrade">
      <div><strong>{tr(lang,'Warehouse upgrade','อัปเกรดโกดัง')}</strong>
        <div className="item-detail">{warehouseCosts[game.warehouseTier]===undefined?tr(lang,'Maximum capacity','ความจุสูงสุด'):
          tr(lang,'Upgrade to ','เพิ่มความจุเป็น ')+warehouseTiers[game.warehouseTier+1]+' · '+warehouseCosts[game.warehouseTier].toLocaleString(lang)+' '+tr(lang,'coins','เหรียญ')+
          (game.level<warehouseLevels[game.warehouseTier]?' · '+tr(lang,'Level ','ระดับ ')+warehouseLevels[game.warehouseTier]:'')}</div>
      </div>
      {warehouseCosts[game.warehouseTier]!==undefined&&<CoinAction lang={lang} text={tr(lang,'Upgrade','อัปเกรด')} price={warehouseCosts[game.warehouseTier]}
        disabled={game.level<warehouseLevels[game.warehouseTier]||game.coins<warehouseCosts[game.warehouseTier]}
        commit={()=>send({type:'upgradeWarehouse'})}/>}
    </aside>}
  </>
}
export function Build({game,lang,send,choose,land}:Props & {choose:(id:string)=>void;land:()=>void}) {
  const [kind,setKind]=useState('production')
  const tabs=[['production','Farm','ฟาร์ม'],['orchard','Orchard','สวนผลไม้'],['decoration','Decor','ของประดับ'],['land','Land','ที่ดิน']]
  const listings=buildings.filter(row=>row.cost>0)
  const groups=kind==='production' ? [
    {name:tr(lang,'Farm essentials','ของใช้ในฟาร์ม'),items:listings.filter(row=>['plot','warehouse','house'].includes(row.kind))},
    {name:tr(lang,'Animal housing','ที่เลี้ยงสัตว์'),items:listings.filter(row=>row.kind.endsWith('shelter'))},
    {name:tr(lang,'Production machines','เครื่องผลิต'),items:listings.filter(row=>row.kind==='machine')},
  ] : [{name:undefined,items:listings.filter(row=>row.kind===kind)}]
  return <>
    <PanelTabs label={tr(lang,'Build categories','หมวดสิ่งก่อสร้าง')} items={tabs.map(([id,en,th])=>[id,tr(lang,en,th)])}
      active={kind} choose={id=>id==='land'?land():setKind(id)}/>
    {(kind==='production'||kind==='orchard')&&<BuildingUpgrade game={game} lang={lang} send={send}
      target={kind==='production'?'plot':'orchard'} sprite={kind==='production'?'soil':buildingIndex[orchards[0].building].sprite}
      name={kind==='production'?tr(lang,'All farmland','ทุกแปลงเพาะปลูก'):tr(lang,'All orchards','สวนผลไม้ทั้งหมด')}/>}
    {groups.map(({name,items})=><section key={name??kind} className="catalogue-group">
      {name&&<h3>{name}</h3>}
      <div className="catalogue-grid">{items.map(row=>{
        const locked=row.level>game.level
        return <Row key={row.id} sprite={row.sprite} name={label(lang,row.name)} className="building-card"
          detail={<>{row.size}×{row.size} · {row.cost.toLocaleString(lang)} {tr(lang,'coins','เหรียญ')}
            {locked?<Status>{tr(lang,'Unlocks at level ','ปลดล็อกระดับ ')}{row.level}</Status>:
              row.cost>game.coins&&<Status tone="warning">{tr(lang,'Need more coins','เหรียญไม่พอ')}</Status>}</>}>
          <button disabled={locked||row.cost>game.coins} onClick={()=>choose(row.id)}>{tr(lang,'Place','วาง')}</button>
        </Row>
      })}</div>
    </section>)}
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
      <CoinAction lang={lang} text={tr(lang,'Expand','ขยาย')} price={price} disabled={game.coins<price||game.level<expansionLevels[tier]} commit={()=>send({type:'expand',zone})}/>
    </Row>)}
  </>
}
const orderSources=new Map([
  ...animals.map(animal=>[animal.product,animal.shelter] as const),
  ...orchards.map(orchard=>[orchard.id,orchard.building] as const),
  ...recipes.map(recipe=>[recipe.id,recipe.building] as const),
])
export function Orders({game,lang,send,now,openSource,target}:Props & {openSource:(source:string)=>void;target?:string}) {
  useObjectiveDetail(target)
  const [delivered,setDelivered]=useState<Record<number,number>>({})
  const time=clock(game,now)
  return <div className="order-grid">{game.orders.map((slot,index)=>{
    const order=slot.order
    const complete=!order && delivered[index]===slot.refillAt
    const ready=!!order && hasStock(game,order.lines)
    return <article className="order-card" id={'objective-'+index} key={index} data-state={ready?'ready':complete?'delivered':order?'missing':'waiting'}>
      <strong>{order?.customer && customerIndex[order.customer]
        ? label(lang,customerIndex[order.customer].name)
        : tr(lang,'Order ','ออเดอร์ ')+(index+1)}</strong>
      <Status tone={ready||complete?'ready':order?'warning':'neutral'}>{ready?tr(lang,'Ready to deliver','พร้อมส่ง'):
        complete?tr(lang,'Delivered','ส่งแล้ว'):order?tr(lang,'Items missing','ของยังไม่ครบ'):tr(lang,'Waiting for a new order','รอออเดอร์ใหม่')}</Status>
      {order ? <>
        <div className="rewards"><Icon name="coin"/> +{order.coins} {tr(lang,'coins','เหรียญ')} <Icon name="missions"/> +{order.xp} XP</div>
        {ready&&<div className="actions"><button onClick={()=>{
          if(send({type:'order',slot:index})) setDelivered(previous=>({...previous,[index]:useFarm.getState().game.orders[index].refillAt}))
        }}>{tr(lang,'Deliver','ส่งของ')}</button>
          <button className="secondary" onClick={()=>send({type:'rejectOrder',slot:index})}>{tr(lang,'Skip','ข้าม')}</button>
        </div>}
        <ul>{Object.entries(order.lines).map(([id,n])=>{
          const owned=quantity(game,id)
          const source=fishIndex[id]?'coast':orderSources.get(id)??'market'
          return <li key={id} data-short={owned<n}>
            <div className="order-item"><SpriteIcon sprite={goodIndex[id].sprite}/>
              <div className="order-quantity">
                <span>{label(lang,goodIndex[id].name)} <b aria-label={tr(lang,'Owned ','มี ')+owned+' / '+tr(lang,'Required ','ต้องใช้ ')+n}>{owned}/{n}</b></span>
                {owned<n&&<small>{tr(lang,'Need ','ขาดอีก ')}{n-owned}</small>}
              </div>
            </div>
            {owned<n&&<button className="secondary order-source" aria-label={tr(lang,'Find ','หาที่มาของ ')+label(lang,goodIndex[id].name)}
              onClick={()=>openSource(source)}>{source==='market'?tr(lang,'Market','ตลาด'):source==='coast'?label(lang,coast.facilities.fish.name):label(lang,buildingIndex[source].name)}</button>}
          </li>
        })}</ul>
        {!ready&&<div className="actions"><button disabled>{tr(lang,'Deliver','ส่งของ')}</button>
          <button className="secondary" onClick={()=>send({type:'rejectOrder',slot:index})}>{tr(lang,'Skip','ข้าม')}</button>
        </div>}
      </> : <p>{tr(lang,'New delivery in ','ออเดอร์ใหม่ใน ')}{duration(lang,slot.refillAt-time)}</p>}
    </article>
  })}</div>
}
function useObjectiveDetail(id?:string){
  useEffect(()=>{
    if(id!==undefined) document.getElementById('objective-'+id)?.scrollIntoView({block:'nearest'})
  },[id])
}
export function Missions({game,lang,send,now,target}:Props & {target?:ObjectiveTarget}) {
  const [tab,setTab]=useState<string>(target?.tab??'missions')
  useObjectiveDetail(target?.id)
  const daily=game.daily
  const tabs=[['missions','Farm','ฟาร์ม'],['general','Quests','เควสต์'],['daily','Daily','รายวัน'],['awards','Awards','รางวัล'],['stats','Stats','สถิติ']]
  return <>
    <PanelTabs label={tr(lang,'Mission categories','หมวดภารกิจ')} items={tabs.map(([id,en,th])=>[id,tr(lang,en,th)])}
      active={tab} choose={setTab}/>
    {tab==='missions' && <ol className="mission-list">{missions.map(({id,name,coins,xp})=>
      <li id={'objective-'+id} key={id} className={game.missions.some(done=>done===id)?'done':undefined}><Icon name="missions"/><span>{label(lang,name)}</span>
        <small>{game.missions.some(done=>done===id)?tr(lang,'Complete','เสร็จแล้ว'):coins+' '+tr(lang,'coins','เหรียญ')+' · '+xp+' XP'+(missionWood(id)?' · +'+missionWood(id)+' '+label(lang,goodIndex.wood.name):'')}</small></li>
    )}</ol>}
    {tab==='general' && game.quests?.map((slot,index)=>{
      const goal=slot.goal
      if(!goal) return <Row key={index} name={tr(lang,'Next quest','เควสต์ถัดไป')}
        detail={duration(lang,slot.availableAt-clock(game,now))}/>
      const template=questTemplates[goal.kind]
      const prize=questPrize(goal)
      const progress=questProgress(game,goal)
      return <Row key={index} id={'objective-'+index} name={label(lang,template.name)} sprite={template.sprite}
        detail={<QuestProgress lang={lang} progress={progress} goal={{...prize,wood:optionalWood(game,prize.wood)}}/>}>
        {progress>=prize.threshold?
          <button onClick={()=>send({type:'claimQuest',slot:index,revision:slot.revision})}>{tr(lang,'Claim','รับรางวัล')}</button>:
          <button className="secondary" onClick={()=>send({type:'skipQuest',slot:index,revision:slot.revision})}>{tr(lang,'Skip','ข้าม')}</button>}
      </Row>
    })}
    {tab==='daily' && daily?.tasks.map(id=>{
      const goal=dailyIndex[id]
      const progress=challengeProgress(game,goal.stat,true)
      return <Row key={id} id={'objective-'+id} name={label(lang,goal.name)} detail={<QuestProgress lang={lang} progress={progress} goal={{...goal,wood:optionalWood(game,dailyWood(id))}}/>}>
        <button disabled={progress<goal.threshold||daily.claimed.includes(id)} onClick={()=>send({type:'claimDaily',id})}>
          {daily.claimed.includes(id)?tr(lang,'Claimed','รับแล้ว'):tr(lang,'Claim','รับรางวัล')}
        </button>
      </Row>
    })}
    {tab==='awards' && achievements.map(item=>{
      const goal=achievementIndex[item.id]
      const progress=challengeProgress(game,goal.stat,false)
      return <Row key={goal.id} id={'objective-'+goal.id} name={label(lang,goal.name)} detail={<QuestProgress lang={lang} progress={progress} goal={{...goal,wood:optionalWood(game,achievementWood(goal.id))}}/>}>
        <button disabled={progress<goal.threshold||game.achievements.includes(goal.id)} onClick={()=>send({type:'claimAchievement',id:goal.id})}>
          {game.achievements.includes(goal.id)?tr(lang,'Claimed','รับแล้ว'):tr(lang,'Claim','รับรางวัล')}
        </button>
      </Row>
    })}
    {tab==='stats' && <>
      <p className="empty">{tr(lang,'Level','ระดับ')} {game.level}/{maxLevel}</p>
      {achievements.filter(goal=>goal.id.endsWith('_1')).map(goal=><Row key={goal.id} id={'objective-'+goal.id} name={label(lang,goal.name)} detail={(game.stats[goal.stat]??0).toLocaleString(lang)}/>)}
      <Row name={tr(lang,'Coins spent','เหรียญที่ใช้')} detail={(game.stats.spent??0).toLocaleString(lang)}/>
    </>}
  </>
}
function QuestProgress({lang,progress,goal}:{lang:Locale;progress:number;goal:{threshold:number;coins:number;xp:number;wood?:number}}){
  return <div className="quest-meter">
    <div><b>{Math.min(progress,goal.threshold)}/{goal.threshold}</b> · +{goal.coins} {tr(lang,'coins','เหรียญ')} · +{goal.xp} XP{(goal.wood??0)>0&&<> · +{goal.wood} {label(lang,goodIndex.wood.name)}</>}</div>
    <Meter label={tr(lang,'Goal progress','ความคืบหน้าภารกิจ')} value={progress} max={goal.threshold}/>
  </div>
}

export function levelUnlocks(level:number){
  return [
    ...crops.filter(row=>row.level===level).map(row=>({id:'crop-'+row.id,name:row.name,sprite:row.id+'-2'})),
    ...buildings.filter(row=>row.level===level).map(row=>({...row,id:'building-'+row.id})),
    ...[...animals,...pets].filter(row=>row.level===level).map(row=>({...row,id:'animal-'+row.id,sprite:row.id+'-0'})),
    ...Object.entries(coast.facilities).filter(([,row])=>row.level===level)
      .map(([id,row])=>({id:'coast-'+id,name:row.name,sprite:id==='fish'?'coast-cove':id==='boat'?'coast-boat':'coast-stall'})),
    ...coast.fish.filter(row=>row.level===level).map(row=>({...row,sprite:row.id})),
    ...coast.rods.filter((rod,index)=>index>0&&rod.level===level)
      .map(rod=>({id:'rod-'+rod.level,name:rod.name,sprite:'river_lure'})),
    ...recipes.filter(row=>row.level===level).map(row=>({...goodIndex[row.id],id:'recipe-'+row.id})),
  ]
}

function UnlockList({items,lang}:{items:ReturnType<typeof levelUnlocks>;lang:Locale}){
  return <ul className="unlock-list">{items.map(row=><li key={row.id}><SpriteIcon sprite={row.sprite}/>{label(lang,row.name)}</li>)}</ul>
}

export function Progression({game,lang}:{game:Game;lang:Locale}){
  const current=game.level, next=current<maxLevel?current+1:undefined
  const max=xpToNext(current)
  const unlocks=next===undefined?[]:levelUnlocks(next)
  const currentUnlocks=current===1?[]:levelUnlocks(current)
  return <>
    <div className="progress-summary">
      <span className="level-seal">{current}</span>
      <div><strong>{tr(lang,'Level ','ระดับ ')}{current} / {maxLevel}</strong>
        <Meter label={tr(lang,'Experience','ค่าประสบการณ์')} value={next?game.xp:max} max={max}/>
        <small>{next?game.xp+' / '+max+' XP':tr(lang,'Maximum level','ระดับสูงสุด')}</small>
      </div>
    </div>
    {next!==undefined&&<>
      <h3>{tr(lang,'Next level ','ระดับถัดไป ')}{next}</h3>
      <div className="rewards"><Icon name="coin"/> +{levels[next-1].reward} {tr(lang,'coins','เหรียญ')}</div>
      {unlocks.length>0&&<UnlockList items={unlocks} lang={lang}/>}
    </>}
    {currentUnlocks.length>0&&<details className="locked-seeds">
      <summary>{tr(lang,'Unlocked at level ','ปลดล็อกแล้วที่ระดับ ')}{current}</summary>
      <UnlockList items={currentUnlocks} lang={lang}/>
    </details>}
  </>
}

export function Context({game,lang,now,object,send,move}:Props & {object:FarmObject;move:()=>void}) {
  const row=buildingIndex[object.definition]
  const time=clock(game,now)
  const free=capacity(game)-stockUsed(game)
  const herd=game.herd.filter(animal=>animal.shelter===object.id)
  const harvestAmount=object.plant?cropYield(object.plant,object.id):2
  const readyAnimals=herd.filter(animal=>animal.ready!==undefined && animal.ready<=time)
  let room=free
  const collectableAnimals=readyAnimals.filter(animal=>{
    const amount=animalYield(animal)
    if(amount>room) return false
    room-=amount
    return true
  })
  const queueCapacity=machineQueueCapacity(objectLevel(object),object.queueTier)
  const readyJobs=object.jobs.filter(job=>job.end<=time)
  const timber=timberIndex[row.id]
  if(timber){
    const ready=(object.ready??Infinity)<=time
    const full=freeFor(game,'wood')<timber.yield
    return <Row name={label(lang,timber.name)} sprite={timber.sprite} detail={ready?
      (full?tr(lang,'Make room in Material Storage','เพิ่มที่ว่างในคลังวัสดุ'):timber.yield+' '+label(lang,goodIndex.wood.name)):
      duration(lang,(object.ready??time)-time)}>
      <button disabled={!ready||full} onClick={()=>send({type:'harvestTimber',object:object.id})}>{tr(lang,'Gather wood','เก็บไม้')}</button>
    </Row>
  }
  if(row.kind==='warehouse') return <><Inventory game={game} lang={lang} send={send} now={now}/><button className="secondary wide" onClick={move}>{tr(lang,'Move this object','ย้ายสิ่งนี้')}</button></>
  return <>
    <BuildingUpgrade game={game} lang={lang} send={send} target={row.kind==='plot'||row.kind==='orchard'?row.kind:object.id} sprite={row.sprite}
      name={row.kind==='orchard'?tr(lang,'All orchards','สวนผลไม้ทั้งหมด'):row.kind==='plot'?tr(lang,'All farmland','ทุกแปลงเพาะปลูก'):label(lang,row.name)}/>
    {row.kind==='plot' && (object.plant ?
      <Row name={label(lang,cropIndex[object.plant.crop].name)} sprite={object.plant.crop+'-2'}
        detail={object.plant.ready<=time?(free<harvestAmount?tr(lang,'Need '+harvestAmount+' free storage spaces','ต้องมีที่ว่างในโกดัง '+harvestAmount+' ช่อง'):tr(lang,'Ready to harvest','พร้อมเก็บเกี่ยว')):
          tr(lang,'Growing · ','กำลังโต · ')+duration(lang,object.plant.ready-time)}>
        <button disabled={object.plant.ready>time || free<harvestAmount} onClick={()=>send({type:'harvest',plot:object.id})}>{tr(lang,'Harvest','เก็บเกี่ยว')}</button>
      </Row> : null)}
    {row.kind==='machine' && <>
      <div className="queue-header">
        <h3>{tr(lang,'Production queue','คิวผลิต')}</h3>
        <div className="queue-slots" aria-hidden="true">{Array.from({length:queueCapacity},(_,index)=>
          <span key={index} data-state={index<readyJobs.length?'ready':index<object.jobs.length?'filled':'free'}/>)}</div>
        <strong>{object.jobs.length}/{queueCapacity}</strong>
      </div>
      {readyJobs.length>0 && free<recipeIndex[readyJobs[0].recipe].amount && <p className="empty">{tr(lang,'Make room in the warehouse to collect.','เพิ่มที่ว่างในโกดังก่อนเก็บสินค้า')}</p>}
      {readyJobs.length>1 && <button className="wide" disabled={free<recipeIndex[readyJobs[0].recipe].amount}
        onClick={()=>{for(const job of readyJobs){
          if(useFarm.getState().game.objects.find(item=>item.id===object.id)?.jobs[0]?.end!==job.end) break
          if(!send({type:'collectJob',machine:object.id})) break
        }}}>{tr(lang,'Collect ready jobs','เก็บงานที่เสร็จแล้ว')} · {readyJobs.length}</button>}
      <div className="production-jobs">{object.jobs.map((job,index)=>{
        const product=goodIndex[job.recipe]
        const amount=recipeIndex[job.recipe].amount
        const ready=job.end<=time, queued=job.start>time
        const status=ready?tr(lang,'Ready','พร้อมเก็บ'):queued?tr(lang,'Queued','รอคิว'):tr(lang,'Producing','กำลังผลิต')
        return <Row key={job.recipe+'-'+job.start} name={label(lang,product.name)+' ×'+amount} sprite={product.sprite}
          detail={<><Status tone={ready?'ready':queued?'neutral':'active'}>{status}</Status>
            {!ready&&<span>{queued?tr(lang,'Starts in ','เริ่มใน '):tr(lang,'Finishes in ','เสร็จใน ')}{duration(lang,(queued?job.start:job.end)-time)}</span>}</>}>
          <button disabled={index!==0||!ready||free<amount} onClick={()=>send({type:'collectJob',machine:object.id})}>{tr(lang,'Collect','เก็บ')}</button>
        </Row>
      })}</div>
      <h3>{tr(lang,'Recipes','สูตรผลิต')}</h3>
      {recipes.filter(recipe=>recipe.building===row.id).map(recipe=>{
        const locked=recipe.level>game.level, full=object.jobs.length>=queueCapacity
        const missing=!hasStock(game,recipe.inputs)
        const reason=locked?tr(lang,'Unlocks at level ','ปลดล็อกระดับ ')+recipe.level:full?tr(lang,'Queue full','คิวเต็ม'):
          missing?tr(lang,'Need ingredients','วัตถุดิบไม่พอ'):undefined
        const product=goodIndex[recipe.id]
        const starts=Math.max(time,object.jobs.at(-1)?.end??time)
        return <Row key={recipe.id} name={label(lang,product.name)+' ×'+recipe.amount}
          sprite={product.sprite} detail={<>
            <span className="time-detail"><Icon name="clock"/>{duration(lang,recipeReady(recipe,starts,undefined,objectLevel(object))-starts)}</span>
            <ul className="ingredient-list" aria-label={tr(lang,'Ingredients in storage / required','วัตถุดิบในโกดัง / ที่ต้องใช้')}>
              {Object.entries(recipe.inputs).map(([id,n])=>{
                const owned=quantity(game,id)
                return <li key={id} data-short={owned<n}>{label(lang,goodIndex[id].name)} <b>{owned}/{n}</b></li>
              })}
            </ul>
            {reason&&<Status tone={locked?'neutral':'warning'}>{reason}</Status>}
          </>}>
          <button disabled={!!reason} aria-label={tr(lang,'Make ','ผลิต ')+label(lang,goodIndex[recipe.id].name)}
            onClick={()=>send({type:'enqueue',machine:object.id,recipe:recipe.id})}>{tr(lang,'Make','ผลิต')}</button>
        </Row>
      })}
      {queueCosts[object.queueTier]!==undefined&&<Row name={tr(lang,'Upgrade queue','อัปเกรดคิว')}
        detail={queueCosts[object.queueTier].toLocaleString(lang)+' '+tr(lang,'coins','เหรียญ')+' · '+tr(lang,'Level ','ระดับ ')+queueLevels[object.queueTier]}>
        <CoinAction lang={lang} text={tr(lang,'Upgrade','อัปเกรด')} price={queueCosts[object.queueTier]}
          disabled={game.level<queueLevels[object.queueTier]||game.coins<queueCosts[object.queueTier]}
          commit={()=>send({type:'upgradeQueue',machine:object.id})}/>
      </Row>}
    </>}
    {row.kind==='shelter' && <>
      <div className="section-caption"><h3>{tr(lang,'Animals','สัตว์ในคอก')}</h3><strong>{herd.length}/{shelterCapacity(object)}</strong></div>
      {herd.length>1&&<p className="empty sweep-hint">{tr(lang,'Swipe across Feed or Collect buttons.','ลากผ่านปุ่มให้อาหารหรือปุ่มเก็บ')}</p>}
      {readyAnimals.length>1 && <button className="wide" disabled={!collectableAnimals.length}
        onClick={()=>{for(const animal of collectableAnimals) if(!send({type:'collectAnimal',animal:animal.id})) break}}>
        {tr(lang,'Collect ready products','เก็บผลิตผลที่พร้อม')} · {collectableAnimals.length}/{readyAnimals.length}
      </button>}
      <section className="animal-actions">{herd.map((animal,index)=>{
        const species=animalIndex[animal.species]
        const ready=animal.ready!==undefined && animal.ready<=time
        const enough=free>=animalYield(animal)
        const hungry=animal.ready===undefined
        const feedCount=quantity(game,species.feed)
        const feed=label(lang,goodIndex[species.feed].name)+' · '+feedCount+'/1'
        const detail=<><Status tone={ready&&enough?'ready':hungry||ready?'warning':'active'}>
          {ready?(enough?tr(lang,'Ready to collect','พร้อมเก็บ'):tr(lang,'Storage full','โกดังเต็ม')):
            hungry?tr(lang,'Hungry','หิว'):tr(lang,'Producing','กำลังผลิต')}
        </Status>
          {ready?<span>{label(lang,goodIndex[species.product].name)+' ×'+animalYield(animal)}</span>:
            hungry?<span>{feed}</span>:<span>{duration(lang,animal.ready!-time)}</span>}
        </>
        const action=ready?'collectAnimal':'feed'
        return <Row key={animal.id} sprite={species.id+'-0'} name={label(lang,species.name)+' '+(index+1)} detail={detail}>
          <button data-animal={animal.id} data-action={action} disabled={ready?!enough:animal.ready!==undefined||!quantity(game,species.feed)}
            onClick={()=>send({type:action,animal:animal.id})}>{ready?tr(lang,'Collect','เก็บ'):tr(lang,'Feed','ให้อาหาร')}</button>
        </Row>
      })}</section>
      <h3>{tr(lang,'Add animals','ซื้อสัตว์เพิ่ม')}</h3>
      {animals.filter(animal=>animal.shelter===row.id).map(animal=><Row key={animal.id} name={label(lang,animal.name)} sprite={animal.id+'-0'}
        detail={<>{animal.cost.toLocaleString(lang)} {tr(lang,'coins','เหรียญ')} · {tr(lang,'Level ','ระดับ ')}{animal.level}
          {herd.length>=shelterCapacity(object)?<Status tone="warning">{tr(lang,'Pen full','คอกเต็ม')}</Status>:
            game.coins<animal.cost&&<Status tone="warning">{tr(lang,'Need more coins','เหรียญไม่พอ')}</Status>}</>}>
        <CoinAction lang={lang} text={tr(lang,'Buy','ซื้อ')} price={animal.cost}
          disabled={game.coins<animal.cost||herd.length>=shelterCapacity(object)||game.level<animal.level}
          commit={()=>send({type:'buyAnimal',species:animal.id,shelter:object.id})}/>
      </Row>)}
    </>}
    {row.kind==='orchard' && (()=>{
      const orchard=orchardIndex[row.id]
      const fruit=goodIndex[orchard.id]
      const ready=(object.ready??Infinity)<=time
      return <Row name={label(lang,fruit.name)+' ×2'} sprite={fruit.sprite} detail={ready?tr(lang,'Ripe','สุกแล้ว'):duration(lang,(object.ready??time)-time)}>
        <button disabled={!ready||free<2} onClick={()=>send({type:'collectFruit',object:object.id})}>{tr(lang,'Collect','เก็บ')}</button>
      </Row>
    })()}
    {row.kind==='pet_shelter' && <>
      <div className="section-caption"><h3>{tr(lang,'Your pets','สัตว์เลี้ยงของคุณ')}</h3><strong>{herd.length}/{shelterCapacity(object)}</strong></div>
      {herd.length===0&&<p className="empty">{tr(lang,'Choose a pet below to adopt.','เลือกสัตว์เลี้ยงด้านล่างเพื่อรับเลี้ยง')}</p>}
      <section className="animal-actions">{herd.map((animal,index)=>{
        const pet=petIndex[animal.species]
        const waiting=animal.petFed===undefined?0:animal.petFed+21600000-time
        const lastCare=Math.max(animal.petFed??-Infinity,animal.petPlayed??-Infinity)
        const playWait=(animal.petPlayed??-Infinity)+coast.tuning.petPlay-time
        const bond=(animal.bond??0)-(animal.giftBond??0)
        const gift=bond>=coast.tuning.petGiftStep
        return <Row key={animal.id} sprite={pet.id+'-0'} name={label(lang,pet.name)+' '+(index+1)}
          detail={<><Status tone={waiting>0?'active':'ready'}>{waiting>0?tr(lang,'Fed','ให้อาหารแล้ว'):tr(lang,'Ready to feed','พร้อมให้อาหาร')}</Status>
            <span>{waiting>0?duration(lang,waiting):label(lang,goodIndex[pet.food].name)+' · '+quantity(game,pet.food)+'/1 · +5 XP'}</span>
            {lastCare+coast.tuning.petRest>time&&<Status>{tr(lang,'Resting','กำลังพัก')}</Status>}
            <span>{tr(lang,'Affection ','ความผูกพัน ')}{bond}/{coast.tuning.petGiftStep}</span>
            {playWait>0&&<span>{tr(lang,'Play again in ','เล่นอีกครั้งใน ')}{duration(lang,playWait)}</span>}
          </>}>
          <div className="coast-actions">
          <button data-animal={animal.id} data-action="feedPet" disabled={waiting>0||!quantity(game,pet.food)} onClick={()=>send({type:'feedPet',animal:animal.id})}>{tr(lang,'Feed','ให้อาหาร')}</button>
          <button className="secondary" disabled={playWait>0} onClick={()=>send({type:'playPet',animal:animal.id})}>{tr(lang,'Play','เล่นด้วย')}</button>
          {gift&&<button onClick={()=>send({type:'claimPetGift',animal:animal.id})}>{tr(lang,'Claim pet gift','รับของขวัญจากสัตว์เลี้ยง')}</button>}
          </div>
        </Row>
      })}
      </section>
      <h3>{tr(lang,'Adopt a pet','รับสัตว์เลี้ยง')}</h3>
      {pets.map(pet=><Row key={pet.id} sprite={pet.id+'-0'} name={label(lang,pet.name)} detail={pet.cost+' '+tr(lang,'coins','เหรียญ')+' · '+tr(lang,'Level ','ระดับ ')+pet.level}>
        <CoinAction lang={lang} text={tr(lang,'Adopt','รับเลี้ยง')} price={pet.cost}
          disabled={pet.level>game.level||game.coins<pet.cost||herd.length>=shelterCapacity(object)}
          commit={()=>send({type:'buyPet',species:pet.id,shelter:object.id})}/>
      </Row>)}
    </>}
    {row.kind==='house' && <p className="empty">{tr(lang,'Your home in Farm Village.','บ้านของคุณในหมู่บ้านฟาร์ม')}</p>}
    <button className="secondary wide" onClick={move}>{tr(lang,'Move this object','ย้ายสิ่งนี้')}</button>
  </>
}
