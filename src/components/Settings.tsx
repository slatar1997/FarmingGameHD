import { useRef, useState } from 'react'
import { version } from '../../package.json'
import type { Game } from '../game/core/state'
import type { Preferences } from '../storage/preferences'
import { defaultUiSize, uiSizeOptions } from '../storage/uiSizing'
import { applyUpdate, useOffline } from '../storage/pwa'
import { exportSave, replaceSave, useSaves } from '../storage/saves'
import { parseSave } from '../storage/validate'
import { Status } from './GameUI'
import { Icon } from './icons'
import { label, tr } from './labels'

export function Settings({value,change}:{value:Preferences;change:(next:Preferences)=>void}){
  const {lang}=value
  const [pending,setPending]=useState<Game>()
  const [message,setMessage]=useState('')
  const [busy,setBusy]=useState(false)
  const [updating,setUpdating]=useState(false)
  const importRequest=useRef(0)
  const saveControls=useRef<HTMLElement>(null)
  const replacing=useRef(false)
  const saves=useSaves(state=>state.status)
  const offline=useOffline()
  const canImport=saves!=='read-only'&&saves!=='loading'&&!busy
  async function readSave(file:File){
    const request=++importRequest.current
    setPending(undefined)
    setMessage('')
    try{
      const result=file.size<=3_000_000?parseSave(await file.text()):{error:'invalid'}
      if(request!==importRequest.current) return
      if('game' in result) setPending(result.game)
      else setMessage(result.error==='version'?tr(lang,'This save uses a different version.','เซฟนี้เป็นคนละรุ่น'):tr(lang,'Invalid save file.','ไฟล์เซฟไม่ถูกต้อง'))
    }catch{
      if(request===importRequest.current) setMessage(tr(lang,'Could not read the save file.','อ่านไฟล์เซฟไม่ได้'))
    }
  }
  async function confirmImport(){
    if(!pending||!canImport||replacing.current) return
    replacing.current=true
    setBusy(true)
    try{
      const ok=await replaceSave(pending)
      setPending(undefined)
      setMessage(ok?tr(lang,'Save restored.','กู้คืนเซฟแล้ว'):tr(lang,'Save could not be replaced.','แทนที่เซฟไม่ได้'))
    }finally{
      replacing.current=false
      setBusy(false)
    }
  }
  return <div className="settings">
    <section className="settings-group ui-size">
      <div className="section-caption">
        <h3>{tr(lang,'UI Size','ขนาดหน้าจอเกม')}</h3>
        <button className="secondary" onClick={()=>change({...value,uiSize:defaultUiSize})}>
          {tr(lang,'Reset to Default','คืนค่าเริ่มต้น')}
        </button>
      </div>
      {uiSizeOptions.map(({id,min,max,name})=><label key={id}>
        <span>{label(lang,name)}</span>
        <input type="range" min={min} max={max} step={5} value={value.uiSize[id]}
          aria-label={label(lang,name)} aria-valuetext={value.uiSize[id]+'%'}
          onChange={event=>change({...value,uiSize:{...value.uiSize,[id]:event.target.valueAsNumber}})}/>
        <output aria-hidden="true">{value.uiSize[id]}%</output>
      </label>)}
    </section>
    <div className="settings-shortcuts">
      <Status tone={offline.ready?'ready':offline.error?'warning':'neutral'}>
        {offline.ready?tr(lang,'Ready to play offline','พร้อมเล่นออฟไลน์'):offline.error?tr(lang,'Offline cache unavailable','แคชออฟไลน์ใช้ไม่ได้'):tr(lang,'Preparing offline play…','กำลังเตรียมโหมดออฟไลน์…')}
      </Status>
      <button className="secondary" onClick={()=>{
        saveControls.current?.scrollIntoView({block:'start'})
        saveControls.current?.focus({preventScroll:true})
      }}><Icon name="inventory"/>{tr(lang,'Save & updates','เซฟและอัปเดต')}</button>
    </div>
    <section className="settings-group">
      <h3>{tr(lang,'Graphics & accessibility','กราฟิกและการเข้าถึง')}</h3>
      <label>{tr(lang,'Graphics quality','คุณภาพกราฟิก')}<select value={value.quality}
        onChange={event=>change({...value,quality:event.target.value as Preferences['quality']})}>
        <option value="auto">{tr(lang,'Auto','อัตโนมัติ')}</option>
        <option value="low">{tr(lang,'Low','ต่ำ')}</option>
        <option value="high">{tr(lang,'High','สูง')}</option>
      </select></label>
      <label>{tr(lang,'Reduce motion','ลดการเคลื่อนไหว')}<input type="checkbox" checked={value.reduced}
        onChange={event=>change({...value,reduced:event.target.checked})}/></label>
    </section>
    <section className="settings-group">
      <h3>{tr(lang,'Environment','สภาพแวดล้อม')}</h3>
      <label>{tr(lang,'Day and night','กลางวันและกลางคืน')}<input type="checkbox" checked={value.dayNight}
        onChange={event=>change({...value,dayNight:event.target.checked})}/></label>
      <label>{tr(lang,'Weather ambience','บรรยากาศฝน')}<input type="checkbox" checked={value.weather}
        onChange={event=>change({...value,weather:event.target.checked})}/></label>
    </section>
    <section className="settings-group">
      <h3>{tr(lang,'Audio','เสียง')}</h3>
      <label>{tr(lang,'Mute game sounds','ปิดเสียงเกม')}<input type="checkbox" checked={value.muted}
        onChange={event=>change({...value,muted:event.target.checked})}/></label>
      {([
        ['volume','Sound volume','ระดับเสียงทั้งหมด'],
        ['musicVolume','Music volume','ระดับเสียงดนตรี'],
        ['effectsVolume','Effects volume','ระดับเสียงเอฟเฟกต์'],
        ['ambienceVolume','Ambience volume','ระดับเสียงบรรยากาศ'],
      ] as const).map(([channel,en,th])=><label key={channel}>{tr(lang,en,th)}
        <input type="range" min="0" max="1" step=".05" value={value[channel]}
          aria-valuetext={Math.round(value[channel]*100)+'%'}
          onChange={event=>change({...value,[channel]:Number(event.target.value)})}/>
      </label>)}
    </section>
    <section className="settings-group">
      <h3>{tr(lang,'Game preferences','การตั้งค่าเกม')}</h3>
      <button className="secondary wide" onClick={()=>change({...value,tutorialStep:0})}>{tr(lang,'Replay tutorial','เล่นบทสอนใหม่')}</button>
    </section>
    <section className="settings-group" ref={saveControls} tabIndex={-1}
      aria-label={tr(lang,'Save management','จัดการเซฟ')}>
      <h3>{tr(lang,'Save management','จัดการเซฟ')}</h3>
      {saves==='backup'&&<p>{tr(lang,'Recovered the last good backup.','กู้คืนข้อมูลสำรองล่าสุดแล้ว')}</p>}
      <div className="actions">
        <button onClick={()=>exportSave(saves==='corrupt')}>{saves==='corrupt'?tr(lang,'Export recovery data','ส่งออกข้อมูลกู้คืน'):tr(lang,'Export save','ส่งออกเซฟ')}</button>
        <label className="file-button" data-disabled={!canImport}>{tr(lang,'Import save','นำเข้าเซฟ')}
          <input type="file" accept=".json,application/json" disabled={!canImport} onChange={event=>{
            const file=event.target.files?.[0]
            event.target.value=''
            if(file) void readSave(file)
          }}/>
        </label>
      </div>
      {pending&&<div className="import-confirm" role="group" aria-label={tr(lang,'Confirm import','ยืนยันการนำเข้า')}>
        <p><strong>{tr(lang,'Replace this farm with the imported save?','แทนที่ฟาร์มนี้ด้วยเซฟที่นำเข้าหรือไม่')}</strong></p>
        <p>{tr(lang,'Imported farm','ฟาร์มที่นำเข้า')} · {tr(lang,'Level ','ระดับ ')}{pending.level} · {pending.coins.toLocaleString(lang)} {tr(lang,'coins','เหรียญ')}</p>
        <div className="actions">
          <button disabled={!canImport} onClick={confirmImport}>{tr(lang,'Replace farm','แทนที่ฟาร์ม')}</button>
          <button className="secondary" disabled={busy} onClick={()=>setPending(undefined)}>{tr(lang,'Cancel','ยกเลิก')}</button>
        </div>
      </div>}
      {message&&<p className="settings-message" role="status">{message}</p>}
    </section>
    <section className="settings-group">
      <h3>{tr(lang,'Game information & updates','ข้อมูลเกมและการอัปเดต')}</h3>
      <p>Farm Village v{version}</p>
      {offline.update&&<button className="wide" disabled={updating||busy} onClick={async()=>{
        setUpdating(true)
        try{if(!await applyUpdate())setMessage(tr(lang,'Save failed. Update postponed.','บันทึกไม่สำเร็จ จึงเลื่อนการอัปเดต'))}
        finally{setUpdating(false)}
        saveControls.current?.scrollIntoView({block:'nearest'})
      }}>{updating?tr(lang,'Saving…','กำลังบันทึก…'):tr(lang,'Save and update','บันทึกและอัปเดต')}</button>}
    </section>
  </div>
}
