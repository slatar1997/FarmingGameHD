import { memo, useId, useLayoutEffect, useRef, type ReactNode } from 'react'
import assets from '../../public/assets/assets-manifest.json'
import { publicAsset } from '../publicAsset'
import { Icon } from './icons'
import { tr, type Locale } from './labels'

const spritePaths: Record<string,{path:string}> = assets

export const SpriteIcon=memo(function SpriteIcon({sprite,className=''}:{sprite:string;className?:string}){
  const file=spritePaths[sprite]
  return file?<img className={`item-sprite ${className}`.trim()} src={publicAsset(file.path)} alt="" draggable={false} loading="lazy" decoding="async"/>:null
})

export function Sheet({title,close,children,lang,compact=false,icon,sprite,fallbackFocus}:{
  title:string;close:()=>void;children:ReactNode;lang:Locale;compact?:boolean;icon?:string;sprite?:string;fallbackFocus?:()=>HTMLElement|null
}){
  const titleId=useId()
  const closeButton=useRef<HTMLButtonElement>(null)
  const fallback=useRef(fallbackFocus)
  fallback.current=fallbackFocus
  useLayoutEffect(()=>{
    const before=document.activeElement
    closeButton.current?.focus({preventScroll:true})
    return ()=>{
      // A navigation item from the flyout is removed as the sheet opens.
      if(before instanceof HTMLElement && before!==document.body && before.getClientRects().length) before.focus({preventScroll:true})
      else fallback.current?.()?.focus({preventScroll:true})
    }
  },[])
  return <section className={compact?'sheet sheet-compact':'sheet'} aria-labelledby={titleId} onKeyDown={event=>{
    if(event.key==='Escape'&&!event.defaultPrevented){event.stopPropagation();close()}
  }}>
    <header className="sheet-header">
      {(sprite||icon)&&<span className="sheet-emblem">{sprite?<SpriteIcon sprite={sprite}/>:<Icon name={icon!}/>}</span>}
      <h2 id={titleId}>{title}</h2>
      <button ref={closeButton} className="icon-button" onClick={close} aria-label={tr(lang,'Close panel','ปิดแผง')}><Icon name="close"/></button>
    </header>
    <div className="sheet-body">{children}</div>
  </section>
}

export function Row({name,sprite,detail,children,className=''}:{
  name:string;sprite?:string;detail?:ReactNode;children?:ReactNode;className?:string
}){
  return <article className={`item-row ${className}`.trim()}>
    {sprite&&<SpriteIcon sprite={sprite}/>}
    <div className="item-copy"><strong>{name}</strong>{detail&&<div className="item-detail">{detail}</div>}</div>
    {children}
  </article>
}

export type Tone='neutral'|'ready'|'active'|'warning'
export function Status({tone='neutral',children}:{tone?:Tone;children:ReactNode}){
  return <span className="state-tag" data-tone={tone}>{children}</span>
}

export function PanelTabs({label,items,active,choose}:{
  label:string;items:ReadonlyArray<readonly [string,string]>;active:string;choose:(id:string)=>void
}){
  return <div className="panel-tabs" role="group" aria-label={label}>
    {items.map(([id,text])=><button key={id} type="button" aria-pressed={id===active} onClick={()=>choose(id)}>{text}</button>)}
  </div>
}

export function Meter({label,value,max}:{label:string;value:number;max:number}){
  return <progress aria-label={label} value={Math.max(0,Math.min(value,max))} max={max}/>
}
