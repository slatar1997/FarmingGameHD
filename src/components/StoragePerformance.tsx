import { exportSave, useSaves } from '../storage/saves'
import { refreshStorageInfo, requestProtection, runStorageMaintenance, useStorageCare } from '../storage/maintenance'
import { useOffline } from '../storage/pwa'
import { renderQuality, useGraphicsStatus } from '../game/renderer/quality'
import type { Preferences } from '../storage/preferences'
import { tr } from './labels'

export function StoragePerformance({value,change}:{value:Preferences;change:(next:Preferences)=>void}){
  const {lang}=value
  const care=useStorageCare()
  const graphics=useGraphicsStatus()
  const canClean=useSaves(state=>state.canManage&&!state.busy&&state.status==='ready')
  const update=useOffline(state=>state.status)
  const unavailable=tr(lang,'Unavailable','ไม่มีข้อมูล')
  const format=(bytes?:number)=>bytes===undefined?unavailable:new Intl.NumberFormat(lang,{maximumFractionDigits:2,style:'unit',
    unit:bytes>=1048576?'megabyte':'kilobyte'}).format(bytes/(bytes>=1048576?1048576:1024))
  const title=tr(lang,'Storage & performance','พื้นที่จัดเก็บและประสิทธิภาพ')
  const status=care.protection==='protected'?tr(lang,'Protected','ได้รับการปกป้อง'):
    care.protection==='denied'?tr(lang,'Not Granted','ยังไม่ได้รับอนุญาต'):care.protection==='unsupported'?
      tr(lang,'Unsupported','ไม่รองรับ'):unavailable
  const target=Math.min(graphics.renderer==='canvas2d'?30:60,renderQuality[graphics.tier].fps)
  return <details className="settings-group storage-performance" onToggle={event=>{
    if(event.currentTarget.open&&!care.info) void refreshStorageInfo()
  }}>
    <summary>{title}</summary>
    <dl>
      <dt>{tr(lang,'Persistent storage','พื้นที่จัดเก็บถาวร')}</dt><dd role="status">{status}</dd>
      <dt>{tr(lang,'Estimated total usage','พื้นที่ที่ใช้โดยประมาณ')}</dt><dd>{format(care.info?.usage)}</dd>
      <dt>{tr(lang,'Estimated origin quota','โควตาที่เบราว์เซอร์จัดให้โดยประมาณ')}</dt><dd>{format(care.info?.quota)}</dd>
      {care.info?.quota!==undefined&&care.info?.usage!==undefined&&<>
        <dt>{tr(lang,'Estimated quota remaining','โควตาคงเหลือโดยประมาณ')}</dt>
        <dd>{format(Math.max(0,care.info.quota-care.info.usage))}</dd>
      </>}
      <dt>{tr(lang,'Game cache (estimated)','แคชเกมโดยประมาณ')}</dt><dd>{format(care.info?.cache)}</dd>
      <dt>{tr(lang,'Save and backups (estimated)','เซฟและข้อมูลสำรองโดยประมาณ')}</dt><dd>{format(care.info?.saves)}</dd>
      <dt>{tr(lang,'Staged and temporary data (estimated)','ข้อมูลเตรียมอัปเดตและชั่วคราวโดยประมาณ')}</dt><dd>{format(care.info?.temporary)}</dd>
      <dt>{tr(lang,'Last maintenance','บำรุงรักษาล่าสุด')}</dt><dd>{care.last?new Date(care.last).toLocaleString(lang):unavailable}</dd>
      <dt>{tr(lang,'Rendering quality','คุณภาพการเรนเดอร์')}</dt>
      <dd>{graphics.tier==='low'?tr(lang,'Low','ต่ำ'):graphics.tier==='medium'?tr(lang,'Medium','กลาง'):tr(lang,'High','สูง')}
        {' · '}{graphics.fps===undefined?tr(lang,'FPS not sampled','ยังไม่ได้วัด FPS'):graphics.fps+' FPS'}
        {' · '}{target} {tr(lang,'FPS target','FPS เป้าหมาย')}</dd>
    </dl>
    <p>{tr(lang,'Protection reduces automatic removal by the browser. Clearing site data by hand or with a cleaner can still erase saves.',
      'การปกป้องช่วยลดการลบอัตโนมัติของเบราว์เซอร์ การลบข้อมูลเว็บไซต์เองหรือใช้แอปล้างข้อมูลยังลบเซฟได้')}</p>
    <label>{tr(lang,'Automatic maintenance','บำรุงรักษาอัตโนมัติ')}
      <input type="checkbox" checked={value.automaticMaintenance} onChange={event=>{
        const enabled=event.currentTarget.checked
        change({...value,automaticMaintenance:enabled})
        if(enabled) void runStorageMaintenance(true)
      }}/></label>
    <div className="actions">
      <button disabled={!canClean||care.cleaning||['saving','applying','downloading','restoring','checking'].includes(update)}
        onClick={()=>void runStorageMaintenance(true)}>{tr(lang,'Safe Cleanup','ล้างข้อมูลอย่างปลอดภัย')}</button>
      <button className="secondary" disabled={care.requesting||care.protection==='protected'||care.protection==='unsupported'}
        onClick={()=>void requestProtection()}>{tr(lang,'Request Storage Protection','ขอปกป้องพื้นที่จัดเก็บ')}</button>
      <button className="secondary" disabled={care.measuring}
        onClick={()=>void refreshStorageInfo()}>{tr(lang,'Refresh Storage Information','รีเฟรชข้อมูลพื้นที่จัดเก็บ')}</button>
      <button className="secondary" onClick={()=>exportSave()}>{tr(lang,'Export farm copy','ส่งออกสำเนาฟาร์ม')}</button>
    </div>
    {care.error&&<p role="status">{tr(lang,'Cleanup is unavailable while the farm or game is updating.','ยังล้างข้อมูลไม่ได้ขณะเซฟหรือเกมกำลังอัปเดต')}</p>}
    {care.result&&<p role="status">{tr(lang,'Estimated save space reclaimed','พื้นที่เซฟที่คืนได้โดยประมาณ')}{' '}{format(care.result.bytes)}
      {' · '}{tr(lang,'Game caches removed','ลบแคชเกม')}{' '}{care.result.caches}</p>}
  </details>
}
