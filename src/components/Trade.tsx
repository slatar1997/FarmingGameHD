import { useEffect, useRef, useState } from 'react'
import { tr, type Locale } from './labels'

export function Trade({lang,name,price,max,buy,commit}:{lang:Locale;name:string;price:number;max:number;buy?:boolean;commit:(count:number)=>boolean}){
  const [requested,setRequested]=useState(1)
  const [editing,setEditing]=useState(false)
  const [review,setReview]=useState<number>()
  const details=useRef<HTMLDivElement>(null)
  useEffect(()=>{
    if(editing || review!==undefined) details.current?.scrollIntoView({block:'nearest'})
  },[editing,review])
  const count=Math.max(1,Math.min(requested,max))
  const total=count*price
  const change=(value:number)=>{setRequested(Math.max(1,Math.min(max,value)));setReview(undefined)}
  const verb=buy?tr(lang,'Buy','ซื้อ'):tr(lang,'Sell','ขาย')
  const coins=total.toLocaleString(lang)+' '+tr(lang,'coins','เหรียญ')
  return <div className="trade" data-expanded={editing || review!==undefined} ref={details}>
    <div className="trade-buttons">
      <button type="button" className="secondary" disabled={max<2 && !editing} aria-label={tr(lang,'Quantity for ','จำนวนของ ')+name}
        aria-expanded={editing} onClick={()=>{setEditing(!editing);change(1)}}>{count} ×</button>
      <button disabled={max<1} aria-label={review===count?tr(lang,'Confirm ','ยืนยัน ')+verb+' '+name:verb+' '+name}
        onClick={()=>{
          if(total>=100 && review!==count){setReview(count);return}
          if(commit(count)){setReview(undefined);setRequested(1);setEditing(false)}
        }}>{review===count?tr(lang,'Confirm','ยืนยัน'):verb} · {coins}</button>
    </div>
    {editing && <div className="quantity-stepper">
      <button type="button" className="secondary" disabled={count<=1} aria-label={tr(lang,'Decrease quantity','ลดจำนวน')} onClick={()=>change(count-1)}>−</button>
      <input type="number" inputMode="numeric" min={1} max={max} aria-label={tr(lang,'Quantity','จำนวน')} value={count}
        onChange={event=>change(Math.trunc(event.currentTarget.valueAsNumber)||1)}/>
      <button type="button" className="secondary" disabled={count>=max} aria-label={tr(lang,'Increase quantity','เพิ่มจำนวน')} onClick={()=>change(count+1)}>+</button>
      <button type="button" className="secondary" disabled={count>=max} onClick={()=>change(max)}>{tr(lang,'Max','สูงสุด')}</button>
    </div>}
    {review===count && <small className="trade-review">{verb} {count} × {name} · {coins}
      <button className="secondary" onClick={()=>setReview(undefined)}>{tr(lang,'Cancel','ยกเลิก')}</button></small>}
  </div>
}

export function CoinAction({lang,text,price,disabled,commit}:{
  lang:Locale;text:string;price:number;disabled:boolean;commit:()=>boolean
}){
  const [review,setReview]=useState(false)
  if(!review||disabled) return <button disabled={disabled} onClick={()=>{
    if(price>=100) setReview(true)
    else commit()
  }}>{text}</button>
  return <div className="coin-review">
    <span>{text} · {price.toLocaleString(lang)} {tr(lang,'coins','เหรียญ')}</span>
    <div className="actions">
      <button onClick={()=>{if(commit())setReview(false)}}>{tr(lang,'Confirm','ยืนยัน')}</button>
      <button className="secondary" onClick={()=>setReview(false)}>{tr(lang,'Cancel','ยกเลิก')}</button>
    </div>
  </div>
}
