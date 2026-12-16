import { memo, useId, useLayoutEffect, useRef, type ReactNode } from 'react'
import { spritePath } from '../data/spritePaths'
import { publicAsset } from '../publicAsset'
import { Icon } from './icons'
import { tr, type Locale } from './labels'

export const SpriteIcon=memo(function SpriteIcon({sprite,className=''}:{sprite:string;className?:string}){
  const file=spritePath(sprite)
  return file?<img className={`item-sprite ${className}`.trim()} src={publicAsset(file)} alt="" draggable={false} loading="lazy" decoding="async"/>:null
})

const gameIconPaths={orders:'ui-orders',menu:'ui-menu',build:'ui-build',missions:'ui-missions',coin:'ui-coin',
  coast:'coast-boat',shop:'coast-stall',inventory:'warehouse',plant:'wheat-2',tree:'ui-axe'}
export function GameIcon({name}:{name:keyof typeof gameIconPaths}){
  return <img className="game-icon" src={publicAsset('/assets/'+gameIconPaths[name]+'.png')} alt="" draggable={false}/>
}

export function Sheet({title,close,children,lang,compact=false,side,settings=false,icon,sprite,fallbackFocus,footer,modal=false,locked=false}:{
  modal?:boolean;locked?:boolean;footer?:ReactNode;title:string;close:()=>void;children:ReactNode;lang:Locale;compact?:boolean;side?:'left'|'right';settings?:boolean;icon?:string;sprite?:string;fallbackFocus?:()=>HTMLElement|null
}){
  const titleId=useId()
  const closeButton=useRef<HTMLButtonElement>(null)
  const sheet=useRef<HTMLElement>(null)
  const fallback=useRef(fallbackFocus)
  fallback.current=fallbackFocus
  useLayoutEffect(()=>{
    sheet.current?.parentElement?.querySelector('.sheet-exit')?.remove()
    const before=document.activeElement
    closeButton.current?.focus({preventScroll:true})
    return ()=>{
      // A navigation item from the flyout is removed as the sheet opens.
      if(before instanceof HTMLElement && before!==document.body && before.getClientRects().length){
        before.focus({preventScroll:true})
        if(document.activeElement===before) return
      }
      fallback.current?.()?.focus({preventScroll:true})
    }
  },[])
  function dismiss(){
    if(locked) return
    const panel=sheet.current
    if(!modal&&panel?.parentElement && panel.closest('.game')?.getAttribute('data-reduced')!=='true' &&
      !matchMedia('(prefers-reduced-motion: reduce)').matches && typeof panel.animate==='function'){
      const ghost=panel.cloneNode(true) as HTMLElement
      ghost.classList.add('sheet-exit')
      ghost.inert=true
      ghost.setAttribute('aria-hidden','true')
      ghost.removeAttribute('aria-labelledby')
      ghost.querySelectorAll('[id]').forEach(node=>node.removeAttribute('id'))
      panel.parentElement.append(ghost)
      const original=panel.querySelector('.sheet-body')
      const copy=ghost.querySelector('.sheet-body')
      if(original&&copy) copy.scrollTop=original.scrollTop
      const animation=ghost.animate([
        {opacity:1},
        {opacity:0},
      ],{duration:125,easing:'ease-in',fill:'forwards'})
      void animation.finished.catch(()=>{}).then(()=>ghost.remove())
    }
    close()
  }
  return <section ref={sheet} className="sheet" data-compact={compact} data-side={side} data-settings={settings} role={modal?'dialog':undefined} aria-modal={modal||undefined} aria-labelledby={titleId} onKeyDown={event=>{
    if(event.key==='Escape'&&!event.defaultPrevented){event.stopPropagation();dismiss()}
    if(modal&&event.key==='Tab'){
      const buttons=sheet.current?.querySelectorAll<HTMLButtonElement>('button:not(:disabled)')
      const first=buttons?.[0],last=buttons?.[buttons.length-1]
      if(!first||!last){event.preventDefault();return}
      if(event.shiftKey&&document.activeElement===first){event.preventDefault();last.focus()}
      if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first.focus()}
    }
  }}>
    <header className="sheet-header">
      {(sprite||icon)&&<span className="sheet-emblem">{sprite?<SpriteIcon sprite={sprite}/>:
        icon && Object.hasOwn(gameIconPaths,icon)?<GameIcon name={icon as keyof typeof gameIconPaths}/>:<Icon name={icon!}/>}</span>}
      <h2 id={titleId}>{title}</h2>
      <button ref={closeButton} className="icon-button" disabled={locked} onClick={dismiss} aria-label={tr(lang,'Close panel','ปิดแผง')}><Icon name="close"/></button>
    </header>
    <div className="sheet-body">{children}</div>
    {footer&&<footer className="sheet-footer">{footer}</footer>}
  </section>
}

export function Row({id,name,sprite,detail,children,className=''}:{
  id?:string;name:string;sprite?:string;detail?:ReactNode;children?:ReactNode;className?:string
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
