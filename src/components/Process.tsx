import { useEffect, useRef, useState } from 'react'
import type { PointerEvent } from 'react'
import { steps, studio } from '../data/studio'
import { cinema } from '../lib/cinema'
import { playWatchDetent } from '../lib/sound'
import { Cross, Star } from './Marks'
import { Photo } from './Photo'

export function Process() {
  const [active, setActive] = useState<number | null>(0)
  const [webglReady, setWebglReady] = useState(() => cinema.ritualReady)
  const drag = useRef({ active: false, startX: 0, startY: 0, baseYaw: 0, basePitch: 0 })

  useEffect(() => {
    setWebglReady(cinema.ritualReady)
    return cinema.subscribe(() => setWebglReady(cinema.ritualReady))
  }, [])

  const selectStep = (i: number) => {
    const next = active === i ? null : i
    setActive(next)
    playWatchDetent(i)
    cinema.setProcessStep(i, true)
  }

  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (!webglReady) return
    e.currentTarget.setPointerCapture(e.pointerId)
    drag.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      baseYaw: cinema.ritualOrbit.yaw,
      basePitch: cinema.ritualOrbit.pitch,
    }
    cinema.setRitualOrbit(cinema.ritualOrbit.yaw, cinema.ritualOrbit.pitch, true)
  }

  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (!drag.current.active) return
    const dx = (e.clientX - drag.current.startX) / 150
    const dy = (e.clientY - drag.current.startY) / 180
    const yaw = Math.max(-1.65, Math.min(1.65, drag.current.baseYaw + dx))
    const pitch = Math.max(-0.75, Math.min(0.75, drag.current.basePitch + dy))
    cinema.setRitualOrbit(yaw, pitch, true)
  }

  const onPointerUp = () => {
    if (!drag.current.active) return
    drag.current.active = false
    cinema.setRitualOrbit(cinema.ritualOrbit.yaw * 0.35, cinema.ritualOrbit.pitch * 0.35, false)
  }

  const resetOrbit = () => {
    if (!webglReady) return
    playWatchDetent(0)
    cinema.setRitualOrbit(0, 0, false)
  }

  return (
    <section className="paper process" id="processo" aria-labelledby="process-heading">
      <div className="frame">
        <div className="section-line">
          <span className="eyebrow flex items-center"><Star/>Processo</span>
          <span className="index">03 / 04</span>
        </div>
        <div className="process-grid">
          <div className="process-title" data-reveal>
            <h2 id="process-heading">{studio.processTitle}</h2>
            <div
              className="process-detail"
              data-webgl-ritual={webglReady}
              data-beat="0"
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={onPointerUp}
              onPointerCancel={onPointerUp}
              onDoubleClick={resetOrbit}
            >
              <Photo className="pen" file="ritual" alt="Ilustração da máquina de tatuagem com o monograma JJ." displaySize="(max-width: 760px) 38vw, 31vw"/>
              {webglReady && (
                <div className="ritual-hud index" aria-hidden="true">
                  <span className="ritual-caption" data-label-0="01 · Corpo anodizado & monograma" data-label-1="02 · Vista explodida · 23 peças" data-label-2="03 · Macro · 5 agulhas em curso" data-label-3="04 · Calibração & equilíbrio"/>
                  <span className="ritual-hint">Arraste 360°</span>
                </div>
              )}
            </div>
          </div>
          <ol className="steps" data-reveal>
            {steps.map(({title,description},i) => (
              <li key={title} data-active={i === active}>
                <h3>
                  <button aria-expanded={i === active} aria-controls={'etapa-'+i}
                    onClick={() => selectStep(i)}>
                    <span className="index">0{i+1}</span>
                    {title}
                    <Cross open={i === active}/>
                  </button>
                </h3>
                <div id={'etapa-'+i} className="explanation" inert={active !== i}>
                  <div><p className="body-copy">{description}</p></div>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  )
}
