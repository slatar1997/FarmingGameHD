import { useRef, type PointerEvent, type ReactNode } from 'react'
import { animalIndex, petIndex } from '../data/catalogue'
import type { Action } from '../game/core/actions'
import { clock } from '../game/core/state'
import { observeTime, useFarm } from '../store/farm'

export type AnimalAction = 'feed'|'collectAnimal'|'feedPet'
type Point = { x:number; y:number }
type Gesture = { pointer:number; start:Point; last:Point; type:AnimalAction; seen:Set<string>; moved:boolean }
const pointAt=(event:PointerEvent)=>({x:event.clientX,y:event.clientY})
const targetAt=(element:Element|null)=>element?.closest<HTMLButtonElement>('button[data-animal][data-action]')

export function AnimalSweep({children,send}:{children:ReactNode;send:(action:Action)=>boolean}){
  const gesture=useRef<Gesture | undefined>(undefined)
  const suppressClick=useRef(false)
  const activePointers=useRef(new Set<number>())
  function visit(drag:Gesture,point:Point,host:HTMLElement){
    const button=targetAt(document.elementFromPoint(point.x,point.y))
    const id=button?.dataset.animal
    if(!button || !host.contains(button) || !id || button.disabled || button.dataset.action!==drag.type || drag.seen.has(id)) return
    drag.seen.add(id)
    const game=useFarm.getState().game
    const animal=game.herd.find(row=>row.id===id)
    if(!animal) return
    const time=clock(game,observeTime())
    const eligible=drag.type==='feedPet' ? !!petIndex[animal.species] && (animal.petFed??-Infinity)+21600000<=time :
      !!animalIndex[animal.species] && (drag.type==='feed'?animal.ready===undefined:(animal.ready??Infinity)<=time)
    if(eligible) send({type:drag.type,animal:id})
  }
  function sweep(event:PointerEvent<HTMLElement>){
    const drag=gesture.current
    if(!drag || event.pointerId!==drag.pointer) return
    const point=pointAt(event)
    if(!drag.moved){
      if(Math.hypot(point.x-drag.start.x,point.y-drag.start.y)<8) return
      drag.moved=true
      suppressClick.current=true
      visit(drag,drag.start,event.currentTarget)
    }
    const steps=Math.max(1,Math.ceil(Math.hypot(point.x-drag.last.x,point.y-drag.last.y)/12))
    for(let step=1;step<=steps;step++){
      const progress=step/steps
      visit(drag,{x:drag.last.x+(point.x-drag.last.x)*progress,y:drag.last.y+(point.y-drag.last.y)*progress},event.currentTarget)
    }
    drag.last=point
  }
  function finish(event:PointerEvent<HTMLElement>){
    if(gesture.current?.pointer===event.pointerId){
      if(event.type==='pointerup') sweep(event)
      gesture.current=undefined
    }
    activePointers.current.delete(event.pointerId)
  }
  return <section className="animal-actions"
    onPointerDown={event=>{
      if(event.button!==0) return
      const button=targetAt(event.target as Element)
      if(activePointers.current.size){
        suppressClick.current=true
        gesture.current=undefined
        if(button){
          activePointers.current.add(event.pointerId)
          button.setPointerCapture(event.pointerId)
        }
        return
      }
      suppressClick.current=false
      if(!button || button.disabled) return
      activePointers.current.add(event.pointerId)
      button.setPointerCapture(event.pointerId)
      const start=pointAt(event)
      gesture.current={pointer:event.pointerId,start,last:start,type:button.dataset.action as AnimalAction,seen:new Set(),moved:false}
    }}
    onPointerMove={sweep} onPointerUp={finish} onPointerCancel={finish} onLostPointerCapture={finish}
    onClickCapture={event=>{
      if(event.detail && suppressClick.current){
        event.stopPropagation()
        event.preventDefault()
      }
    }}>{children}</section>
}
