import { useEffect, useRef, useState } from 'react'
import { FarmMap, type MapFrame, type MapOptions } from '../game/renderer/map'

type Props = { frame: MapFrame; options: Omit<MapOptions, 'status'>; quality?: 'auto' | 'low' | 'high'; reduced?:boolean; controls?: (map?: FarmMap) => void }
export function FarmCanvas({ frame, options, quality = 'auto', reduced=false, controls }: Props) {
  const ref = useRef<HTMLDivElement>(null)
  const map = useRef<FarmMap | undefined>(undefined)
  const callbacks = useRef(options)
  callbacks.current = options
  const initial = useRef(frame)
  const controller = useRef(controls)
  controller.current = controls
  const [fault, setFault] = useState<string>()
  useEffect(() => {
    try {
      const scene = new FarmMap(ref.current!, {
        select: cell => callbacks.current.select(cell),
        inspect: cell => callbacks.current.inspect(cell),
        quick: action => callbacks.current.quick(action),
        position: cell => callbacks.current.position(cell),
        canHarvest: cell => callbacks.current.canHarvest(cell),
        harvest: cell => callbacks.current.harvest(cell),
        canPlant: cell => callbacks.current.canPlant(cell),
        plant: cell => callbacks.current.plant(cell),
        hold: cell => callbacks.current.hold(cell),
        mode: () => callbacks.current.mode(),
        status: setFault,
        productionReady: () => callbacks.current.productionReady(),
      })
      map.current = scene
      scene.update(initial.current)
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
