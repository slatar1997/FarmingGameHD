import { quantity, type Game } from '../game/core/state'
import { machineQueueCapacity, stage, upgradeQuote } from '../game/core/upgrades'
import type { Action } from '../game/core/actions'
import { GameIcon, SpriteIcon, Status } from './GameUI'
import { CoinAction } from './Trade'
import { tr, type Locale } from './labels'

export function BuildingUpgrade({game,lang,send,target,sprite,name}:{
  game:Game;lang:Locale;send:(action:Action)=>boolean;target:string;sprite:string;name:string
}){
  const quote=upgradeQuote(game,target)
  if(!quote) return null
  const benefit=(level:number)=>{
    const increase=level-1
    switch(quote.category){
      case 'shelter': return (level+3)+' '+tr(lang,'animal spaces','ที่สำหรับสัตว์')
      case 'shop': return (level+3)+' '+tr(lang,'listing slots','ช่องขาย')
      case 'house': return '+'+increase*2.5+'% '+tr(lang,'farm XP','XP ฟาร์ม')
      case 'boat': return '+'+increase*5+'% '+tr(lang,'delivery rewards','รางวัลส่งสินค้า')
      default: return '−'+increase*5+'% '+(quote.category==='fish'?tr(lang,'fishing time','เวลาตกปลา'):
        quote.category==='machine'?tr(lang,'production time','เวลาผลิต'):tr(lang,'growing time','เวลาเติบโต'))
    }
  }
  const reason=game.level<quote.required?tr(lang,'Player level required','ระดับผู้เล่นยังไม่ถึง'):
    game.coins<quote.coins?tr(lang,'Need more coins','เหรียญไม่พอ'):
    quantity(game,'wood')<quote.wood?tr(lang,'Need more wood','ไม้ไม่พอ'):undefined
  const appearance=(level:number)=><div className="upgrade-stage" data-stage={stage(level)}>
    <span className="upgrade-illustration"><SpriteIcon sprite={sprite}/>
      {stage(level)>0&&<GameIcon name={stage(level)===2?'missions':'build'}/>}</span>
    <strong>{tr(lang,'Lv. ','ระดับ ')}{level}</strong>
    <small>{benefit(level)}</small>
    {quote.category==='machine'&&<small>{machineQueueCapacity(level,quote.queueTier)} {tr(lang,'queue slots','ช่องคิวผลิต')}</small>}
  </div>
  return <details className="building-upgrade">
    <summary><GameIcon name="build"/><span>{tr(lang,'Upgrade','อัปเกรด')} · {name}</span>
      <Status>{tr(lang,'Lv. ','ระดับ ')}{quote.level}</Status></summary>
    <div className="upgrade-stages">{appearance(quote.level)}{!quote.max&&appearance(quote.target)}</div>
    {quote.max?<Status tone="ready">{tr(lang,'Maximum level','ระดับสูงสุด')}</Status>:<>
      <p className="upgrade-cost"><GameIcon name="coin"/>{quote.coins.toLocaleString(lang)}
        <SpriteIcon sprite="wood"/>{quote.wood}
        <span>{tr(lang,'Player level ','ระดับผู้เล่น ')}{quote.required}</span></p>
      {reason&&<Status tone="warning">{reason}</Status>}
      <div className="building-upgrade-action"><CoinAction key={quote.target} lang={lang}
        text={tr(lang,'Upgrade to Lv. ','อัปเกรดเป็นระดับ ')+quote.target} price={quote.coins} disabled={!!reason}
        commit={()=>send({type:'upgradeBuilding',target,level:quote.target})}/></div>
    </>}
  </details>
}
