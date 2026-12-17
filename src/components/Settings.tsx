import { StoragePerformance } from './StoragePerformance'
import { useEffect, useRef, useState } from 'react'
import type { Game } from '../game/core/state'
import type { Preferences } from '../storage/preferences'
import { defaultUiSize, uiSizeOptions } from '../storage/uiSizing'
import { applyUpdate, checkForUpdates, runningBuild, useOffline } from '../storage/pwa'
import { exportSave, flushSave, loadSave, newSave, playInThisTab, replaceSave, restoreBackup, useSaves, type SaveInfo } from '../storage/saves'
import { parseSave } from '../storage/validate'
import { RecoveryChoices } from './SaveRecovery'
import { Sheet, Status } from './GameUI'
import { label, tr, type Locale } from './labels'

export function Settings({value,change,close,enterGame}:{value:Preferences;change:(next:Preferences)=>void;close:()=>void;enterGame:()=>void}){
  const {lang}=value
  const [pending,setPending]=useState<Game>()
  const [message,setMessage]=useState('')
  const [busy,setBusy]=useState(false)
  const [view,setView]=useState<'load'|'new'|'backup'|'recovery'>()
  const importRequest=useRef(0)
  const prompt=useRef<HTMLDivElement>(null)
  useEffect(()=>{
    if(view||pending) prompt.current?.scrollIntoView({block:'nearest'})
  },[view,pending])
  const replacing=useRef(false)
  const {status:saves,index,busy:saving,canManage,hasBackup}=useSaves()
  const offline=useOffline()
  const active=index?.slots.find(slot=>slot.id===index.active)
  const canImport=canManage&&!busy&&!saving&&!updateBusy(offline.status)
  function showSaves(next:typeof view){
    ++importRequest.current
    setPending(undefined)
    setView(next)
  }
  async function manage(operation:()=>Promise<boolean>,success:string){
    if(!canImport) return
    if(operation!==restoreBackup) enterGame()
    setBusy(true)
    try{
      const ok=await operation()
      setMessage(ok?success:tr(lang,'Could not open this save. Your farm data was kept.','เปิดเซฟนี้ไม่ได้ ข้อมูลฟาร์มยังอยู่'))
      if(ok) setView(undefined)
    }finally{setBusy(false)}
  }
  async function readSave(file:File){
    const request=++importRequest.current
    setPending(undefined)
    setView(undefined)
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
    <GameUpdate lang={lang} disabled={busy||saving}/>
    <section className="settings-group farm-saves" aria-label={tr(lang,'Save management','จัดการเซฟ')}>
      <h3>{tr(lang,'Save management','จัดการเซฟ')}</h3>
      {saves==='backup'&&<p>{tr(lang,'Recovered the last good backup.','กู้คืนข้อมูลสำรองล่าสุดแล้ว')}</p>}
      {active&&saves!=='corrupt'&&<FarmDetails info={active} lang={lang}/>}
      <div className="actions">
        <button disabled={!active||saves==='corrupt'||saving} onClick={()=>{enterGame();close()}}>{tr(lang,'Continue Game','เล่นต่อ')}</button>
        <button className="secondary" aria-expanded={view==='load'} onClick={()=>showSaves(view==='load'?undefined:'load')}>{tr(lang,'Load Game','โหลดเกม')}</button>
        <button className="secondary" disabled={!canImport} onClick={()=>showSaves('new')}>{tr(lang,'New Game','เกมใหม่')}</button>
      </div>
      <button className="secondary" aria-expanded={view==='recovery'} onClick={()=>showSaves(view==='recovery'?undefined:'recovery')}>{tr(lang,'Find saved farms','ค้นหาเซฟฟาร์ม')}</button>
      {view==='recovery'&&<div ref={prompt}><RecoveryChoices lang={lang}/></div>}
      {view==='load'&&<div className="save-options" ref={prompt} role="group" aria-label={tr(lang,'Choose a farm','เลือกฟาร์ม')}>
        <div className="save-options-header">
          <h3>{tr(lang,'Choose a farm','เลือกฟาร์ม')}</h3>
          <button className="secondary" onClick={()=>showSaves(undefined)}>{tr(lang,'Back','กลับ')}</button>
        </div>
        {index?.slots.map(slot=><article key={slot.id} className="save-slot">
          <FarmDetails info={slot} lang={lang}/>
          {slot.id===index.active?<small>{tr(lang,'Active slot','ช่องเซฟปัจจุบัน')}</small>:
            <button disabled={!canImport} onClick={()=>void manage(()=>loadSave(slot.id),'')}>{tr(lang,'Load ','โหลด ')}{slot.name}</button>}
        </article>)}
      </div>}
      {view==='new'&&<div className="import-confirm" ref={prompt} role="group" aria-label={tr(lang,'Confirm new game','ยืนยันเกมใหม่')}>
        <p>{tr(lang,'Create a separate farm? Your other farms will stay in Load Game.','สร้างฟาร์มแยกหรือไม่ เซฟฟาร์มเดิมยังอยู่ในเมนูโหลดเกม')}</p>
        <div className="actions">
          <button disabled={!canImport} onClick={()=>void manage(newSave,'')}>{tr(lang,'Create farm','สร้างฟาร์ม')}</button>
          <button className="secondary" onClick={()=>setView(undefined)}>{tr(lang,'Cancel','ยกเลิก')}</button>
        </div>
      </div>}
      {hasBackup&&view!=='backup'&&<button className="secondary" disabled={!canImport} onClick={()=>showSaves('backup')}>
        {tr(lang,'Recover backup','กู้คืนข้อมูลสำรอง')}
      </button>}
      {view==='backup'&&<div className="import-confirm" ref={prompt} role="group" aria-label={tr(lang,'Confirm backup recovery','ยืนยันการกู้คืนข้อมูลสำรอง')}>
        <p>{tr(lang,'Restore the previous snapshot of this farm?','กลับไปใช้ข้อมูลสำรองก่อนหน้าของฟาร์มนี้หรือไม่')}</p>
        <div className="actions">
          <button disabled={!canImport} onClick={()=>void manage(restoreBackup,tr(lang,'Backup restored.','กู้คืนข้อมูลสำรองแล้ว'))}>{tr(lang,'Restore backup','กู้คืนข้อมูลสำรอง')}</button>
          <button className="secondary" onClick={()=>setView(undefined)}>{tr(lang,'Cancel','ยกเลิก')}</button>
        </div>
      </div>}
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
      {pending&&<div className="import-confirm" ref={prompt} role="group" aria-label={tr(lang,'Confirm import','ยืนยันการนำเข้า')}>
        <p><strong>{tr(lang,'Replace this farm with the imported save?','แทนที่ฟาร์มนี้ด้วยเซฟที่นำเข้าหรือไม่')}</strong></p>
        <p>{tr(lang,'Imported farm','ฟาร์มที่นำเข้า')} · {tr(lang,'Level ','ระดับ ')}{pending.level} · {pending.coins.toLocaleString(lang)} {tr(lang,'coins','เหรียญ')}</p>
        <div className="actions">
          <button disabled={!canImport} onClick={confirmImport}>{tr(lang,'Replace farm','แทนที่ฟาร์ม')}</button>
          <button className="secondary" disabled={busy} onClick={()=>setPending(undefined)}>{tr(lang,'Cancel','ยกเลิก')}</button>
        </div>
      </div>}
      {message&&<p className="settings-message" role="status">{message}</p>}
    </section>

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
    <StoragePerformance value={value} change={change}/>
    <section className="settings-group">
      <h3>{tr(lang,'Graphics & accessibility','กราฟิกและการเข้าถึง')}</h3>
      <label>{tr(lang,'Graphics quality','คุณภาพกราฟิก')}<select value={value.quality}
        onChange={event=>change({...value,quality:event.target.value as Preferences['quality']})}>
        <option value="auto">{tr(lang,'Auto','อัตโนมัติ')}</option>
        <option value="low">{tr(lang,'Low','ต่ำ')}</option>
        <option value="medium">{tr(lang,'Medium','กลาง')}</option>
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
      <label>{tr(lang,'Auto Fullscreen','เต็มจออัตโนมัติ')}<input type="checkbox" checked={value.autoFullscreen}
        onChange={event=>change({...value,autoFullscreen:event.target.checked})}/></label>
      <label>{tr(lang,'Auto Landscape','แนวนอนอัตโนมัติ')}<input type="checkbox" checked={value.autoLandscape}
        onChange={event=>change({...value,autoLandscape:event.target.checked})}/></label>
      <h3>{tr(lang,'Objective notifications','การแจ้งเตือนภารกิจ')}</h3>
      {([
        ['missionNotices','Mission Completion Notifications','แจ้งเตือนเมื่อทำภารกิจเสร็จ'],
        ['questNotices','Quest Ready Popups','หน้าต่างแจ้งเตือนเควสต์พร้อมส่ง'],
        ['achievementNotices','Achievement Notifications','แจ้งเตือนความสำเร็จ'],
        ['notificationSounds','Notification Sounds','เสียงแจ้งเตือน'],
      ] as const).map(([key,en,th])=><label key={key}>{tr(lang,en,th)}
        <input type="checkbox" checked={value[key]} onChange={event=>change({...value,[key]:event.target.checked})}/>
      </label>)}
      <h3>{tr(lang,'Game preferences','การตั้งค่าเกม')}</h3>
      <button className="secondary wide" onClick={()=>change({...value,tutorialStep:0})}>{tr(lang,'Replay tutorial','เล่นบทสอนใหม่')}</button>
    </section>
  </div>
}

function FarmDetails({info,lang}:{info:SaveInfo;lang:Locale}){
  const locale=lang==='th'?'th-TH':'en'
  const date=new Intl.DateTimeFormat(locale,{dateStyle:'short',timeStyle:'short'})
  const savedTime=new Intl.DateTimeFormat(locale,{dateStyle:'short',timeStyle:'medium'})
  return <div className="farm-details" data-save-id={info.id}>
    <strong>{info.name}</strong> · {tr(lang,'Level ','ระดับ ')}{info.level}
    <small>{tr(lang,'Last successful save ','บันทึกสำเร็จล่าสุด ')}<time dateTime={new Date(info.savedAt).toISOString()}>{savedTime.format(info.savedAt)}</time></small>
    <small>{tr(lang,'Created ','สร้าง ')}{date.format(info.createdAt)} · {tr(lang,'Schema ','รูปแบบเซฟ ')}{info.schemaVersion}</small>
    <small title={info.id}>ID {info.id}</small>
  </div>
}

type UpdateState=ReturnType<typeof useOffline.getState>
const updateNames:Record<UpdateState['status'],readonly [string,string]>={
  idle:['Check the published game build.','ตรวจสอบบิลด์เกมที่เผยแพร่แล้ว'],
  checking:['Checking for updates…','กำลังตรวจสอบอัปเดต…'],
  latest:['Latest published version installed.','ติดตั้งเวอร์ชันล่าสุดที่เผยแพร่แล้ว'],
  available:['New version available.','มีเวอร์ชันใหม่'],
  saving:['Saving progress…','กำลังบันทึกความคืบหน้า…'],
  downloading:['Downloading update…','กำลังดาวน์โหลดอัปเดต…'],
  applying:['Applying update…','กำลังติดตั้งอัปเดต…'],
  restoring:['Restoring game session…','กำลังกู้คืนฟาร์ม…'],
  complete:['Update completed.','อัปเดตสำเร็จ'],
  failed:['Update failed.','อัปเดตไม่สำเร็จ'],
  offline:['No internet connection. Try again when online.','ไม่มีอินเทอร์เน็ต ลองใหม่เมื่อเชื่อมต่อแล้ว'],
  unpublished:['No newer published build could be verified.','ยังตรวจสอบบิลด์ใหม่ที่เผยแพร่ไม่ได้'],
}
const errors:Record<NonNullable<UpdateState['issue']>,readonly [string,string]>={
  metadata:['Published version information could not be read.','อ่านข้อมูลเวอร์ชันที่เผยแพร่ไม่ได้'],
  activation:['The browser could not activate the update. Your save backup was kept.','เบราว์เซอร์เปิดใช้ตัวอัปเดตไม่ได้ เก็บสำเนาเซฟไว้แล้ว'],
  worker:['The download or cache setup did not finish.','ดาวน์โหลดหรือตั้งค่าแคชไม่เสร็จ'],
  save:['Your farm could not be verified on disk.','ยืนยันเซฟที่บันทึกลงอุปกรณ์ไม่ได้'],
  reload:['The expected build did not start.','บิลด์ที่ต้องการยังไม่เริ่มทำงาน'],
  session:['The active farm could not be confirmed.','ยืนยันฟาร์มที่เล่นอยู่ไม่ได้'],
  unsupported:['Offline updates are unavailable in this tab.','แท็บนี้ใช้อัปเดตแบบออฟไลน์ไม่ได้'],
}
const updateBusy=(status:UpdateState['status'])=>['checking','saving','downloading','applying','restoring'].includes(status)
function updateMessage(state:UpdateState,lang:Locale){
  const message=label(lang,updateNames[state.status==='idle'&&state.available?'available':state.status])
  if(state.status!=='failed'||!state.issue) return message
  const detail=state.downloadFailure
  const status=detail?.status??state.httpStatus
  const diagnostic=status?'HTTP '+status:detail?tr(lang,'Network or integrity error','เครือข่ายขัดข้องหรือไฟล์ไม่ตรงกับบิลด์'):''
  return [message,label(lang,errors[state.issue]),diagnostic,detail?.path].filter(Boolean).join(' ')
}

function GameUpdate({lang,disabled}:{lang:Locale;disabled:boolean}){
  const state=useOffline()
  const result=useRef<HTMLDivElement>(null)
  const canManage=useSaves(save=>save.canManage&&save.status!=='corrupt')
  const readOnly=useSaves(save=>save.status==='read-only')
  useEffect(()=>{
    if(state.status!=='idle') result.current?.scrollIntoView({block:'nearest'})
  },[state.status])
  return <section className="settings-group game-update" aria-label={tr(lang,'Game update','อัปเดตเกม')}>
    <p className="build-line"><strong>Farm Village v{runningBuild.version}</strong> <code data-build-id={runningBuild.id}>{runningBuild.id}</code></p>
    <div className="actions">
      <button className="secondary" disabled={disabled||updateBusy(state.status)} onClick={()=>void checkForUpdates()}>
        {state.status==='failed'||state.status==='offline'?tr(lang,'Retry update check','ตรวจสอบอีกครั้ง'):tr(lang,'Check for Updates','ตรวจสอบอัปเดต')}
      </button>
      {state.available&&readOnly&&<button onClick={()=>void playInThisTab()}>{tr(lang,'Play in this tab','เล่นในแท็บนี้')}</button>}
      {state.available&&<button disabled={disabled||!canManage||updateBusy(state.status)} onClick={()=>void applyUpdate()}>
        {tr(lang,'Update Game','อัปเดตเกม')}
      </button>}
    </div>
    <div className="update-status" ref={result} role="status" aria-live="polite">
      {updateMessage(state,lang)}
      {state.installed&&state.installed.id!==runningBuild.id&&<small>{tr(lang,'Installed worker ','ตัวติดตั้ง ')}{state.installed.id}</small>}
      {state.available&&<small>{tr(lang,'Published ','เผยแพร่แล้ว ')}{state.available.version} · {state.available.id}</small>}
      {state.waiting&&<small>{tr(lang,'Ready to install ','พร้อมติดตั้ง ')}{state.waiting.id}</small>}
    </div>
    <Status tone={state.ready?'ready':state.error?'warning':'neutral'}>
      {state.ready?tr(lang,'Ready to play offline','พร้อมเล่นออฟไลน์'):state.error?tr(lang,'Offline cache unavailable','แคชออฟไลน์ใช้ไม่ได้'):tr(lang,'Preparing offline play…','กำลังเตรียมโหมดออฟไลน์…')}
    </Status>
  </section>
}

const dismissedUpdatesKey='farm-village/later-builds'
const dismissedUpdates=new Set<string>()
try{
  const values:unknown=JSON.parse(sessionStorage.getItem(dismissedUpdatesKey)??'[]')
  if(Array.isArray(values)) for(const id of values) if(typeof id==='string') dismissedUpdates.add(id)
}catch{ /* The in-memory list still covers the current game session. */ }

export function useUpdateOffer(eligible:boolean){
  const available=useOffline(state=>state.available)
  const [offer,setOffer]=useState<typeof available>()
  useEffect(()=>{
    if(!available){setOffer(undefined);return}
    if(offer&&offer.id!==available.id){setOffer(available);return}
    if(offer||!eligible||dismissedUpdates.has(available.id)) return
    // Let the pointer-up and its associated click complete before opening the panel.
    const timer=window.setTimeout(()=>setOffer(available),100)
    return ()=>window.clearTimeout(timer)
  },[eligible,available,offer])
  function later(){
    if(!offer) return
    dismissedUpdates.add(offer.id)
    try{sessionStorage.setItem(dismissedUpdatesKey,JSON.stringify([...dismissedUpdates]))}catch{ /* Keep the in-memory list. */ }
    useOffline.setState(state=>['failed','offline'].includes(state.status)?{status:'idle',issue:undefined}:{})
    setOffer(undefined)
  }
  return {offer,later}
}

export function UpdatePopup({lang,offer,later,fallbackFocus}:{
  lang:Locale;offer:NonNullable<UpdateState['available']>;later:()=>void;fallbackFocus:()=>HTMLElement|null
}){
  const state=useOffline()
  const saves=useSaves()
  const busy=updateBusy(state.status)
  const failed=state.status==='failed'||state.status==='offline'
  const canUpdate=saves.hydrated&&saves.canManage&&!saves.busy
  return <div className="update-overlay">
    <Sheet lang={lang} title={tr(lang,'Update Available','มีอัปเดตใหม่')} modal locked={busy} icon="settings"
      close={later} fallbackFocus={fallbackFocus}
      footer={<div className="actions">
        <button className="secondary" disabled={busy} onClick={later}>
          {failed?tr(lang,'Cancel','ยกเลิก'):tr(lang,'Later','ไว้ทีหลัง')}
        </button>
        {saves.status==='read-only'&&<button onClick={()=>void playInThisTab()}>{tr(lang,'Play in this tab','เล่นในแท็บนี้')}</button>}
        <button disabled={busy||!canUpdate} onClick={()=>void applyUpdate()}>
          {failed?tr(lang,'Retry','ลองอีกครั้ง'):tr(lang,'Update Now','อัปเดตตอนนี้')}
        </button>
      </div>}>
      <dl className="update-versions">
        <div><dt>{tr(lang,'Current version','เวอร์ชันปัจจุบัน')}</dt><dd>v{runningBuild.version} <small>{runningBuild.id}</small></dd></div>
        <div><dt>{tr(lang,'Available version','เวอร์ชันใหม่')}</dt><dd>v{offer.version} <small>{offer.id}</small></dd></div>
      </dl>
      <p>{tr(lang,'Your farm will be saved and backed up before the update.','เกมจะบันทึกและสำรองฟาร์มก่อนอัปเดต')}</p>
      <p role="status" aria-live="polite">{(busy||failed)&&updateMessage(state,lang)}</p>
    </Sheet>
  </div>
}

export function UpdateNotice({lang}:{lang:Locale}){
  const state=useOffline()
  if(!['saving','downloading','applying','complete','failed','offline'].includes(state.status)) return null
  return <aside className="update-notice" role="status">
    {updateMessage(state,lang)}
    {!updateBusy(state.status)&&<button className="secondary" onClick={()=>useOffline.setState({status:'idle'})}>{tr(lang,'Dismiss','ปิด')}</button>}
  </aside>
}

export function AutosaveNotice({lang}:{lang:Locale}){
  const result=useSaves(state=>state.autosave)
  useEffect(()=>{
    if(!result?.ok) return
    const timer=window.setTimeout(()=>{
      if(useSaves.getState().autosave===result) useSaves.setState({autosave:undefined})
    },Math.max(0,3500-(Date.now()-result.at)))
    return ()=>window.clearTimeout(timer)
  },[result])
  if(!result) return null
  return <aside className="autosave-notice" data-failed={!result.ok} role="status">
    {result.ok?tr(lang,'Farm autosaved.','บันทึกฟาร์มอัตโนมัติแล้ว'):
      tr(lang,'Autosave failed. Your previous save was kept.','บันทึกอัตโนมัติไม่สำเร็จ เซฟก่อนหน้ายังอยู่')}
  </aside>
}

export function SaveFooter({lang}:{lang:Locale}){
  const [message,setMessage]=useState('')
  const busy=useSaves(state=>state.busy)
  const saves=useSaves(state=>state.status)
  const canManage=useSaves(state=>state.canManage)
  const status=useOffline(state=>state.status)
  const autoFailed=useSaves(state=>state.autosave?.ok===false)
  const [saving,setSaving]=useState(false)
  return <>
    <p role="status">{message||(autoFailed?tr(lang,'Autosave failed. Your previous save was kept.','บันทึกอัตโนมัติไม่สำเร็จ เซฟก่อนหน้ายังอยู่'):
      tr(lang,'Progress autosaves every five minutes.','เกมบันทึกความคืบหน้าอัตโนมัติทุก 5 นาที'))}</p>
    <button disabled={!canManage||saves==='corrupt'||busy||saving||updateBusy(status)} onClick={async()=>{
      setSaving(true)
      setMessage(tr(lang,'Saving progress…','กำลังบันทึกความคืบหน้า…'))
      const ok=await flushSave()
      setMessage(ok?tr(lang,'Game saved.','บันทึกเกมแล้ว'):tr(lang,'Could not save. Try again.','บันทึกไม่ได้ โปรดลองอีกครั้ง'))
      setSaving(false)
    }}>{tr(lang,'Save Game','บันทึกเกม')}</button>
  </>
}
