import { useState } from 'react'
import type { Game } from '../game/core/state'
import type { Preferences } from '../storage/preferences'
import { applyUpdate, useOffline } from '../storage/pwa'
import { exportSave, replaceSave, useSaves } from '../storage/saves'
import { parseSave } from '../storage/validate'
import { tr } from './labels'

export function Settings({value,change}:{value:Preferences;change:(next:Preferences)=>void}){
  const {lang}=value
  const [pending,setPending]=useState<Game>()
  const [message,setMessage]=useState('')
  const saves=useSaves(state=>state.status)
  const offline=useOffline()
  return <div className="settings">
    <label>{tr(lang,'Language','ภาษา')}<select value={lang} onChange={event=>change({...value,lang:event.target.value==='th'?'th':'en'})}><option value="en">English</option><option value="th">ไทย</option></select></label>
    <label>{tr(lang,'Graphics quality','คุณภาพกราฟิก')}<select value={value.quality} onChange={event=>change({...value,quality:event.target.value as Preferences['quality']})}><option value="auto">{tr(lang,'Auto','อัตโนมัติ')}</option><option value="low">{tr(lang,'Low','ต่ำ')}</option><option value="high">{tr(lang,'High','สูง')}</option></select></label>
    <label>{tr(lang,'Mute game sounds','ปิดเสียงเกม')}<input type="checkbox" checked={value.muted} onChange={event=>change({...value,muted:event.target.checked})}/></label>
    <label>{tr(lang,'Sound volume','ระดับเสียง')}<input type="range" min="0" max="1" step=".05" value={value.volume} onChange={event=>change({...value,volume:Number(event.target.value)})}/></label>
    <label>{tr(lang,'Reduce motion','ลดการเคลื่อนไหว')}<input type="checkbox" checked={value.reduced} onChange={event=>change({...value,reduced:event.target.checked})}/></label>
    <button className="secondary" onClick={()=>change({...value,tutorialStep:0})}>{tr(lang,'Replay tutorial','เล่นบทสอนใหม่')}</button>
    <p className="offline-status" data-ready={offline.ready}>{offline.ready?tr(lang,'Ready to play offline','พร้อมเล่นออฟไลน์'):offline.error?tr(lang,'Offline cache unavailable','แคชออฟไลน์ใช้ไม่ได้'):tr(lang,'Preparing offline play…','กำลังเตรียมโหมดออฟไลน์…')}</p>
    {offline.update && <button onClick={async()=>{if(!await applyUpdate()) setMessage(tr(lang,'Save failed. Update postponed.','บันทึกไม่สำเร็จ จึงเลื่อนการอัปเดต'))}}>{tr(lang,'Save and update','บันทึกและอัปเดต')}</button>}
    <div className="actions">
      <button onClick={()=>exportSave(saves==='corrupt')}>{saves==='corrupt'?tr(lang,'Export recovery data','ส่งออกข้อมูลกู้คืน'):tr(lang,'Export save','ส่งออกเซฟ')}</button>
      <label className="file-button">{tr(lang,'Import save','นำเข้าเซฟ')}<input type="file" accept=".json,application/json" disabled={saves==='read-only'||saves==='corrupt'||saves==='loading'} onChange={async event=>{
        const file=event.target.files?.[0]
        event.target.value=''
        if(!file) return
        try{
          const result=file.size<=3_000_000?parseSave(await file.text()):{error:'invalid'}
          if('game' in result){
            setPending(result.game)
            setMessage('')
          }else{
            setPending(undefined)
            setMessage(result.error==='version'?tr(lang,'This save uses a different version.','เซฟนี้เป็นคนละรุ่น'):tr(lang,'Invalid save file.','ไฟล์เซฟไม่ถูกต้อง'))
          }
        }catch{setMessage(tr(lang,'Could not read the save file.','อ่านไฟล์เซฟไม่ได้'))}
      }}/></label>
    </div>
    {pending && <div className="import-confirm"><p>{tr(lang,'Replace this farm with the imported save?','แทนที่ฟาร์มนี้ด้วยเซฟที่นำเข้าหรือไม่')}</p><div className="actions">
      <button onClick={async()=>{const ok=await replaceSave(pending);setPending(undefined);setMessage(ok?tr(lang,'Save restored.','กู้คืนเซฟแล้ว'):tr(lang,'Save could not be replaced.','แทนที่เซฟไม่ได้'))}}>{tr(lang,'Replace farm','แทนที่ฟาร์ม')}</button>
      <button className="secondary" onClick={()=>setPending(undefined)}>{tr(lang,'Cancel','ยกเลิก')}</button>
    </div></div>}
    {message && <p role="status">{message}</p>}
  </div>
}
