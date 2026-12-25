import type { PointerEvent } from 'react'
import { residents, studio } from '../data/studio'
import { cinema } from '../lib/cinema'
import { channels } from '../lib/contact'
import { Arrow, Star, Wordmark } from './Marks'

export function Closing({ book, openPanel }: { book: () => void; openPanel?: () => void }) {
  const { title, emphasis, action } = studio.closing
  const { whatsapp, instagram } = channels()

  const engageMagnet = (e: PointerEvent<HTMLButtonElement>) => {
    const nx = (2 * e.clientX) / window.innerWidth - 1
    const ny = 1 - (2 * e.clientY) / window.innerHeight
    cinema.setClosingMagnet(true, nx, ny)
  }

  return (
    <footer className="closing frame">
      <div className="invitation" data-reveal>
        <Star size={38}/>
        <h2>{title} <em>{emphasis}</em></h2>
        <button
          className="button primary"
          onClick={book}
          onPointerEnter={engageMagnet}
          onPointerMove={engageMagnet}
          onPointerLeave={() => cinema.setClosingMagnet(false)}
          onFocus={() => cinema.setClosingMagnet(true, 0, -0.1)}
          onBlur={() => cinema.setClosingMagnet(false)}
        >
          {action}<Arrow size={22}/>
        </button>
      </div>
      <div className="credits">
        <Wordmark/>
        <div className="signatures flex items-center gap-3">
          <a href="#jhonatas">{residents[0].name}</a><span>&amp;</span><a href="#jeiel">{residents[1].name}</a>
        </div>
        <div className="footer-links flex items-center gap-6">
          {whatsapp && <a href={whatsapp} target="_blank" rel="noopener noreferrer">WhatsApp</a>}
          {instagram && <a href={instagram} target="_blank" rel="noopener noreferrer">Instagram</a>}
          {openPanel && (
            <button type="button" onClick={openPanel} className="index hover:text-white">
              Painel
            </button>
          )}
          <a href="#inicio" className="inline-flex items-center gap-2">Voltar ao topo <Arrow direction="up" size={17}/></a>
        </div>
      </div>
    </footer>
  )
}
