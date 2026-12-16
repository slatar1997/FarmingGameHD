import { useEffect, useState } from 'react'
import { exportRecoveryArchive, findRecoveryCandidates, newSave, playInThisTab, recoverCandidate, replaceSave, useSaves, type RecoveryCandidate } from '../storage/saves'
import { dismissUpdateReceipt, useOffline } from '../storage/pwa'
import { parseSave } from '../storage/validate'
import { loadPreferences } from '../storage/preferences'
import { tr, type Locale } from './labels'

export function RecoveryChoices({lang}:{lang:Locale}){
  const [candidates,setCandidates]=useState<RecoveryCandidate[]>([])
  const [scanning,setScanning]=useState(true)
  const [failed,setFailed]=useState(false)
  const [choice,setChoice]=useState<RecoveryCandidate>()
  const busy=useSaves(state=>state.busy)
  const canManage=useSaves(state=>state.canManage)
  useEffect(()=>{
    let active=true
    void findRecoveryCandidates().then(found=>{if(active)setCandidates(found)},()=>{if(active)setFailed(true)})
      .finally(()=>{if(active)setScanning(false)})
    return ()=>{active=false}
  },[])
  if(scanning) return <p role="status">{tr(lang,'Checking saved farms…','กำลังตรวจสอบเซฟ…')}</p>
  return <div className="save-options" aria-label={tr(lang,'Saved farm copies','สำเนาฟาร์มที่บันทึกไว้')}>
    {failed&&<p role="alert">{tr(lang,'Could not read or restore this save.','อ่านหรือกู้คืนเซฟนี้ไม่ได้')}</p>}
    {!failed&&!candidates.length&&<p>{tr(lang,'No valid save was found in this browser.','ไม่พบเซฟที่ใช้ได้ในเบราว์เซอร์นี้')}</p>}
    {candidates.map(candidate=><article className="save-slot" key={candidate.key+candidate.part}>
      <div>
        <strong>{candidate.slot?.name??tr(lang,'Saved farm','ฟาร์มที่บันทึกไว้')}</strong>
        <span> · {tr(lang,'Level ','ระดับ ')}{candidate.level} · {candidate.coins.toLocaleString(lang)} {tr(lang,'coins','เหรียญ')}</span>
        <small>{new Date(candidate.savedAt).toLocaleString(lang)}</small>
        {candidate.key.startsWith('farm-preserved:auto:')&&<small>{tr(lang,'Autosave backup','สำเนาบันทึกอัตโนมัติ')}</small>}
        {candidate.key.startsWith('farm-preserved:update:')&&<small>{tr(lang,'Pre-update backup','สำเนาก่อนอัปเดต')}</small>}
      </div>
      <button className="secondary" disabled={!canManage||busy} onClick={()=>setChoice(candidate)}>{tr(lang,'Choose save','เลือกเซฟ')}</button>
    </article>)}
    {choice&&<div role="group" aria-label={tr(lang,'Confirm recovery','ยืนยันการกู้คืน')}>
      <p>{tr(lang,'Open this copy? The current saved farm will be kept.','เปิดสำเนานี้หรือไม่ ระบบจะเก็บเซฟฟาร์มปัจจุบันไว้')}</p>
      <div className="actions">
        <button disabled={!canManage||busy} onClick={async()=>{
          const recovered=await recoverCandidate(choice)
          if(recovered) dismissUpdateReceipt()
          setFailed(!recovered)
          setChoice(undefined)
        }}>{tr(lang,'Recover Save','กู้คืนเซฟ')}</button>
        <button className="secondary" onClick={()=>setChoice(undefined)}>{tr(lang,'Cancel','ยกเลิก')}</button>
      </div>
    </div>}
  </div>
}

export function SaveRecovery(){
  const [lang]=useState(()=>loadPreferences().lang)
  const [creating,setCreating]=useState(false)
  const [message,setMessage]=useState('')
  const [file,setFile]=useState<File>()
  const {status,index,canManage,busy}=useSaves()
  const updateFailed=useOffline(state=>state.status==='failed')
  const fresh=!index?.slots.length
  async function open(operation:()=>Promise<boolean>){
    setMessage('')
    try {
      if(await operation()){dismissUpdateReceipt();return}
    } catch { /* Offer retry without changing the stored records. */ }
    setMessage(tr(lang,'Could not open this farm. Existing save data was kept.','เปิดฟาร์มไม่ได้ ข้อมูลเซฟเดิมยังอยู่'))
  }
  return <main className="game save-recovery">
    <section className="settings-group" aria-labelledby="save-recovery-title">
      <h1 id="save-recovery-title">{tr(lang,'Farm save recovery','กู้คืนเซฟฟาร์ม')}</h1>
      <p>{fresh?tr(lang,'Choose a saved copy, import a save, or start a new farm.','เลือกสำเนาที่บันทึกไว้ นำเข้าเซฟ หรือเริ่มฟาร์มใหม่'):
        tr(lang,'The active farm could not be verified. Choose a saved copy to continue.','ยืนยันฟาร์มที่เล่นอยู่ไม่ได้ เลือกสำเนาที่บันทึกไว้เพื่อเล่นต่อ')}</p>
      {updateFailed&&<p role="status">{tr(lang,'The update could not verify the original farm.','การอัปเดตยืนยันเซฟฟาร์มเดิมไม่ได้')}</p>}
      <RecoveryChoices lang={lang}/>
      {status==='read-only'&&<button onClick={()=>void playInThisTab()}>{tr(lang,'Play in this tab','เล่นในแท็บนี้')}</button>}
      <div className="actions">
        <button className="secondary" onClick={()=>location.reload()}>{tr(lang,'Retry loading','ลองโหลดอีกครั้ง')}</button>
        {!fresh&&<button className="secondary" onClick={()=>void exportRecoveryArchive()}>{tr(lang,'Export recovery data','ส่งออกข้อมูลกู้คืน')}</button>}
        <label className="file-button" data-disabled={!canManage||busy}>{tr(lang,'Import save','นำเข้าเซฟ')}
          <input type="file" accept=".json,application/json" disabled={!canManage||busy} onChange={event=>setFile(event.target.files?.[0])}/>
        </label>
        <button disabled={!canManage||busy} onClick={()=>setCreating(true)}>{tr(lang,'New Game','เกมใหม่')}</button>
      </div>
      {creating&&<div className="actions">
        <p>{tr(lang,'Create a separate Level 1 farm?','สร้างฟาร์มระดับ 1 แยกใหม่หรือไม่')}</p>
        <button disabled={busy} onClick={()=>void open(newSave)}>{tr(lang,'Create farm','สร้างฟาร์ม')}</button>
        <button className="secondary" onClick={()=>setCreating(false)}>{tr(lang,'Cancel','ยกเลิก')}</button>
      </div>}
      {file&&<div className="actions">
        <button disabled={busy} onClick={()=>void open(async()=>{
          const result=file.size<=3_000_000?parseSave(await file.text()):undefined
          return result&&'game' in result?replaceSave(result.game):false
        })}>{tr(lang,'Open imported farm','เปิดฟาร์มที่นำเข้า')}</button>
        <button className="secondary" onClick={()=>setFile(undefined)}>{tr(lang,'Cancel','ยกเลิก')}</button>
      </div>}
      {message&&<p role="alert">{message}</p>}
    </section>
  </main>
}
