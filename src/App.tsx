import { lazy, Suspense, useEffect, useState } from 'react'
import { Prelude } from './components/Prelude'
import { Header } from './components/Header'
import { Hero } from './components/Hero'
import { Artists, Manifesto } from './components/Artists'
import { Gallery, worksFor } from './components/Gallery'
import { Process } from './components/Process'
import { Space } from './components/Space'
import { Closing } from './components/Closing'
import { Lightbox } from './components/Lightbox'
import { Booking } from './components/Booking'
import type { Artwork, ArtistFilter } from './data/studio'
import { useMotion } from './hooks/useMotion'
import type { Project } from './lib/contact'

const ArtistPanel = lazy(() => import('./components/ArtistPanel'))
const SessionPass = lazy(() => import('./components/SessionPass'))

type Overlay =
  | { type: 'work'; current: Artwork }
  | { type: 'project'; project: Project }
  | { type: 'pass'; token: string }

export function App() {
  const [filter, choose] = useState<ArtistFilter>('todos')
  const [dialog, show] = useState<Overlay | null>(null)
  const [panelOpen, setPanelOpen] = useState(false)
  useMotion(!panelOpen)

  useEffect(() => {
    const syncRoute = () => {
      const params = new URLSearchParams(window.location.search)
      const passToken = params.get('sessao')
      show(passToken ? { type: 'pass', token: passToken } : null)
      setPanelOpen(!passToken && (params.has('painel') || window.location.pathname === '/painel'))
    }
    syncRoute()
    window.addEventListener('popstate', syncRoute)
    return () => window.removeEventListener('popstate', syncRoute)
  }, [])

  const close = () => {
    if (dialog?.type === 'pass' && window.location.search.includes('sessao=')) {
      const url = new URL(window.location.href)
      url.searchParams.delete('sessao')
      window.history.replaceState(null, '', url.pathname + url.search + url.hash)
    }
    show(null)
  }

  const openPanel = () => {
    const url = new URL(window.location.href)
    url.searchParams.set('painel', '1')
    window.history.pushState(null, '', url.pathname + url.search)
    window.scrollTo(0, 0)
    setPanelOpen(true)
  }

  const closePanel = () => {
    const url = new URL(window.location.href)
    url.searchParams.delete('painel')
    window.history.pushState(null, '', (url.pathname === '/painel' ? '/' : url.pathname) + url.search)
    setPanelOpen(false)
  }

  const inspect = (current: Artwork) => show({ type: 'work', current })
  const book = () => show({ type: 'project', project: {} })
  const openPass = (token: string) => show({ type: 'pass', token })
  const request = (artwork: Artwork) => show({
    type: 'project',
    project: { artwork, artist: artwork.artist ?? (filter === 'todos' ? undefined : filter) },
  })

  if (panelOpen) {
    return (
      <Suspense fallback={null}>
        <ArtistPanel close={closePanel} />
      </Suspense>
    )
  }

  return (
    <>
      <Prelude/>
      <Header book={book}/>
      <main>
        <Hero/>
        <Manifesto/>
        <Artists choose={choose}/>
        <Gallery filter={filter} choose={choose} inspect={inspect}/>
        <Process/>
        <Space book={book}/>
      </main>
      <Closing book={book} openPanel={openPanel}/>
      {dialog?.type === 'work' &&
        <Lightbox works={worksFor(filter)} current={dialog.current} inspect={inspect} close={close} request={request}/>}
      {dialog?.type === 'project' && <Booking project={dialog.project} close={close} openPass={openPass}/>}
      {dialog?.type === 'pass' && (
        <Suspense fallback={null}>
          <SessionPass token={dialog.token} close={close} />
        </Suspense>
      )}
    </>
  )
}
