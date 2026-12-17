import type { GraphicsTier } from '../game/renderer/quality'
import { useEffect, useRef, useState } from 'react'
import { FarmMap, type MapFrame, type MapOptions } from '../game/renderer/map'

type Props = { frame: MapFrame; options: Omit<MapOptions, 'status'>; quality?: 'auto' | GraphicsTier; reduced?:boolean; controls?: (map?: FarmMap) => void }
export function FarmCanvas({ frame, options, quality = 'auto', reduced=false, controls }: Props) {
  const ref = useRef<HTMLDivElement>(null)
  const map = useRef<FarmMap | undefined>(undefined)
  const callbacks = useRef(options)
  callbacks.current = options
  const latest = useRef(frame)
  latest.current = frame
  const controller = useRef(controls)
  controller.current = controls
  const [fault, setFault] = useState<string>()
  useEffect(() => {
    try {
      const scene = new FarmMap(ref.current!, {
        select: cell => callbacks.current.select(cell),
        inspect: cell => callbacks.current.inspect(cell),
        activate: target => callbacks.current.activate(target),
        position: cell => callbacks.current.position(cell),
        tileIntent: cell => callbacks.current.tileIntent(cell),
        useTile: (intent,cell,crop) => callbacks.current.useTile(intent,cell,crop),
        rememberSeed: crop => callbacks.current.rememberSeed(crop),
        seedQuantity: crop => callbacks.current.seedQuantity(crop),
        hold: cell => callbacks.current.hold(cell),
        mode: () => callbacks.current.mode(),
        status: setFault,
        gestureChanged: active => callbacks.current.gestureChanged?.(active),
        productionReady: () => callbacks.current.productionReady(),
      })
      map.current = scene
      scene.update(latest.current)
      controller.current?.(scene)
      return () => {
        scene.dispose()
        map.current = undefined
        controller.current?.()
      }
    } catch {
      setFault('The farm renderer could not start. Try a different browser.')
    }
  }, [])
  useEffect(() => { map.current?.update(frame) }, [frame])
  useEffect(() => { map.current?.setQuality(quality) }, [quality])
  useEffect(() => {
    const preference=matchMedia('(prefers-reduced-motion: reduce)')
    const sync=()=>map.current?.setReducedMotion(reduced||preference.matches)
    sync()
    preference.addEventListener('change',sync)
    return ()=>preference.removeEventListener('change',sync)
  },[reduced])
  return <div className="farm-map" ref={ref}>{fault && <p className="map-fault" role="alert">{fault}</p>}</div>
}
