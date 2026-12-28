import type { PointerEvent } from 'react'
import { residents, studio } from '../data/studio'
import type { ArtistId } from '../data/studio'
import { cinema } from '../lib/cinema'
import { channels } from '../lib/contact'
import type { PublicAvailability } from '../lib/supabase'
import { Arrow, Star, Wordmark } from './Marks'

export function Closing({
  book,
  bookArtist,
  openPanel,
  liveArtists,
}: {
  book: () => void
  bookArtist: (id: ArtistId) => void
  openPanel?: () => void
  liveArtists?: PublicAvailability['artists']
}) {
  const { title, emphasis, action } = studio.closing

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

      <div className="partner-strip" aria-label="Canais individuais dos tatuadores">
        {residents.map((person, i) => {
          const direct = channels(person.id, liveArtists)
          return (
            <div className="partner-card" key={person.id}>
              <div className="partner-head">
                <span className="index">0{i + 1} · Residente</span>
                <h3>{person.name}</h3>
              </div>
              <div className="partner-links">
                <button
                  type="button"
                  className="text-link"
                  onClick={() => bookArtist(person.id)}
                >
                  Agendar com {person.name} <Arrow size={15}/>
                </button>
                {direct.whatsapp && (
                  <a href={direct.whatsapp} target="_blank" rel="noopener noreferrer" className="index partner-ext">
                    WhatsApp <Arrow size={13}/>
                  </a>
                )}
                {direct.instagram && (
                  <a href={direct.instagram} target="_blank" rel="noopener noreferrer" className="index partner-ext">
                    Instagram <Arrow size={13}/>
                  </a>
                )}
              </div>
            </div>
          )
        })}
      </div>

      <div className="credits">
        <Wordmark/>
        <div className="signatures flex items-center gap-3">
          <a href="#jhonatas">{residents[0].name}</a><span>&amp;</span><a href="#jeiel">{residents[1].name}</a>
        </div>
        <div className="footer-links flex items-center gap-6">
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
