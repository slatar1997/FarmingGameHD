import { BuildingUpgrade } from './BuildingUpgrade'
import { sharedLevel, shopCapacity, speedDuration, stage } from '../game/core/upgrades'
import { useState } from 'react'
import { baitIndex, coast, goodIndex, type CoastFacility } from '../data/catalogue'
import { type Action } from '../game/core/actions'
import { catchesFor, listingPrice, shipmentLoaded, shipmentReward } from '../game/core/coast'
import { capacity, clock, freeFor, quantity, stockUsed, type Game } from '../game/core/state'
import { publicAsset } from '../publicAsset'
import { PanelTabs, Row, Status } from './GameUI'
import { CoinAction, Trade } from './Trade'
import { duration, label, tr, type Locale } from './labels'

type Props={game:Game;lang:Locale;now:number;send:(action:Action)=>boolean}
const slots=['fish','boat','shop'] as const
const image=(name:string)=>publicAsset('/assets/coast-'+name+'.png')
const coins=(lang:Locale,value:number)=>value.toLocaleString(lang)+' '+tr(lang,'coins','เหรียญ')

export function CoastPanel({game,lang,now,send,tab,setTab}:Props & {tab:CoastFacility;setTab:(tab:CoastFacility)=>void}) {
  const fishing=game.coast?.fishing, boat=game.coast?.boat, shop=game.coast?.shop
  const active=tab==='fish'?fishing:tab==='boat'?boat:shop
  const facility=coast.facilities[tab]
  const time=clock(game,now)
  return <div className="coast-content" data-upgrade-stage={stage(sharedLevel(game,tab))}>
    <PanelTabs label={tr(lang,'Coastal activities','กิจกรรมริมฝั่ง')} items={slots.map(id=>[id,label(lang,coast.facilities[id].name)])}
      active={tab} choose={id=>setTab(id as CoastFacility)}/>
    {active&&<BuildingUpgrade game={game} lang={lang} send={send} target={tab} name={label(lang,facility.name)} sprite={tab==='fish'?'coast-cove':tab==='boat'?'coast-boat':'coast-stall'}/>}
    {tab==='boat'&&<CoastScene boat={boat&&(boat.shipment?'berthed':'sailing')}/>}
    {tab==='fish'&&!active&&<CoastScene/>}
    {!active?<Row name={label(lang,facility.name)} sprite={tab==='shop'?'coast-stall':tab==='boat'?'coast-boat':'coast-cove'}
      detail={tr(lang,'Level ','ระดับ ')+facility.level+' · '+coins(lang,facility.cost)}>
      <CoinAction lang={lang} text={tr(lang,'Unlock','ปลดล็อก')} price={facility.cost}
        disabled={game.level<facility.level||game.coins<facility.cost} commit={()=>send({type:'unlockCoast',facility:tab})}/>
    </Row>:tab==='fish'?<Fishing game={game} lang={lang} now={time} send={send}/>:
      tab==='boat'?<Boat game={game} lang={lang} now={time} send={send}/>:<RoadsideShop game={game} lang={lang} now={time} send={send}/>}
  </div>
}

function CoastScene({boat,casting}:{boat?:'berthed'|'sailing';casting?:boolean}) {
  return <div className="coast-scene" aria-hidden="true">
    <img src={image('cove')} className="coast-water" draggable={false} alt=""/>
    {casting&&<span className="coast-float"/>}
    {boat&&<img key={boat} src={image('boat')} className="coast-boat" data-phase={boat} draggable={false} alt=""/>}
  </div>
}

