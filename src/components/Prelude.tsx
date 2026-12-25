import { useEffect, useState } from 'react'
import { cinema } from '../lib/cinema'

type Phase = 'loading' | 'opening' | 'done'

// A barra acompanha o desenho do monograma mesmo com a capa em cache.
const traceMs = 1500
const finishMs = 240
const holdMs = 320
const fallbackMs = 2200

function supportsDesktopWebGL() {
  if (typeof window === 'undefined') return false
  if (!window.matchMedia('(min-width: 900px) and (pointer: fine) and (prefers-reduced-motion: no-preference)').matches) {
    return false
  }
  const connection = (navigator as Navigator & { connection?: { saveData: boolean } }).connection
  if (connection?.saveData || !window.WebGL2RenderingContext || !window.WebAssembly) return false
  const probe = document.createElement('canvas').getContext('webgl2')
  if (!probe) return false
  probe.getExtension('WEBGL_lose_context')?.loseContext()
  return true
}

export function Prelude() {
  const [phase, setPhase] = useState<Phase>('loading')
  const [progress, setProgress] = useState(0)

  useEffect(() => {
    // Respeita movimento reduzido e links diretos para seções internas (#obras, #processo, etc.)
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const deepHash = window.location.hash && window.location.hash !== '#inicio'
    const directTool =
      window.location.pathname === '/painel' ||
      window.location.search.includes('painel') ||
      window.location.search.includes('sessao=')
    if (reduced || deepHash || directTool) {
      document.documentElement.dataset.prelude = 'done'
      setPhase('done')
      return
    }

    document.documentElement.dataset.prelude = 'loading'
    const expects3D = supportsDesktopWebGL()
    let startTime: number | null = null
    let finishStart: number | null = null
    let rafId = 0
    let doneTimer = 0

    const isCoverLoaded = () => {
      const layers = document.querySelectorAll<HTMLImageElement>('.sumi-ring, .cover-plate[aria-hidden="false"] img')
      return layers.length > 0 && Array.from(layers).every(img => img.complete && img.naturalWidth > 0)
    }

    const reveal = () => {
      document.documentElement.dataset.prelude = 'opening'
      setPhase('opening')
      cinema.triggerHeroEntrance()
      doneTimer = window.setTimeout(() => {
        document.documentElement.dataset.prelude = 'done'
        setPhase('done')
      }, 820)
    }

    const tick = () => {
      const now = performance.now()
      startTime ??= now
      const elapsed = now - startTime
      if (elapsed < traceMs) {
        setProgress(Math.round(90 * elapsed / traceMs))
      } else {
        const ready = expects3D ? cinema.heroReady : isCoverLoaded()
        if (finishStart === null && (ready || elapsed >= fallbackMs)) finishStart = now
        const finishing = finishStart === null ? 0 : now - finishStart
        setProgress(90 + Math.floor(10 * Math.min(1, finishing / finishMs)))
        if (finishing >= finishMs + holdMs) {
          reveal()
          return
        }
      }
      rafId = window.requestAnimationFrame(tick)
    }

    rafId = window.requestAnimationFrame(tick)
    return () => {
      window.cancelAnimationFrame(rafId)
      window.clearTimeout(doneTimer)
    }
  }, [])

  if (phase === 'done') return null

  return (
    <div className="prelude" data-phase={phase} aria-hidden="true">
      <div className="prelude-inner frame">
        <div className="prelude-meta index">
          <span>JJ Tattoo Studio</span>
          <span className="prelude-dot">✦</span>
          <span>Jhonatas &amp; Jeiel</span>
        </div>

        <div className="prelude-stage">
          <svg className="prelude-mark" viewBox="0 0 78 72" width="108" height="100" fill="none">
            <path
              className="mark-stroke"
              pathLength={100}
              d="M5 16 21 3c5-3 10 4 14 2L40 2l-5 8v37L16 62C11 59 6 53 0 53l10-10c4-1 8 5 12 6V14C16 10 11 13 5 16Z"
            />
            <path
              className="mark-stroke mark-stroke-2"
              pathLength={100}
              d="m40 14 13-11c6-4 12 5 17 1l6-4-4 7-7 6v34L38 69c-3-7-9-10-13-10l12-10c4 0 8 4 11 7l4-3V14c-4-3-8-2-12 0Z"
            />
            <path
              className="mark-fill"
              d="M5 16 21 3c5-3 10 4 14 2L40 2l-5 8v37L16 62C11 59 6 53 0 53l10-10c4-1 8 5 12 6V14C16 10 11 13 5 16Zm35-2 13-11c6-4 12 5 17 1l6-4-4 7-7 6v34L38 69c-3-7-9-10-13-10l12-10c4 0 8 4 11 7l4-3V14c-4-3-8-2-12 0ZM20 20l-4 4v16l4 3zm29-3-6 5v21l6-5zm19 26V17l5-5v24zM37 38l4-4V19l-4 3z"
            />
          </svg>

          <div className="prelude-bar-wrap">
            <div className="prelude-bar">
              <span className="prelude-fill" style={{ transform: `scaleX(${progress / 100})` }} />
            </div>
            <div className="prelude-readout index">
              <span>{progress === 100 ? 'JJ Tattoo' : 'Preparando tinta & luz'}</span>
              <span>{String(progress).padStart(3, '0')}</span>
            </div>
          </div>
        </div>

        <div className="prelude-foot index">
          <span>Sessão autoral</span>
          <span>Edição 3D</span>
        </div>
      </div>
    </div>
  )
}
