import { useId } from 'react'

export function Arrow({ direction = 'up-right', size = 20 }: {
  direction?: 'down' | 'up' | 'right' | 'left' | 'up-right'
  size?: number
}) {
  const degrees = { down: 90, up: -90, right: 0, left: 180, 'up-right': -45 }
  return (
    <svg className="arrow" aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none">
      <path d="M2 12h19m-8.5-8.5L21 12l-8.5 8.5" transform={`rotate(${degrees[direction]} 12 12)`} stroke="currentColor" strokeWidth="1.6" />
    </svg>
  )
}

export function Star({ size = 20 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" fill="currentColor" aria-hidden="true" className="star">
      <path d="M20 0c1.9 16.8 3.2 18.1 20 20-16.8 1.9-18.1 3.2-20 20C18.1 23.2 16.8 21.9 0 20 16.8 18.1 18.1 16.8 20 0Z"/>
      <path d="M6.9 6.9 20 17.5 33.1 6.9 22.5 20l10.6 13.1L20 22.5 6.9 33.1 17.5 20z"/>
    </svg>
  )
}

export function Mark() {
  return (
    <svg className="mark" width="66" height="62" viewBox="0 0 78 72" fill="currentColor" aria-hidden="true">
      <path d="M5 16 21 3c5-3 10 4 14 2L40 2l-5 8v37L16 62C11 59 6 53 0 53l10-10c4-1 8 5 12 6V14C16 10 11 13 5 16Z"/>
      <path d="m40 14 13-11c6-4 12 5 17 1l6-4-4 7-7 6v34L38 69c-3-7-9-10-13-10l12-10c4 0 8 4 11 7l4-3V14c-4-3-8-2-12 0Z"/>
      <path d="m20 20-4 4v16l4 3zm29-3-6 5v21l6-5zM68 43V17l5-5v24zM37 38l4-4V19l-4 3z"/>
    </svg>
  )
}

export function Wordmark({ href = '#inicio' }: { href?: string }) {
  return (
    <a className="wordmark inline-flex items-center" href={href} aria-label="JJ Tattoo Studio — Início">
      <Mark />
      <span aria-hidden="true">Tattoo <br/>Studio</span>
    </a>
  )
}

export function Seal() {
  const pathId = useId()
  return (
    <div className="seal" aria-hidden="true">
      <svg className="seal-type" viewBox="0 0 180 180" fill="currentColor">
        <defs><path d="M90,90m-68,0a68,68 0 1,1 136,0a68,68 0 1,1 -136,0" id={pathId}/></defs>
        <circle cx="90" cy="90" r="87" fill="none" stroke="currentColor" strokeWidth="1.5"/>
        <circle cx="90" cy="90" r="58" fill="none" stroke="currentColor"/>
        <text textLength={426} fontSize="13.8">
          <textPath textLength={426} href={'#'+pathId}>JHONATAS ✦ JEIEL ✦ JJ TATTOO STUDIO ✦ </textPath>
        </text>
      </svg>
      <Mark/>
    </div>
  )
}

export function Cross({ open = false }: { open?: boolean }) {
  return (
    <svg className={open ? 'cross is-open' : 'cross'} viewBox="0 0 28 28" fill="none" width="26" height="26" aria-hidden="true">
      <path d="M2 14h24M14 2v24" stroke="currentColor" strokeWidth="1.3" />
    </svg>
  )
}

export function SoundWave({ active = false }: { active?: boolean }) {
  return (
    <svg className={active ? 'sound-wave is-active' : 'sound-wave'} viewBox="0 0 22 18" width="18" height="15" fill="none" aria-hidden="true">
      <path className="bar bar-1" d="M3 12V6" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
      <path className="bar bar-2" d="M8 15V3" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
      <path className="bar bar-3" d="M13 13V5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
      <path className="bar bar-4" d="M18 11V7" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  )
}
