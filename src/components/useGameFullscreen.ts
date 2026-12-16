import { useEffect, useRef, useState } from 'react'

type SafariFullscreenDocument = Document & {
  webkitFullscreenElement?: Element | null
  webkitExitFullscreen?: () => Promise<void> | void
}

type SafariFullscreenElement = HTMLElement & {
  webkitRequestFullscreen?: () => Promise<void> | void
}

export function useGameFullscreen() {
  const root = useRef<HTMLElement>(null)
  const [active, setActive] = useState(false)
  const [problem, setProblem] = useState<'unavailable' | 'blocked'>()

  useEffect(() => {
    const sync = () => {
      const browser = document as SafariFullscreenDocument
      setActive((browser.fullscreenElement ?? browser.webkitFullscreenElement) === root.current)
      setProblem(undefined)
    }
    document.addEventListener('fullscreenchange', sync)
    document.addEventListener('webkitfullscreenchange', sync)
    return () => {
      document.removeEventListener('fullscreenchange', sync)
      document.removeEventListener('webkitfullscreenchange', sync)
    }
  }, [])

  useEffect(() => {
    if (!problem) return
    const timer = window.setTimeout(() => setProblem(undefined), 6500)
    return () => window.clearTimeout(timer)
  }, [problem])

  async function toggle() {
    const game = root.current as SafariFullscreenElement | null
    if (!game) return
    const browser = document as SafariFullscreenDocument
    setProblem(undefined)
    try {
      if ((browser.fullscreenElement ?? browser.webkitFullscreenElement) === game) {
        if (browser.exitFullscreen && browser.fullscreenElement) await browser.exitFullscreen()
        else if (browser.webkitExitFullscreen) await browser.webkitExitFullscreen()
        return
      }
      // Call the browser API directly from the button gesture.
      const request = typeof game.requestFullscreen === 'function' ? game.requestFullscreen : undefined
      if (request && browser.fullscreenEnabled !== false) await request.call(game)
      else if (game.webkitRequestFullscreen) await game.webkitRequestFullscreen()
      else setProblem(request ? 'blocked' : 'unavailable')
    } catch {
      setProblem('blocked')
    }
  }

  return {root, active, problem, toggle}
}
