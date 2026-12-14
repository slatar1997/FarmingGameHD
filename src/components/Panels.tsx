import { useEffect, useRef, useState, type ReactNode } from 'react'
import assets from '../../public/assets/assets-manifest.json'
import { achievementIndex, achievements, animals, animalIndex, buildings, buildingIndex, crops, cropIndex, customerIndex, dailyIndex, goodIndex, goods, maxLevel, orchardIndex, petIndex, pets, recipes } from '../data/catalogue'
import { type Action } from '../game/core/actions'
import { adjacentZone } from '../game/core/grid'
import { canRecover } from '../game/core/management'
import { capacity, clock, expansionCosts, expansionLevels, hasStock, quantity, queueCosts, queueLevels, stockUsed, warehouseCosts, warehouseLevels, warehouseTiers, type FarmObject, type Game, type Mission } from '../game/core/state'
import { Icon } from './icons'
import { countdown, label, tr, type Locale } from './labels'

type Props = { game:Game; lang:Locale; now:number; send:(action:Action)=>boolean }
const spritePaths: Record<string,{path:string}> = assets
export function SpriteIcon({sprite}:{sprite:string}) {
  const file = spritePaths[sprite]
  return file ? <img className="item-sprite" src={file.path} alt="" draggable={false}/> : null
}
export function Sheet({title,close,children,lang}:{title:string;close:()=>void;children:ReactNode;lang:Locale}) {
  const closeButton = useRef<HTMLButtonElement>(null)
  useEffect(()=>{
    const before = document.activeElement
    closeButton.current?.focus({preventScroll:true})
    return ()=> { if(before instanceof HTMLElement && before.isConnected) before.focus({preventScroll:true}) }
  },[])
  return <section className="sheet" aria-label={title} onKeyDown={event=>{ if(event.key==='Escape') close() }}>
    <header className="sheet-header"><h2>{title}</h2><button ref={closeButton} className="icon-button" onClick={close} aria-label={tr(lang,'Close panel','ปิดแผง')}><Icon name="close"/></button></header>
    <div className="sheet-body">{children}</div>
  </section>
}
function Row({name,sprite,detail,children}:{name:string;sprite?:string;detail?:string;children?:ReactNode}) {
  return <article className="item-row">{sprite && <SpriteIcon sprite={sprite}/>}<div className="item-copy"><strong>{name}</strong>{detail && <small>{detail}</small>}</div>{children}</article>
}
export function Market({game,lang,send}:Props) {
  const coin=tr(lang,'coins','เหรียญ')
  return <>
    <h3>{tr(lang,'Seeds & supplies','เมล็ดและอาหารสัตว์')}</h3>
    {crops.map(crop=><Row key={crop.id} sprite={crop.id+'-2'} name={label(lang,crop.name)} detail={crop.level>game.level?tr(lang,'Level ','ระดับ ')+crop.level:crop.price*2+' '+coin}>
      <button disabled={crop.level>game.level || crop.price*2>game.coins || stockUsed(game)>=capacity(game)} onClick={()=>send({type:'buySeed',item:crop.id,count:1})}>{tr(lang,'Buy','ซื้อ')}</button>
    </Row>)}
    <Row sprite="sack" name={tr(lang,'Starter chicken feed','อาหารไก่สำรอง')} detail={'10 '+coin}>
      <button disabled={game.coins<10 || stockUsed(game)>=capacity(game)} onClick={()=>send({type:'buyFeed',count:1})}>{tr(lang,'Buy','ซื้อ')}</button>
    </Row>
    {canRecover(game) && <button onClick={()=>send({type:'recoverSeeds'})}>{tr(lang,'Recover starter seeds','รับเมล็ดกู้เกม')}</button>}
    <h3>{tr(lang,'Sell from storage','ขายของจากโกดัง')}</h3>
    <Inventory game={game} lang={lang} send={send} now={0} market/>
  </>
}
export function Inventory({game,lang,send,market=false}:Props & {market?:boolean}) {
  const stock=goods.filter(good=>quantity(game,good.id)>0)
  return <>
    {!market && <div className="capacity"><strong>{stockUsed(game)} / {capacity(game)}</strong><progress value={stockUsed(game)} max={capacity(game)}/></div>}
    {stock.length ? stock.map(good=><Row key={good.id} sprite={good.sprite} name={label(lang,good.name)}
      detail={quantity(game,good.id)+' × · '+good.price+' '+tr(lang,'coins each','เหรียญต่อชิ้น')}>
      <button onClick={()=>send({type:'sell',item:good.id,count:1})} aria-label={tr(lang,'Sell ','ขาย ')+label(lang,good.name)}>{tr(lang,'Sell 1','ขาย 1')}</button>
    </Row>) : <p className="empty">{tr(lang,'Your warehouse is empty.','โกดังยังว่างอยู่')}</p>}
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
export function Orders({game,lang,send,now}:Props) {
  return <div className="order-grid">{game.orders.map((slot,index)=>
    <article className="order-card" key={index}>
      <strong>{slot.order?.customer && customerIndex[slot.order.customer]
        ? label(lang,customerIndex[slot.order.customer].name)
        : tr(lang,'Order ','ออเดอร์ ')+(index+1)}</strong>
      {slot.order ? <>
        <ul>{Object.entries(slot.order.lines).map(([id,n])=><li key={id}>{label(lang,goodIndex[id].name)} <b>{quantity(game,id)}/{n}</b></li>)}</ul>
        <small>+{slot.order.coins} {tr(lang,'coins','เหรียญ')} · +{slot.order.xp} XP</small>
        <div className="actions"><button disabled={!hasStock(game,slot.order.lines)} onClick={()=>send({type:'order',slot:index})}>{tr(lang,'Deliver','ส่งของ')}</button>
          <button className="secondary" onClick={()=>send({type:'rejectOrder',slot:index})}>{tr(lang,'Skip','ข้าม')}</button></div>
      </> : <p>{tr(lang,'New delivery in ','ออเดอร์ใหม่ใน ')}{countdown(slot.refillAt-clock(game,now))}</p>}
    </article>
  )}</div>
}
const missionNames: Array<[Mission,string,string]> = [
  ['plant','Plant a seed','ปลูกเมล็ด'],['harvest','Harvest your first crop','เก็บพืชครั้งแรก'],['feed','Feed a chicken','ให้อาหารไก่'],
  ['egg','Collect an egg','เก็บไข่'],['sell','Sell something','ขายสินค้า'],['order','Make a delivery','ส่งออเดอร์'],
  ['bakery','Build a bakery','สร้างร้านขนมปัง'],['bread','Bake bread','อบขนมปัง'],['expand','Expand the farm','ขยายฟาร์ม'],
  ['warehouse','Upgrade the warehouse','อัปเกรดโกดัง'],
]
export function Missions({game,lang,send}:Props) {
  const [tab,setTab]=useState('missions')
  const daily=game.daily
  const tabs=[['missions','Farm','ฟาร์ม'],['daily','Daily','รายวัน'],['awards','Awards','รางวัล'],['stats','Stats','สถิติ']]
  return <>
    <nav className="panel-tabs" aria-label={tr(lang,'Mission categories','หมวดภารกิจ')}>
      {tabs.map(([id,en,th])=><button key={id} aria-pressed={tab===id} onClick={()=>setTab(id)}>{tr(lang,en,th)}</button>)}
    </nav>
    {tab==='missions' && <ol className="mission-list">{missionNames.map(([id,en,th])=>
      <li key={id} className={game.missions.includes(id)?'done':undefined}><Icon name="missions"/><span>{tr(lang,en,th)}</span>
        <small>{game.missions.includes(id)?tr(lang,'Complete','เสร็จแล้ว'):'20 '+tr(lang,'coins','เหรียญ')+' · 10 XP'}</small></li>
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
  if(row.kind==='warehouse') return <Inventory game={game} lang={lang} send={send} now={now}/>
  return <>
    {row.kind==='plot' && (object.plant ?
      <Row name={label(lang,cropIndex[object.plant.crop].name)} sprite={object.plant.crop+'-2'}
        detail={object.plant.ready<=time?tr(lang,'Ready to harvest','พร้อมเก็บเกี่ยว'):countdown(object.plant.ready-time)}>
        <button disabled={object.plant.ready>time} onClick={()=>send({type:'harvest',plot:object.id})}>{tr(lang,'Harvest','เก็บเกี่ยว')}</button>
      </Row> : crops.filter(crop=>crop.level<=game.level).map(crop=>
        <Row key={crop.id} name={label(lang,crop.name)} sprite={crop.id+'-2'} detail={quantity(game,crop.id)+' '+tr(lang,'available','ในโกดัง')+' · '+countdown(crop.seconds*1000)}>
          <button disabled={!quantity(game,crop.id)} onClick={()=>send({type:'plant',plot:object.id,crop:crop.id})} aria-label={tr(lang,'Plant ','ปลูก ')+label(lang,crop.name)}>{tr(lang,'Plant','ปลูก')}</button>
        </Row>))}
    {row.kind==='machine' && <>
      <h3>{tr(lang,'Production queue','คิวผลิต')} · {object.jobs.length}/{2+object.queueTier}</h3>
      {object.jobs.length===0 && <p className="empty">{tr(lang,'Choose a recipe below.','เลือกสูตรด้านล่าง')}</p>}
      {object.jobs.map((job,index)=><Row key={job.recipe+'-'+job.start} name={label(lang,goodIndex[job.recipe].name)} sprite={goodIndex[job.recipe].sprite}
        detail={job.end<=time?tr(lang,'Ready','พร้อมเก็บ'):job.start>time?tr(lang,'Queued','รอคิว'):countdown(job.end-time)}>
        <button disabled={index!==0 || job.end>time} onClick={()=>send({type:'collectJob',machine:object.id})}>{tr(lang,'Collect','เก็บ')}</button>
      </Row>)}
      <h3>{tr(lang,'Recipes','สูตรผลิต')}</h3>
      {recipes.filter(recipe=>recipe.building===row.id).map(recipe=><Row key={recipe.id} name={label(lang,goodIndex[recipe.id].name)+' ×'+recipe.amount}
        sprite={goodIndex[recipe.id].sprite} detail={Object.entries(recipe.inputs).map(([id,n])=>label(lang,goodIndex[id].name)+' ×'+n).join(' + ')+' · '+countdown(recipe.seconds*1000)+(recipe.level>game.level?' · '+tr(lang,'Level ','ระดับ ')+recipe.level:'')}>
        <button disabled={recipe.level>game.level || !hasStock(game,recipe.inputs) || object.jobs.length>=2+object.queueTier}
          aria-label={tr(lang,'Make ','ผลิต ')+label(lang,goodIndex[recipe.id].name)} onClick={()=>send({type:'enqueue',machine:object.id,recipe:recipe.id})}>{tr(lang,'Make','ผลิต')}</button>
      </Row>)}
      {queueCosts[object.queueTier]!==undefined && <button className="secondary wide" disabled={game.level<queueLevels[object.queueTier] || game.coins<queueCosts[object.queueTier]}
        onClick={()=>send({type:'upgradeQueue',machine:object.id})}>{tr(lang,'Upgrade queue','อัปเกรดคิว')} · {queueCosts[object.queueTier]} · Lv {queueLevels[object.queueTier]}</button>}
    </>}
    {row.kind==='shelter' && <>
      {game.herd.filter(animal=>animal.shelter===object.id).map((animal,index)=>{
        const species=animalIndex[animal.species]
        const ready=animal.ready!==undefined && animal.ready<=time
        return <Row key={animal.id} sprite={species.id+'-0'} name={label(lang,species.name)+' '+(index+1)}
          detail={ready?tr(lang,'Ready to collect','พร้อมเก็บ'):animal.ready===undefined?tr(lang,'Hungry','หิว'):countdown(animal.ready-time)}>
          <button disabled={animal.ready!==undefined?!ready:!quantity(game,species.feed)} onClick={()=>send({type:ready?'collectAnimal':'feed',animal:animal.id})}>
            {ready?tr(lang,'Collect','เก็บ'):tr(lang,'Feed','ให้อาหาร')}
          </button>
        </Row>
      })}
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
      {game.herd.filter(animal=>animal.shelter===object.id).map((animal,index)=>{
        const pet=petIndex[animal.species]
        const waiting=animal.petFed===undefined?0:animal.petFed+21600000-time
        return <Row key={animal.id} sprite={pet.id+'-0'} name={label(lang,pet.name)+' '+(index+1)}
          detail={waiting>0?countdown(waiting):label(lang,goodIndex[pet.food].name)+' · +5 XP'}>
          <button disabled={waiting>0||!quantity(game,pet.food)} onClick={()=>send({type:'feedPet',animal:animal.id})}>{tr(lang,'Feed','ให้อาหาร')}</button>
        </Row>
      })}
      {pets.map(pet=><Row key={pet.id} sprite={pet.id+'-0'} name={label(lang,pet.name)} detail={pet.cost+' '+tr(lang,'coins','เหรียญ')+' · '+tr(lang,'Level ','ระดับ ')+pet.level}>
        <button disabled={pet.level>game.level||game.coins<pet.cost||game.herd.filter(animal=>animal.shelter===object.id).length>=4} onClick={()=>send({type:'buyPet',species:pet.id,shelter:object.id})}>{tr(lang,'Adopt','รับเลี้ยง')}</button>
      </Row>)}
    </>}
    {row.kind==='house' && <p className="empty">{tr(lang,'Your home in Farm Village.','บ้านของคุณในหมู่บ้านฟาร์ม')}</p>}
    <button className="secondary wide" onClick={move}>{tr(lang,'Move this object','ย้ายสิ่งนี้')}</button>
  </>
}
