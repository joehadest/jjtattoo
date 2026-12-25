import { Component, lazy, Suspense, useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import type { ReactNode } from 'react'
import type { Artist } from '../data/studio'
import { sessions } from '../data/studio'
import { useMedia } from '../hooks/useMedia'
import { cinema } from '../lib/cinema'
import { media } from './Photo'

const Scene = lazy(() => import('./SumiScene'))

class Fallback extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  render() { return this.state.failed ? null : this.props.children }
}

function canRender() {
  const connection = (navigator as Navigator & { connection?: { saveData: boolean } }).connection
  if (connection?.saveData || !window.WebGL2RenderingContext || !window.WebAssembly) return false
  const probe = document.createElement('canvas').getContext('webgl2')
  if (!probe) return false
  probe.getExtension('WEBGL_lose_context')?.loseContext()
  return true
}

export function CoverArt({ artist }: { artist: Artist }) {
  const desktop = useMedia('(min-width: 900px) and (pointer: fine) and (prefers-reduced-motion: no-preference)')
  const [enabled, enable] = useState(false)
  const [rendered, setRendered] = useState(false)

  useEffect(() => {
    if (!desktop) {
      enable(false)
      setRendered(false)
      cinema.setHeroReady(false)
      cinema.setRitualReady(false)
      return
    }
    // Inicia o carregamento WebGL imediatamente por trás do Prelúdio Cinematográfico (zero espera artificial)
    enable(canRender())
  }, [desktop])

  const handleReady = (value: boolean) => {
    setRendered(value)
    cinema.setHeroReady(value)
  }

  const id = artist.session
  if (!id) return null
  const ready = enabled && rendered
  return (
    <>
      <div className="visual">
        <div className="art-stage" data-ready={ready}>
          <img className="sumi-ring sumi-back" src={media('sumi-layer-verso.webp')} alt="" width="1280" height="1280"/>
          {sessions.map(person => (
            <picture className="cover-plate" key={person.id} aria-hidden={id !== person.session}>
              <source media="(width < 900px), (pointer: coarse)" srcSet={media(person.session+'-layer-sm.avif')} type="image/avif"/>
              <img alt={person.portrait?.alt ?? ''} width="940" height="1374"
                src={media(person.session+'-layer.webp')} fetchPriority={id===person.session ? 'high' : 'low'} />
            </picture>
          ))}
          <img className="sumi-ring sumi-front" src={media('sumi-layer-frente.webp')} alt="" width="1280" height="1280"/>
        </div>
      </div>
      {enabled && typeof document !== 'undefined' && createPortal(
        <Fallback>
          <Suspense fallback={null}>
            <Scene id={id} ready={ready} onReady={handleReady} />
          </Suspense>
        </Fallback>,
        document.body
      )}
    </>
  )
}
