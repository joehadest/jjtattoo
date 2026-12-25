import type { PointerEvent } from 'react'
import { residents, studio } from '../data/studio'
import type { ArtistId } from '../data/studio'
import { playWatchDetent } from '../lib/sound'
import { Arrow, Seal, Star } from './Marks'
import { Photo } from './Photo'

export function Manifesto() {
  const { title, start, middle, emphasis, detail } = studio.manifesto
  return (
    <section id="manifesto" className="paper manifesto" aria-label={title}>
      <div className="frame">
        <div className="eyebrow flex items-center"><Star /> {title}</div>
        <div className="manifesto-text">
          <h2 data-reveal>{start} {middle} <em>{emphasis}</em></h2>
          <p className="body-copy" data-reveal>{detail}</p>
        </div>
        <Seal/>
      </div>
    </section>
  )
}

function trackLens(e: PointerEvent<HTMLElement>) {
  const el = e.currentTarget
  const rect = el.getBoundingClientRect()
  const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1
  const ny = ((e.clientY - rect.top) / rect.height) * 2 - 1
  el.style.setProperty('--lens-x', nx.toFixed(3))
  el.style.setProperty('--lens-y', ny.toFixed(3))
}

function resetLens(e: PointerEvent<HTMLElement>) {
  e.currentTarget.style.setProperty('--lens-x', '0')
  e.currentTarget.style.setProperty('--lens-y', '0')
}

export function Artists({ choose }: { choose: (id: ArtistId) => void }) {
  return (
    <section id="artistas" className="artists frame" aria-labelledby="artist-heading">
      <div className="section-line">
        <h2 id="artist-heading" className="eyebrow flex items-center"><Star/>{studio.artistsTitle}</h2>
        <span className="index">01 / 04</span>
      </div>
      {residents.map((person, i) => (
        <article className="artist" key={person.id} id={person.id}>
          <figure
            className="artist-photo"
            data-artist-reveal
            onPointerMove={trackLens}
            onPointerLeave={resetLens}
          >
            {person.portrait
              ? <Photo {...person.portrait} displaySize="(max-width: 760px) 78vw, 40vw"/>
              : <>
                <Photo file="arcanjo" alt="Estudo de luz e sombra. Detalhe da obra Arcanjo." className="study" displaySize="(max-width: 760px) 78vw, 40vw" />
                <figcaption className="index">Acervo JJ &nbsp; / &nbsp; Arcanjo</figcaption>
              </>}
            <span className="lens-sheen" aria-hidden="true"/>
          </figure>
          <div className="artist-text" data-reveal>
            <span className="index">Artista &nbsp;0{i+1}</span>
            <h3>{person.name}</h3>
            <ul className="styles">
              {person.styles.map(style => <li key={style}>{style}</li>)}
            </ul>
            <p className="body-copy">{person.bio}</p>
            <a href="#obras" className="text-link" onClick={() => { playWatchDetent(i + 1); choose(person.id) }}>
              Ver seleção de obras <Arrow direction="down" size={18}/>
            </a>
          </div>
        </article>
      ))}
    </section>
  )
}
