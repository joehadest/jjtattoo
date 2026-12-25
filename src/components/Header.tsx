import { useEffect, useRef, useState } from 'react'
import { studio } from '../data/studio'
import { isSoundEnabled, subscribeSound, toggleSound } from '../lib/sound'
import { Arrow, SoundWave, Wordmark } from './Marks'

export function Header({ book }: { book: () => void }) {
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState('')
  const [sound, setSound] = useState(isSoundEnabled)
  const header = useRef<HTMLElement>(null)
  const menu = useRef<HTMLButtonElement>(null)
  useEffect(() => subscribeSound(setSound), [])
  useEffect(() => {
    const chapters = studio.navigation.map(({ id }) => document.getElementById(id)!)
    const position = () => {
      header.current?.classList.toggle('in-page', window.scrollY > 36)
      const chapter = chapters.find(section => {
        const { top, bottom } = section.getBoundingClientRect()
        return top < window.innerHeight*0.35 && bottom > window.innerHeight*0.35
      })
      setActive(chapter?.id ?? '')
    }
    position()
    window.addEventListener('scroll', position, { passive: true })
    return () => window.removeEventListener('scroll', position)
  }, [])
  useEffect(() => {
    if (!open) return
    header.current?.querySelector<HTMLAnchorElement>('nav a')?.focus({preventScroll:true})
    const close = () => setOpen(false)
    const escape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { close(); menu.current?.focus() }
    }
    document.addEventListener('keydown', escape)
    window.addEventListener('resize', close)
    return () => {
      document.removeEventListener('keydown', escape)
      window.removeEventListener('resize', close)
    }
  }, [open])
  return (
    <>
      <a href="#artistas" className="skip">Ir para os artistas</a>
      {open && <button type="button" tabIndex={-1} className="nav-shade" onClick={() => setOpen(false)} aria-label="Fechar menu"/>}
      <header ref={header} className="masthead" data-open={open}
        onBlur={e => { if (open && !e.currentTarget.contains(e.relatedTarget)) setOpen(false) }}>
        <div className="masthead-inner frame">
          <div className="justify-self-start" onClick={() => setOpen(false)}><Wordmark/></div>
          <nav id="menu" aria-label="Navegação principal">
            {studio.navigation.map(({ id, label }, index) => (
              <a href={'#'+id} key={id} aria-current={active === id ? 'location' : undefined} onClick={() => setOpen(false)}>
                <span className="index sm:hidden">0{index+1}</span>{label}
              </a>
            ))}
          </nav>
          <div className="flex items-center justify-self-end gap-3">
            <button type="button" className="sound-toggle" aria-pressed={sound}
              onClick={() => toggleSound()}
              aria-label={sound ? 'Silenciar áudio ambiente do estúdio' : 'Ativar áudio ambiente do estúdio'}>
              <SoundWave active={sound}/>
            </button>
            <button className="book-small" onClick={() => { setOpen(false); book() }}>
              Agendar <Arrow size={17} />
            </button>
            <button ref={menu} className="hamburger" onClick={() => setOpen(!open)}
              aria-expanded={open} aria-controls="menu" aria-label={open ? 'Fechar navegação' : 'Abrir navegação'}>
              <span/><span/>
            </button>
          </div>
        </div>
      </header>
    </>
  )
}