function Fishing({game,lang,now,send}:Props) {
  const fishing=game.coast!.fishing!
  const [selected,setSelected]=useState('crumb_bait')
  const bait=baitIndex[selected]
  const ready=fishing.catch!==undefined&&fishing.catch.ready<=now
  const full=stockUsed(game)>=capacity(game)
  const waiting=fishing.cooldown>now
  const hasCatch=catchesFor(game.level,fishing.rod,selected).length>0
  const upgrade=coast.rods[fishing.rod+1]
  const caught=ready&&fishing.catch?goodIndex[fishing.catch.fish]:undefined
  return <>
    <CoastScene casting={!!fishing.catch}/>
    <Row name={caught?label(lang,caught.name):tr(lang,'Cast from the jetty','ตกปลาจากสะพานไม้')} sprite={caught?.sprite??bait.id}
      detail={<><Status tone={ready&&!full?'ready':'active'}>{fishing.catch?
        ready?(full?tr(lang,'Warehouse full','โกดังเต็ม'):tr(lang,'Fish on the line','ปลาติดเบ็ดแล้ว')):
          tr(lang,'Bite in ','ปลาจะกินเบ็ดใน ')+duration(lang,fishing.catch.ready-now):
        waiting?tr(lang,'Cast again in ','ตกปลาอีกครั้งใน ')+duration(lang,fishing.cooldown-now):
        !hasCatch?tr(lang,'Upgrade the rod for this bait','อัปเกรดคันเบ็ดเพื่อใช้เหยื่อนี้'):
        label(lang,bait.name)+' · '+quantity(game,bait.id)+' '+tr(lang,'in stock','ในโกดัง')+
          ' · '+duration(lang,speedDuration(bait.seconds*1000,sharedLevel(game,'fish')))}
      </Status></>}>
      {fishing.catch?<button disabled={!ready||full} onClick={()=>send({type:'landFish'})}>{tr(lang,'Reel in','เย่อปลา')}</button>:
        <button disabled={waiting||!hasCatch||!quantity(game,bait.id)} onClick={()=>send({type:'castLine',bait:bait.id})}>{tr(lang,'Cast line','เหวี่ยงเบ็ด')}</button>}
    </Row>
    <Row name={label(lang,coast.rods[fishing.rod].name)} detail={upgrade?
      label(lang,upgrade.name)+' · '+tr(lang,'Level ','ระดับ ')+upgrade.level+' · '+coins(lang,upgrade.cost):undefined}>
      {upgrade&&<CoinAction lang={lang} text={tr(lang,'Upgrade rod','อัปเกรดคันเบ็ด')} price={upgrade.cost}
        disabled={game.level<upgrade.level||game.coins<upgrade.cost} commit={()=>send({type:'upgradeRod'})}/>}
    </Row>
    <h3>{tr(lang,'Bait','เหยื่อตกปลา')}</h3>
    <PanelTabs label={tr(lang,'Selected bait','เหยื่อที่เลือก')} items={coast.bait.map(row=>[row.id,label(lang,row.name)])} active={selected} choose={setSelected}/>
    <Row name={label(lang,bait.name)} sprite={bait.id} detail={coins(lang,bait.cost)+' · '+tr(lang,'Level ','ระดับ ')+bait.level}>
      <Trade lang={lang} name={label(lang,bait.name)} buy price={bait.cost} max={game.level<bait.level?0:
        Math.min(capacity(game)-stockUsed(game),Math.floor(game.coins/bait.cost))}
        commit={count=>send({type:'buyBait',bait:bait.id,count})}/>
    </Row>
    <details className="coast-details"><summary>{tr(lang,'Fish in this cove','ปลาในอ่าวนี้')} · {coast.fish.length}</summary>
      {coast.fish.map(fish=><Row key={fish.id} name={label(lang,fish.name)} sprite={fish.id}
        detail={coins(lang,fish.price)+' · '+label(lang,coast.rods[fish.rod].name)+' · '+label(lang,baitIndex[fish.bait].name)+' · '+tr(lang,'Level ','ระดับ ')+fish.level}/>)}
    </details>
  </>
}

function Boat({game,lang,now,send}:Props) {
  const boat=game.coast!.boat!
  const shipment=boat.shipment
  const reward=boat.receipt&&shipmentReward(boat.receipt,boat.receiptUpgrade)
  const blocked=!!(boat.receipt||boat.returns)
  const ready=shipment&&shipmentLoaded(shipment)
  const next=shipment?(ready?tr(lang,'Ready to sail','พร้อมออกเรือ'):tr(lang,'Departs in ','เรือออกใน ')+duration(lang,shipment.departs-now)):
    tr(lang,'Next boat in ','เรือลำถัดไปใน ')+duration(lang,boat.arrives-now)
  return <>
    {reward&&<Row sprite="coast-boat" name={tr(lang,'Shipment delivered','ส่งสินค้าถึงแล้ว')} detail={'+'+coins(lang,reward.coins)+' · +'+reward.xp+' XP'}>
      <button onClick={()=>send({type:'claimShipment'})}>{tr(lang,'Claim shipment','รับรางวัลเรือ')}</button>
    </Row>}
    {boat.returns&&<Row name={tr(lang,'Cargo left at the dock','สินค้าที่ฝากไว้บนท่า')} detail={Object.entries(boat.returns).map(([id,n])=>label(lang,goodIndex[id].name)+' ×'+n).join(' · ')}>
      <button disabled={stockUsed(game)>=capacity(game)} onClick={()=>send({type:'unloadBoat'})}>{tr(lang,'Return to warehouse','คืนเข้าโกดัง')}</button>
    </Row>}
    <Row name={next} sprite="coast-boat" detail={shipment?
      coins(lang,shipmentReward(shipment.lines,shipment.upgrade).coins)+' · '+shipmentReward(shipment.lines,shipment.upgrade).xp+' XP':undefined}>
      {shipment&&<button disabled={!ready||blocked} onClick={()=>send({type:'sendBoat'})}>{tr(lang,'Send boat','ส่งเรือ')}</button>}
    </Row>
    {shipment&&Object.entries(shipment.lines).map(([id,count])=>{
      const loaded=shipment.cargo[id]??0
      const available=quantity(game,id)
      const load=Math.min(count-loaded,available)
      const good=goodIndex[id]
      return <Row key={id} name={label(lang,good.name)} sprite={good.sprite}
        detail={loaded+'/'+count+' '+tr(lang,'loaded','ขึ้นเรือแล้ว')+' · '+available+' '+tr(lang,'in warehouse','ในโกดัง')}>
        <div className="coast-actions">
          {load>1&&<button className="secondary" disabled={blocked} aria-label={tr(lang,'Load one ','ขนขึ้นเรือหนึ่งชิ้น ')+label(lang,good.name)}
            onClick={()=>send({type:'loadBoat',item:id,count:1})}>+1</button>}
          <button className="secondary" disabled={!load||blocked} aria-label={tr(lang,'Load ','ขนขึ้นเรือ ')+label(lang,good.name)}
            onClick={()=>send({type:'loadBoat',item:id,count:load})}>{tr(lang,'Load','ขนขึ้นเรือ')} {load||''}</button>
        </div>
      </Row>
    })}
  </>
}

