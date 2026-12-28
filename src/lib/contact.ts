import { artists, contact, residents, studio } from '../data/studio'
import type { Artwork, ArtistId } from '../data/studio'
import { cleanWhatsAppDigits, formatDateShortBR, formatHour } from './supabase'
import type { PublicAvailability } from './supabase'

export type Project = { artist?: ArtistId; artwork?: Artwork }

export type ExtraBrief = {
  clientName?: string
  bodyPart?: string
  sizeCm?: string
  date?: string
  hour?: number | null
  bookingCode?: string
  vipUrl?: string
}

export type ResolvedChannels = {
  whatsapp: string | null
  instagram: string | null
  routedArtistId: ArtistId | null
}

function phoneForArtist(id: ArtistId, live?: PublicAvailability['artists']): string | null {
  const fromDb = live?.find(a => a.id === id)?.whatsapp
  const raw = fromDb !== undefined ? fromDb : artists[id].contact.whatsapp
  const digits = raw ? cleanWhatsAppDigits(raw) : ''
  return digits.length >= 12 ? digits : null
}

function instagramForArtist(id: ArtistId, live?: PublicAvailability['artists']): string | null {
  const fromDb = live?.find(a => a.id === id)?.instagram
  const raw = fromDb !== undefined ? fromDb : artists[id].contact.instagram
  const user = raw?.replace(/^@/, '').trim()
  return user ? 'https://www.instagram.com/' + encodeURIComponent(user) + '/' : null
}

/**
 * Resolve canais respeitando rigorosamente a divisão individual entre Jhonatas e Jeiel.
 * - Com artista escolhido: retorna exclusivamente o WhatsApp e Instagram daquele tatuador.
 * - Sem preferência: escolhe quem tem mais vagas livres (ou empate 50/50) entre os que possuem WhatsApp.
 */
export function channels(
  id?: ArtistId,
  liveArtists?: PublicAvailability['artists'],
  tieBreak: 0 | 1 = 0
): ResolvedChannels {
  if (id) {
    const phone = phoneForArtist(id, liveArtists)
    return {
      whatsapp: phone ? 'https://wa.me/' + phone : null,
      instagram: instagramForArtist(id, liveArtists),
      routedArtistId: id,
    }
  }

  if (liveArtists && liveArtists.length > 0) {
    const candidates = residents
      .map(r => {
        const live = liveArtists.find(a => a.id === r.id)
        const phone = phoneForArtist(r.id, liveArtists)
        return { id: r.id, phone, freeSlots: live?.free_slots ?? 0 }
      })
      .filter((c): c is { id: ArtistId; phone: string; freeSlots: number } => !!c.phone)

    if (candidates.length === 1) {
      return {
        whatsapp: 'https://wa.me/' + candidates[0].phone,
        instagram: null,
        routedArtistId: candidates[0].id,
      }
    }
    if (candidates.length >= 2) {
      const [first, second] = candidates
      const winner =
        first.freeSlots > second.freeSlots
          ? first
          : second.freeSlots > first.freeSlots
            ? second
            : candidates[tieBreak]
      return {
        whatsapp: 'https://wa.me/' + winner.phone,
        instagram: null,
        routedArtistId: winner.id,
      }
    }
  }

  const fallbackPhone = contact.whatsapp ? cleanWhatsAppDigits(contact.whatsapp) : ''
  const fallbackUser = contact.instagram?.replace(/^@/, '').trim()
  return {
    whatsapp: fallbackPhone.length >= 12 ? 'https://wa.me/' + fallbackPhone : null,
    instagram: fallbackUser ? 'https://www.instagram.com/' + encodeURIComponent(fallbackUser) + '/' : null,
    routedArtistId: null,
  }
}

export function messageFor({ artist, artwork }: Project, idea: string, extra?: ExtraBrief) {
  const dateLabel = extra?.date ? formatDateShortBR(extra.date).full : null
  const hourLabel = extra?.hour !== null && extra?.hour !== undefined ? formatHour(extra.hour) : null
  return [
    studio.booking.greeting,
    extra?.bookingCode && `Protocolo: ${extra.bookingCode}`,
    extra?.clientName?.trim() && `Nome: ${extra.clientName.trim()}.`,
    artist && `Artista de preferência: ${artists[artist].name}.`,
    dateLabel && hourLabel && `Data e horário solicitados: ${dateLabel} às ${hourLabel}.`,
    artwork && `Referência da galeria: “${artwork.title}” (${artwork.technique}).`,
    (extra?.bodyPart || extra?.sizeCm) &&
      `Local / tamanho: ${[extra.bodyPart, extra.sizeCm].filter(Boolean).join(' · ')}.`,
    idea.trim(),
    extra?.vipUrl && `Ficha & Passe da sessão: ${extra.vipUrl}`,
  ].filter(Boolean).join('\n')
}
