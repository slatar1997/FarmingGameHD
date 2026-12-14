import { useEffect, useRef, useState } from 'react'
import { FarmMap, type MapFrame, type MapOptions } from '../game/renderer/map'

type Props = { frame: MapFrame; options: Omit<MapOptions, 'status'>; quality?: 'auto' | 'low' | 'high'; controls?: (map?: FarmMap) => void }
export function FarmCanvas({ frame, options, quality = 'auto', controls }: Props) {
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
        sweep: cell => callbacks.current.sweep(cell),
        hold: cell => callbacks.current.hold(cell),
        mode: () => callbacks.current.mode(),
        status: setFault,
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
      setFault('WebGL could not start. Enable hardware acceleration or try a different browser.')
    }
  }, [])
  useEffect(() => { map.current?.update(frame) }, [frame])
  useEffect(() => { map.current?.setQuality(quality) }, [quality])
  return <div className="farm-map" ref={ref}>{fault && <p className="map-fault" role="alert">{fault}</p>}</div>
}
