import { artists, contact, studio } from '../data/studio'
import type { Artwork, ArtistId } from '../data/studio'
import { formatDateShortBR, formatHour } from './supabase'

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

export function channels(id?: ArtistId) {
  const override = id ? artists[id].contact : null
  const phone = (override?.whatsapp || contact.whatsapp)?.replace(/\D/g,'')
  const user = (override?.instagram || contact.instagram)?.replace(/^@/,'').trim()
  return {
    whatsapp: phone ? 'https://wa.me/' + phone : null,
    instagram: user ? 'https://www.instagram.com/' + encodeURIComponent(user) + '/' : null,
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