function RoadsideShop({game,lang,now,send}:Props) {
  const shop=game.coast!.shop!
  const [item,setItem]=useState('')
  const [requested,setRequested]=useState(1)
  const [ask,setAsk]=useState<number>()
  const stock=Object.keys(game.stock).filter(id=>!baitIndex[id]&&goodIndex[id].level<=game.level)
  const chosen=stock.includes(item)?item:stock[0]
  const bounds=chosen?listingPrice(chosen):undefined
  const limit=chosen?Math.min(quantity(game,chosen),coast.tuning.listingLimit):0
  const count=Math.min(limit,requested)
  const price=bounds?Math.min(bounds.max,Math.max(bounds.min,ask??bounds.min)):0
  return <>
    <Row name={tr(lang,'Roadside shop','ร้านริมทาง')} sprite="coast-stall"
      detail={shop.length+'/'+shopCapacity(game)+' '+tr(lang,'listings','รายการขาย')}/>
    {bounds&&shop.length<shopCapacity(game)&&<form className="stall-form" onSubmit={event=>{
      event.preventDefault()
      if(send({type:'listGoods',item:chosen,count,price})){setRequested(1);setAsk(undefined)}
    }}>
      <label>{tr(lang,'Item to list','สินค้าที่จะลงขาย')}<select value={chosen} onChange={event=>{setItem(event.target.value);setAsk(undefined);setRequested(1)}}>
        {stock.map(id=><option key={id} value={id}>{label(lang,goodIndex[id].name)} · {quantity(game,id)}</option>)}
      </select></label>
      <div className="stall-pricing">
        <label>{tr(lang,'Quantity','จำนวน')}<input type="number" min={1} max={limit} inputMode="numeric" value={count}
          onChange={event=>setRequested(Math.max(1,Math.trunc(event.currentTarget.valueAsNumber)||1))}/></label>
        <label>{tr(lang,'Coins per item','เหรียญต่อชิ้น')}<input type="number" min={bounds.min} max={bounds.max}
          inputMode="numeric" value={ask??bounds.min} onChange={event=>setAsk(Math.trunc(event.currentTarget.valueAsNumber)||undefined)}/></label>
      </div>
      <p>{tr(lang,'Allowed price ','ช่วงราคา ')}{bounds.min}–{bounds.max} · {tr(lang,'Total ','รวม ')}{coins(lang,count*price)}</p>
      <button disabled={!count||price!==(ask??bounds.min)}>{tr(lang,'List goods','ลงขาย')}</button>
    </form>}
    {!chosen&&!shop.length&&<p className="empty">{tr(lang,'Gather goods to make your first listing.','เก็บสินค้ามาลงขายรายการแรก')}</p>}
    {shop.map(row=><Row key={row.id} name={label(lang,goodIndex[row.item].name)} sprite={goodIndex[row.item].sprite}
      detail={<><span>{row.remaining} {tr(lang,'listed','วางขาย')} · {row.sold} {tr(lang,'sold','ขายแล้ว')} · {coins(lang,row.price)} / {tr(lang,'item','ชิ้น')}</span>
        {row.remaining>0&&<span>{' · '}{tr(lang,'Next customer in ','ลูกค้าคนถัดไปใน ')}{duration(lang,row.nextSale-now)}</span>}
      </>}>
      <div className="coast-actions">
        {row.unclaimed>0&&<button onClick={()=>send({type:'claimListing',listing:row.id})}>
          {tr(lang,'Collect ','รับ ')}{coins(lang,row.unclaimed*row.price)}
        </button>}
        {row.remaining>0&&<button className="secondary" disabled={freeFor(game,row.item)<row.remaining}
          onClick={()=>send({type:'cancelListing',listing:row.id})}>{tr(lang,'Cancel listing','ยกเลิกการขาย')}</button>}
      </div>
    </Row>)}
  </>
}
