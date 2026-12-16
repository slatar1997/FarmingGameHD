import { ClimateBadge } from './ClimateUI'
import type { ClimateEvent } from '../game/core/climate'
import { memo, useLayoutEffect, useRef } from 'react'
import { cropIndex, crops, goodIndex, maxLevel } from '../data/catalogue'
import { capacity, stockUsed, xpToNext, type Game } from '../game/core/state'
import { useFarm } from '../store/farm'
import { GameIcon, Meter, SpriteIcon } from './GameUI'
import { Icon } from './icons'
import { duration, label, tr, type Locale } from './labels'

export const FarmHud=memo(function FarmHud({lang,warehouse,market,settings,progression,switchLanguage,climate,weather}:{
  lang:Locale;warehouse:()=>void;market:()=>void;settings:()=>void;progression:()=>void;switchLanguage:()=>void;climate:ClimateEvent;weather:()=>void
}){
  const coins=useFarm(state=>state.game.coins)
  const level=useFarm(state=>state.game.level)
  const xp=useFarm(state=>state.game.xp)
  const used=useFarm(state=>stockUsed(state.game))
  const limit=useFarm(state=>capacity(state.game))
  const target=xpToNext(level)
  return <header className="map-hud">
    <div className="hud-resources">
      <button className="hud-chip level" data-flight-target="xp" onClick={progression}
        aria-label={tr(lang,'Player progression','ความก้าวหน้า')+' · '+tr(lang,'Level','ระดับ')+' '+level}>
        <span className="level-seal">{level}</span>
        <span className="level-meter"><small>{lang==='th'?'ระดับ':'Level'}</small>
          <Meter label={tr(lang,'Experience','ค่าประสบการณ์')} value={level===maxLevel?target:xp} max={target}/>
        </span>
      </button>
      <button className="hud-chip coin-chip" data-flight-target="coins" onClick={market} aria-label={tr(lang,'Market','ตลาด')}
        aria-description={coins.toLocaleString(lang)+' '+tr(lang,'coins','เหรียญ')}>
        <span className="coin-emblem"><GameIcon name="coin"/></span><span className="resource-copy">
          <strong>{coins.toLocaleString(lang)}</strong><small>{tr(lang,'Market','ตลาด')}</small>
        </span>
      </button>
      <button className="hud-chip storage-chip" data-flight-target="warehouse" aria-label={tr(lang,'Warehouse','โกดัง')}
        aria-description={`${used}/${limit} · ${limit-used} ${tr(lang,'free','ที่ว่าง')}`}
        data-full={used===limit} onClick={warehouse}>
        <SpriteIcon sprite="warehouse"/><span><strong>{used}/{limit}</strong>
          <Meter label={tr(lang,'Storage usage','พื้นที่โกดังที่ใช้')} value={used} max={limit}/>
        </span>
      </button>
    </div>
    <div className="hud-tools">
      <ClimateBadge event={climate} lang={lang} open={weather}/>
      <button className="hud-chip language" onClick={switchLanguage} aria-label={tr(lang,'Switch language','เปลี่ยนภาษา')}>{lang==='en'?'ไทย':'EN'}</button>
      <button className="hud-chip" aria-haspopup="dialog" onClick={settings} aria-label={tr(lang,'Settings','การตั้งค่า')}><Icon name="settings"/></button>
    </div>
  </header>
})

function SeedPicture({seed}:{seed:string}){
  return <span className="seed-bag-picture">
    <SpriteIcon sprite="sack" className="seed-sack"/>
    <SpriteIcon sprite={goodIndex[seed].sprite} className="seed-bag-crop"/>
  </span>
}

export const SeedBag=memo(function SeedBag({lang,seed,expanded,toggle}:{
  lang:Locale;seed:string;expanded:boolean;toggle:()=>void
}){
  const count=useFarm(state=>state.game.stock[seed]??0)
  const name=label(lang,cropIndex[seed].name)
  return <button className="seed-bag" data-plant-seed={count>0?seed:undefined} data-empty={count===0} aria-expanded={expanded}
    aria-controls={expanded?'seed-picker':undefined}
    aria-label={tr(lang,'Seeds for ','ถุงเมล็ด ')+name}
    aria-description={tr(lang,count+' available','มี '+count+' เมล็ด')+(count===0?' · '+tr(lang,'Out of this seed','เมล็ดชนิดนี้หมดแล้ว'):'')}
    onClick={toggle}>
    <SeedPicture seed={seed}/>
    <strong className="seed-bag-count">{count.toLocaleString(lang)}</strong>
  </button>
})

export const SeedTray=memo(function SeedTray({lang,seed,level,stock,choose}:{
  lang:Locale;seed?:string;level:number;stock:Game['stock'];choose:(id:string)=>void
}){
  const selectedButton=useRef<HTMLButtonElement>(null)
  useLayoutEffect(()=>{
    selectedButton.current?.scrollIntoView({block:'nearest',inline:'nearest'})
  },[seed])
  const selected=seed&&stock[seed]
  return <div id="seed-picker" className="seed-picker" role="group" aria-label={tr(lang,'Seeds','เมล็ดพันธุ์')}>
    <p className="seed-hint" role="status"><Icon name="plant"/><span>
      {seed&&!selected?tr(lang,'Out of this seed','เมล็ดชนิดนี้หมดแล้ว'):tr(lang,'Drag a seed bag to plant','ลากถุงเมล็ดไปปลูก')}
    </span></p>
    <div className="seed-list">
      {crops.filter(crop=>crop.level<=level).map(crop=>{
        const count=stock[crop.id]??0
        const time=duration(lang,crop.seconds*1000)
        return <button key={crop.id} ref={seed===crop.id?selectedButton:undefined} aria-label={label(lang,crop.name)}
          aria-description={tr(lang,count+' available','มี '+count+' เมล็ด')+' · '+time}
          aria-pressed={seed===crop.id} data-plant-seed={count>0?crop.id:undefined} disabled={count===0} onClick={()=>choose(crop.id)}>
          <SeedPicture seed={crop.id}/>
          <span className="seed-copy"><strong>{label(lang,crop.name)}</strong><small>{time}</small></span>
          <span className="seed-count">{count}</span>
        </button>
      })}
    </div>
  </div>
})
