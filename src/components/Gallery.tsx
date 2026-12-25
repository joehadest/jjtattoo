import { useLayoutEffect } from 'react'
import type { CSSProperties, MouseEvent } from 'react'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { artists, artworks, residents, studio } from '../data/studio'
import type { ArtistFilter, Artwork } from '../data/studio'
import { cinema } from '../lib/cinema'
import { playPaperTouch, playWatchDetent } from '../lib/sound'
import { Cross, Star } from './Marks'
import { Photo } from './Photo'

export function worksFor(filter: ArtistFilter) {
  return artworks.filter(work => filter === 'todos' || (work.artist ?? work.selection) === filter)
}
const filters = [{ id: 'todos', name: 'Todos' } as const, ...residents]
const ratios: Record<string, number> = {
  dueto: 1.02, heisenberg: .85, sombra: .81, metamorfose: .575,
  asas: 1.18, hannya: .59, sigilo: .62,
}
// Each unit is one percent of the width of the full collection. Reserving all
// rows upfront keeps the layout stable while the photographs are still loading.
function layout(list: Artwork[], compact: boolean) {
  const lanes = compact ? [1,13] : [1,10,3]
  const widths = compact ? [48,48] : [31,27,33]
  return list.map(({id}, i) => {
    const lane = i < lanes.length ? i : lanes.indexOf(Math.min(...lanes))
    const start = lanes[lane]
    const ratio = ratios[id] ?? .65
    const height = Math.round(widths[lane]/ratio)
    lanes[lane] += height + (compact ? 18 : 8)
    return { gridColumn: lane+1, gridRow: start+' / span '+height }
  })
}
type Props = {
  filter: ArtistFilter
  choose: (id: ArtistFilter) => void
  inspect: (work: Artwork) => void
}

export function Gallery({ filter, choose, inspect }: Props) {
  const list = worksFor(filter)
  const desktop = layout(list, false)
  const mobile = layout(list, true)
  const selection = filter !== 'todos' && list.some(work => !work.artist)

  useLayoutEffect(() => {
    // Recalculate positions before the browser starts following the artist link.
    ScrollTrigger.refresh()
  }, [filter])

  const openWork = (e: MouseEvent<HTMLButtonElement>, work: Artwork) => {
    const frame = e.currentTarget.querySelector('.work-image')
    if (frame) {
      const r = frame.getBoundingClientRect()
      cinema.flipOrigin = {
        id: work.id,
        rect: { left: r.left, top: r.top, width: r.width, height: r.height },
      }
    }
    playPaperTouch()
    inspect(work)
  }

  return (
    <section className="gallery frame" id="obras" aria-labelledby="gallery-heading">
      <div className="section-line">
        <span className="eyebrow flex items-center"><Star/>Portfólio</span>
        <span className="index">02 / 04</span>
      </div>
      <div className="gallery-head">
        <h2 id="gallery-heading" data-reveal>{studio.worksTitle.start} <em>{studio.worksTitle.emphasis}</em></h2>
        <div role="group" aria-label="Filtrar por artista" className="filters">
          {filters.map(({id,name}, idx) => (
            <button type="button" key={id} aria-pressed={filter === id}
              onClick={() => { playWatchDetent(idx); choose(id) }}>{name}</button>
          ))}
        </div>
      </div>
      <div className="selection-note" role="status">
        <span className="sr-only">{list.length} obras. </span>
        {selection && <>Referências de estilo para projetos com {artists[filter].name}.</>}
      </div>
      <div className="collection" key={filter}>
        {list.map((work, i) => (
          <button className="work" type="button" key={work.id} aria-labelledby={'legenda-'+work.id}
            data-art={work.id} data-lane={desktop[i].gridColumn} style={{
              '--column': desktop[i].gridColumn, '--row': desktop[i].gridRow,
              '--small-column': mobile[i].gridColumn, '--small-row': mobile[i].gridRow,
            } as CSSProperties} aria-haspopup="dialog" onClick={e => openWork(e, work)}>
            <div className="work-image">
              <Photo file={work.id} alt={work.alt} displaySize="(max-width: 760px) 43vw, 29vw"/>
              <span className="work-glaze" aria-hidden="true"/>
              <span className="expand"><Cross/></span>
            </div>
            <div className="work-label" id={'legenda-'+work.id}>
              <span><span className="sr-only">Ampliar </span>{work.title}</span>
              <span className="index">{filter === 'todos' && work.artist ? artists[work.artist].name : work.technique}</span>
            </div>
          </button>
        ))}
      </div>
      {!list.length && <p className="body-copy">Ainda não há obras nesta seleção.</p>}
    </section>
  )
}
