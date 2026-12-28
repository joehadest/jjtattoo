import { useState } from 'react'
import type { PointerEvent } from 'react'
import { features, location, studio } from '../data/studio'
import type { PublicAvailability } from '../lib/supabase'
import { Arrow, Star } from './Marks'

/** Gravura em perspectiva viva com 3 planos focais. */
function Portal() {
  return (
    <svg className="portal" viewBox="0 0 620 380" fill="none" aria-hidden="true">
      <defs>
        <pattern id="hatch" width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(39)">
          <path d="M0 0v4" stroke="currentColor" strokeWidth=".9"/>
        </pattern>
        <linearGradient id="fade-portal" x1="0" x2="0" y1="0" y2="1">
          <stop stopColor="#F3EFE8" stopOpacity=".12"/>
          <stop offset="1" stopColor="#F3EFE8" stopOpacity=".01"/>
        </linearGradient>
      </defs>
      <g className="portal-grid" stroke="currentColor" opacity=".46" strokeWidth=".8">
        <path d="M32 331h556M310 13v354M35 231h550" strokeDasharray="3 6"/>
        <path className="portal-ray" d="M72 362 310 190l238 172M155 353l155-163 155 163M221 359l89-169 89 169"/>
        <path className="portal-ray" d="M48 302h524m-480-21h436m-375-17h278M110 318h407"/>
        <ellipse className="portal-ring" cx="310" cy="302" rx="170" ry="29"/>
        <ellipse className="portal-ring" cx="310" cy="302" rx="112" ry="19"/>
        <ellipse className="portal-ring" cx="310" cy="302" rx="86" ry="14"/>
        <path className="portal-ray" d="M181 72h258m-310 66h362M193 52v279M427 52v279"/>
      </g>
      <g className="portal-arch" stroke="currentColor" fill="#0C0B0A" strokeWidth="1.15">
        <path d="M193 302V159a117 117 0 0 1 234 0v143l-34-10V159a83 83 0 0 0-166 0v133z"/>
        <path d="M201 300V159a109 109 0 0 1 218 0v141M219 294V159a91 91 0 0 1 182 0v135" opacity=".55"/>
        <path d="M227 292V159a83 83 0 0 1 166 0v133l-22-7V161a61 61 0 0 0-122 0v124Z" fill="url(#hatch)" opacity=".75"/>
        <path d="M249 285V161a61 61 0 0 1 122 0v124z" fill="url(#fade-portal)"/>
        <path d="M249 285V161a61 61 0 0 1 122 0v124M258 281V161a52 52 0 0 1 104 0v120" opacity=".6"/>
      </g>
      <g className="portal-beacon" stroke="#c93b2b">
        <circle className="beacon-orbit" r="34" cx="310" cy="209" opacity=".63"/>
        <circle className="beacon-ticks" r="27" cx="310" cy="209" strokeDasharray=".9 3.8"/>
        <path d="M310 149v140M262 209h96M286 290h48"/>
        <path className="beacon-star" d="M310 186c1 19 4 22 22 23-18 2-21 4-22 23-1-19-4-21-22-23 18-1 21-4 22-23" fill="#c93b2b"/>
      </g>
      <path d="M46 57h18m-9-9v18m500-9h18m-9-9v18M46 331h18m-9-9v18m500-9h18m-9-9v18" stroke="currentColor"/>
    </svg>
  )
}

function LocationMedia({ url, query }: { url: string; query: string }) {
  const [view, setView] = useState(0)
  const photo = location.studio3DPhotos[view-1]
  return (
    <div className="location-media">
      {view === 0 ? (
        <iframe title="Mapa do estúdio" loading="lazy" allowFullScreen
          src={`https://maps.google.com/maps?q=${encodeURIComponent(query)}&z=16&output=embed`}/>
      ) : (
        <div className="tour-photo" tabIndex={0} data-lenis-prevent data-type={photo.type}>
          <img src={photo.src} alt={photo.alt} loading="lazy" />
        </div>
      )}
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
        <button aria-pressed={view===0} onClick={() => setView(0)}>Mapa</button>
        {location.studio3DPhotos.map((item,i) =>
          <button key={item.src} aria-pressed={view===i+1} onClick={() => setView(i+1)}>
            {item.type === 'panorama' ? '360°' : 'Foto'} {i+1}
          </button>)}
        <a target="_blank" rel="noopener noreferrer" href={url} className="text-link">Traçar rota <Arrow size={15}/></a>
      </div>
    </div>
  )
}

function trackPortal(e: PointerEvent<HTMLElement>) {
  const el = e.currentTarget
  const r = el.getBoundingClientRect()
  const nx = ((e.clientX - r.left) / r.width) * 2 - 1
  const ny = ((e.clientY - r.top) / r.height) * 2 - 1
  el.style.setProperty('--portal-x', nx.toFixed(3))
  el.style.setProperty('--portal-y', ny.toFixed(3))
}

function resetPortal(e: PointerEvent<HTMLElement>) {
  e.currentTarget.style.setProperty('--portal-x', '0')
  e.currentTarget.style.setProperty('--portal-y', '0')
}

export function Space({
  book,
  liveStudio,
}: {
  book: () => void
  liveStudio?: PublicAvailability['studio'] | null
}) {
  const { lat, lng } = location.coordinates
  const address = liveStudio?.address || location.address
  const query = lat !== null && lng !== null ? `${lat},${lng}` : address
  const active = features.enableLocationAnd3DTour && !!query
  const maps = liveStudio?.maps_url || location.googleMapsUrl || `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query ?? '')}`
  const rating = liveStudio?.google_rating
    ? {
        score: Number(liveStudio.google_rating).toFixed(1).replace('.', ','),
        count: liveStudio.google_reviews_count,
      }
    : location.rating
  return (
    <section id="estudio" className="space frame" aria-labelledby="space-heading">
      <div className="section-line">
        <span className="eyebrow flex items-center"><Star/>Estúdio</span>
        <span className="index">04 / 04</span>
      </div>
      <div className="space-grid">
        <div data-reveal>
          <h2 id="space-heading">{studio.space.title}</h2>
          {rating && (
            <a
              href={maps}
              target="_blank"
              rel="noopener noreferrer"
              className="google-rating"
            >
              <span className="rating-score">{rating.score}</span>
              <span className="rating-stars" aria-hidden="true">★★★★★</span>
              <span className="index">{rating.count} avaliações no Google</span>
              <Arrow size={14}/>
            </a>
          )}
          <p className="body-copy">{active ? address ?? 'Atendimento com hora marcada.' : studio.space.detail}</p>
          {address && (
            <p className="studio-address index">{address}</p>
          )}
          <div className="space-actions flex flex-wrap items-center gap-7">
            <button className="text-link" onClick={book}>Agendar uma sessão <Arrow size={17}/></button>
            {(liveStudio?.maps_url || location.googleMapsUrl) && (
              <a
                href={maps}
                target="_blank"
                rel="noopener noreferrer"
                className="map-pill index"
              >
                Traçar rota no Maps <Arrow size={15}/>
              </a>
            )}
          </div>
        </div>
        {active ? <LocationMedia query={query} url={maps}/> : (
          <figure className="future" data-reveal onPointerMove={trackPortal} onPointerLeave={resetPortal}>
            <Portal />
            <figcaption className="index">{studio.space.next}</figcaption>
          </figure>
        )}
      </div>
    </section>
  )
}
