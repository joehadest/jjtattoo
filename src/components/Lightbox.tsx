import { useLayoutEffect, useRef, useState } from 'react'
import type { CSSProperties, KeyboardEvent, PointerEvent, TouchEvent } from 'react'
import gsap from 'gsap'
import { artists } from '../data/studio'
import type { Artwork } from '../data/studio'
import { cinema } from '../lib/cinema'
import { playWatchDetent } from '../lib/sound'
import { Arrow } from './Marks'
import { Dialog } from './Dialog'
import { media, Photo } from './Photo'

type Props = {
  works: Artwork[]
  current: Artwork
  close: () => void
  inspect: (work: Artwork) => void
  request: (work: Artwork) => void
}

export function Lightbox({ works, current, close, inspect, request }: Props) {
  const index = works.indexOf(current)
  const [zoom, setZoom] = useState(false)
  const [loupe, setLoupe] = useState(false)
  const [hovering, setHovering] = useState(false)
  const [ready, setReady] = useState(false)
  const zoomRef = useRef<HTMLButtonElement>(null)
  const start = useRef({ x: 0, y: 0 })
  const swipe = useRef(false)

  // Continuidade espacial FLIP: a obra voa da coordenada exata do grid para a sala escura HD
  useLayoutEffect(() => {
    const origin = cinema.flipOrigin
    cinema.flipOrigin = null
    const el = zoomRef.current
    if (!origin || origin.id !== current.id || !el) return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const target = el.getBoundingClientRect()
    if (target.width < 20 || target.height < 20) return
    const dx = origin.rect.left + origin.rect.width * 0.5 - (target.left + target.width * 0.5)
    const dy = origin.rect.top + origin.rect.height * 0.5 - (target.top + target.height * 0.5)
    const scale = Math.max(0.24, Math.min(origin.rect.width / target.width, origin.rect.height / target.height))
    const tween = gsap.fromTo(
      el,
      { x: dx, y: dy, scale, opacity: 0.68 },
      { x: 0, y: 0, scale: 1, opacity: 1, duration: 0.56, ease: 'power3.out', clearProps: 'transform,opacity' }
    )
    return () => { tween.kill() }
  }, [current.id])

  const select = (step: number) => {
    if (works.length < 2) return
    setZoom(false)
    setReady(false)
    playWatchDetent(1)
    inspect(works[(index+step+works.length)%works.length])
  }
  const keys = (e: KeyboardEvent) => {
    if (e.key === 'ArrowRight') { e.preventDefault(); select(1) }
    if (e.key === 'ArrowLeft') { e.preventDefault(); select(-1) }
  }
  function touchEnd(e: TouchEvent) {
    if (zoom) return
    const dx = e.changedTouches[0].clientX - start.current.x
    const dy = e.changedTouches[0].clientY - start.current.y
    if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.6) {
      swipe.current = true
      select(dx < 0 ? 1 : -1)
    }
  }
  function focalPoint(e: PointerEvent<HTMLButtonElement>) {
    const el = e.currentTarget
    const rect = el.getBoundingClientRect()
    const px = e.clientX - rect.left
    const py = e.clientY - rect.top
    el.style.setProperty('--fx', (px / rect.width) * 100 + '%')
    el.style.setProperty('--fy', (py / rect.height) * 100 + '%')
    el.style.setProperty('--lx', px + 'px')
    el.style.setProperty('--ly', py + 'px')

    // Mapeia com precisão óptica dentro da área real renderizada por object-fit: contain
    const img = el.querySelector<HTMLImageElement>('.high-res img')
    let imgW = rect.width
    let imgH = rect.height
    let imgLeft = 0
    let imgTop = 0
    if (img && img.naturalWidth > 0 && img.naturalHeight > 0) {
      const natRatio = img.naturalWidth / img.naturalHeight
      const boxRatio = rect.width / rect.height
      if (natRatio > boxRatio) {
        imgW = rect.width
        imgH = rect.width / natRatio
        imgTop = (rect.height - imgH) * 0.5
      } else {
        imgH = rect.height
        imgW = rect.height * natRatio
        imgLeft = (rect.width - imgW) * 0.5
      }
    }
    const u = Math.max(0, Math.min(1, (px - imgLeft) / Math.max(1, imgW)))
    const v = Math.max(0, Math.min(1, (py - imgTop) / Math.max(1, imgH)))
    const zoomFactor = 3.2
    const loupeSize = 204
    const bgW = imgW * zoomFactor
    const bgH = imgH * zoomFactor
    const bgX = loupeSize * 0.5 - u * bgW
    const bgY = loupeSize * 0.5 - v * bgH
    el.style.setProperty('--loupe-bg-size', `${bgW}px ${bgH}px`)
    el.style.setProperty('--loupe-bg-pos', `${bgX}px ${bgY}px`)
  }
  return (
    <Dialog className="lightbox" close={close} labelledBy="work-title" onKeyDown={keys}>
      <div className="viewer">
        <div className="viewer-top">
          <div className="viewer-label index" aria-live="polite">
            Obra {String(index+1).padStart(2,'0')} <span>/</span> {String(works.length).padStart(2,'0')}
          </div>
          <button
            type="button"
            className="loupe-toggle index"
            aria-pressed={loupe}
            onClick={() => { playWatchDetent(loupe ? 0 : 2); setLoupe(!loupe) }}
          >
            <span className="loupe-reticle" aria-hidden="true"/>
            Lente macro
          </button>
        </div>
        <div className="view-area">
          <button className="view-control prev" onClick={() => select(-1)}
            disabled={works.length<2} aria-label="Obra anterior"><Arrow direction="left" size={28}/></button>
          <button ref={zoomRef} type="button" className="zoom" aria-pressed={zoom} data-loaded={ready}
            data-loupe={loupe && ready && hovering}
            aria-label={zoom?'Reduzir imagem':'Ver detalhes em alta definição'}
            aria-describedby="work-description"
            key={current.id}
            onPointerEnter={e => { setHovering(true); focalPoint(e) }}
            onPointerLeave={() => setHovering(false)}
            onPointerDown={e => { swipe.current=false; focalPoint(e) }}
            onPointerMove={e => { if (zoom || loupe) focalPoint(e) }}
            onTouchStart={e => { start.current = {x:e.touches[0].clientX, y:e.touches[0].clientY} }}
            onTouchEnd={touchEnd}
            onClick={() => { if(!swipe.current) setZoom(!zoom) }}>
            <Photo className="preview" file={current.id} alt="" displaySize="(max-width: 760px) 43vw, 29vw"/>
            <Photo className="high-res" file={current.id+'-hd'} alt={current.alt} eager onLoad={() => setReady(true)}/>
            {loupe && ready && (
              <span
                className="macro-loupe"
                aria-hidden="true"
                style={{ '--loupe-img': `url("${media(current.id + '-hd.webp')}")` } as CSSProperties}
              />
            )}
          </button>
          <button className="view-control next" onClick={() => select(1)}
            disabled={works.length<2} aria-label="Próxima obra"><Arrow direction="right" size={28}/></button>
        </div>
        <div className="viewer-footer">
          <div key={current.id} aria-live="polite">
            <h2 id="work-title">{current.title}</h2>
            <p id="work-description" className="sr-only">{current.alt}</p>
            <p className="index">{current.technique} &nbsp; / &nbsp; {current.artist ? artists[current.artist].name : 'Acervo JJ'}</p>
          </div>
          <button className="button primary" onClick={() => request(current)}>Quero um projeto nessa linha <Arrow/></button>
        </div>
      </div>
    </Dialog>
  )
}
