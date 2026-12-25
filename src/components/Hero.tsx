import { useState } from 'react'
import { residents, sessions, studio } from '../data/studio'
import type { Artist } from '../data/studio'
import { cinema } from '../lib/cinema'
import { playArtistWhip } from '../lib/sound'
import { CoverArt } from './CoverArt'
import { Arrow } from './Marks'

export function Hero() {
  const [featured, setFeatured] = useState(sessions[0])
  const switchArtist = (artist: Artist & { session: string }) => {
    if (artist.id !== featured.id) {
      playArtistWhip()
      cinema.setArtist(artist.id)
    }
    setFeatured(artist)
  }
  return (
    <section className="hero" id="inicio" aria-labelledby="cover-title">
      <h1 className="sr-only" id="cover-title">{studio.name} — Estúdio de tatuagem em Alto do Rodrigues, RN</h1>
      {featured && <CoverArt artist={featured}/>}
      <div className="frame cover-controls">
        {sessions.length === 2 ? (
          <div className="residents" role="group" aria-label="Artista em destaque">
            {sessions.map(artist => (
              <button key={artist.id} aria-pressed={featured.id === artist.id} onClick={() => switchArtist(artist)}>
                {artist.name}
                <svg viewBox="0 0 150 12" preserveAspectRatio="none" aria-hidden="true">
                  <path fill="currentColor" d="M1 9Q49 -1 147 2L113 3Q129 3 150 5Q78 3 4 12L8 10Z"/>
                </svg>
              </button>
            ))}
          </div>
        ) : (
          <div className="residents" aria-label="Artistas residentes">
            {residents.map(artist => <a key={artist.id} href={'#'+artist.id}>{artist.name}</a>)}
          </div>
        )}
        <a className="cover-works index" href="#obras">Ver obras<Arrow direction="down" size={19}/></a>
      </div>
    </section>
  )
}
