import { createClient } from '@supabase/supabase-js'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { ArtistId } from '../data/studio'

const SUPABASE_URL =
  import.meta.env.VITE_SUPABASE_URL || 'https://kcxtujcueayxqwgqvebb.supabase.co'
const SUPABASE_KEY =
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || 'sb_publishable_aRxtS_XUkm46vxTt5C8tQg_aI15jrDu'

let client: SupabaseClient | null = null

export function getSupabase(): SupabaseClient {
  if (!client) {
    client = createClient(SUPABASE_URL, SUPABASE_KEY, {
      auth: {
        persistSession: typeof window !== 'undefined',
        autoRefreshToken: typeof window !== 'undefined',
        detectSessionInUrl: typeof window !== 'undefined',
      },
    })
  }
  return client
}

export type DayHoursConfig = {
  enabled: boolean
  start: number
  end: number
  break_start: number
  break_end: number
}

export type WorkingHoursMap = Record<string, DayHoursConfig>

export type ArtistProfileRow = {
  id: ArtistId
  user_id: string | null
  login_email: string | null
  name: string
  whatsapp: string
  instagram: string
  pix_key: string
  active: boolean
  working_hours: WorkingHoursMap
}

export type StudioSettingsRow = {
  id: number
  studio_name: string
  address: string
  maps_url: string
  google_rating: number
  google_reviews_count: number
  prep_instructions: string
  aftercare_instructions: string
  tpl_quote: string
  tpl_confirm: string
  tpl_reminder: string
  tpl_aftercare: string
}

export type ScheduleBlockRow = {
  id: string
  artist_id: ArtistId
  block_date: string
  start_hour: number
  end_hour: number
  reason: string
  created_at: string
}

export type BookingStatus =
  | 'pendente'
  | 'orcamento'
  | 'aguardando_sinal'
  | 'confirmado'
  | 'concluido'
  | 'cancelado'

export type AppointmentRow = {
  id: string
  booking_code: string
  access_token: string
  preferred_artist_id: ArtistId | null
  assigned_artist_id: ArtistId
  routing_reason: string
  status: BookingStatus
  client_name: string
  client_whatsapp: string
  body_part: string
  size_cm: string
  idea: string
  artwork_id: string | null
  artwork_title: string | null
  reference_urls: string[]
  appointment_date: string
  start_hour: number
  duration_hours: number
  price_cents: number | null
  deposit_cents: number | null
  deposit_paid: boolean
  artist_notes: string
  client_note_from_artist: string
  source: 'site' | 'manual'
  created_at: string
  updated_at: string
}

export type AvailabilityDay = {
  date: string
  jhonatas: number[]
  jeiel: number[]
  any: number[]
}

export type PublicAvailability = {
  today: string
  studio: {
    studio_name: string
    address: string
    maps_url: string
    google_rating: number
    google_reviews_count: number
  }
  artists: Array<{
    id: ArtistId
    name: string
    whatsapp?: string
    instagram: string
    has_whatsapp: boolean
    free_slots: number
  }>
  days: AvailabilityDay[]
}

export type CreatedBookingResponse = {
  booking_code: string
  access_token: string
  assigned_artist_id: ArtistId
  assigned_artist_name: string
  artist_whatsapp: string
  artist_instagram: string
  routing_reason: string
  appointment_date: string
  start_hour: number
}

export type BookingPassData = {
  booking_code: string
  status: BookingStatus
  client_name: string
  body_part: string
  size_cm: string
  idea: string
  artwork_title: string | null
  reference_urls: string[]
  appointment_date: string
  start_hour: number
  duration_hours: number
  price_cents: number | null
  deposit_cents: number | null
  deposit_paid: boolean
  client_note_from_artist: string
  vip_unlocked: boolean
  artist: {
    id: ArtistId
    name: string
    whatsapp: string
    instagram: string
    pix_key: string
  }
  studio: {
    studio_name: string
    address: string
    maps_url: string
    google_rating: number
    google_reviews_count: number
    prep_instructions: string
    aftercare_instructions: string
  }
}

export type PublicChannels = {
  studio: PublicAvailability['studio'] | null
  artists: PublicAvailability['artists']
}

export async function fetchPublicChannels(): Promise<PublicChannels | null> {
  try {
    const { data, error } = await getSupabase()
      .rpc('get_public_channels')
      .abortSignal(AbortSignal.timeout(8000))
    if (error || !Array.isArray(data?.artists)) return null
    return {
      studio: data.studio ?? null,
      artists: data.artists,
    }
  } catch {
    return null
  }
}

export async function fetchPublicAvailability(days = 14): Promise<PublicAvailability | null> {
  try {
    const { data, error } = await getSupabase()
      .rpc('get_public_availability', { p_days: days })
      .abortSignal(AbortSignal.timeout(10000))
    if (error || !Array.isArray(data?.days)) return null
    const valid = data.days.every((day: AvailabilityDay) =>
      typeof day?.date === 'string' && [day.any, day.jhonatas, day.jeiel].every(Array.isArray)
    )
    return valid ? data : null
  } catch {
    return null
  }
}

async function compressImageToWebP(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file)
  const maxSide = 1280
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height))
  const width = Math.max(1, Math.round(bitmap.width * scale))
  const height = Math.max(1, Math.round(bitmap.height * scale))
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')!
  ctx.drawImage(bitmap, 0, 0, width, height)
  bitmap.close()
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      blob => (blob ? resolve(blob) : reject(new Error('Falha ao comprimir imagem.'))),
      'image/webp',
      0.82
    )
  })
}

export async function uploadReferenceFiles(files: File[]): Promise<string[]> {
  const sb = getSupabase()
  const urls: string[] = []
  for (const file of files.slice(0, 3)) {
    const blob = await compressImageToWebP(file)
    const id = crypto.randomUUID()
    const path = `refs/${id}.webp`
    const { error } = await sb.storage.from('booking-references').upload(path, blob, {
      contentType: 'image/webp',
      upsert: false,
    })
    if (error) throw new Error('Não foi possível enviar uma das imagens de referência.')
    const { data } = sb.storage.from('booking-references').getPublicUrl(path)
    urls.push(data.publicUrl)
  }
  return urls
}

export function formatHour(hour: number): string {
  return `${String(hour).padStart(2, '0')}:00`
}

export function formatDateShortBR(iso: string): { weekday: string; dayMonth: string; full: string } {
  const [y, m, d] = iso.split('-').map(Number)
  const date = new Date(y, (m || 1) - 1, d || 1)
  const weekdays = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb']
  const dayMonth = `${String(d).padStart(2, '0')}/${String(m).padStart(2, '0')}`
  return {
    weekday: weekdays[date.getDay()] ?? '',
    dayMonth,
    full: `${dayMonth}/${y}`,
  }
}

export function formatBRL(cents: number | null | undefined): string {
  if (cents === null || cents === undefined || Number.isNaN(cents)) return 'A combinar'
  return (cents / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
}

export function cleanWhatsAppDigits(raw: string): string {
  const digits = raw.replace(/\D/g, '')
  if (!digits) return ''
  if (digits.length === 10 || digits.length === 11) return '55' + digits
  return digits
}

export function buildWhatsAppLink(phone: string | null | undefined, text: string): string {
  const digits = phone ? cleanWhatsAppDigits(phone) : ''
  const base = digits.length >= 12 ? `https://wa.me/${digits}` : 'https://wa.me/'
  return `${base}?text=${encodeURIComponent(text)}`
}

export function vipPassUrl(accessToken: string): string {
  if (typeof window === 'undefined') return `/?sessao=${accessToken}`
  return `${window.location.origin}/?sessao=${accessToken}`
}

export function fillMessageTemplate(
  template: string,
  vars: Record<string, string>
): string {
  return template.replace(/\{(\w+)\}/g, (_, key: string) => vars[key] ?? '')
}

export function downloadSessionICS(pass: BookingPassData) {
  const [y, m, d] = pass.appointment_date.split('-').map(Number)
  const pad = (n: number) => String(n).padStart(2, '0')
  const startStr = `${y}${pad(m)}${pad(d)}T${pad(pass.start_hour)}0000`
  const endHour = Math.min(23, pass.start_hour + Math.max(1, pass.duration_hours))
  const endStr = `${y}${pad(m)}${pad(d)}T${pad(endHour)}0000`
  const ics = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//JJ Tattoo Studio//Sessao//PT-BR',
    'BEGIN:VEVENT',
    `UID:${pass.booking_code}@jjtattoo.studio`,
    `DTSTART;TZID=America/Fortaleza:${startStr}`,
    `DTEND;TZID=America/Fortaleza:${endStr}`,
    `SUMMARY:Sessão JJ Tattoo com ${pass.artist.name} (${pass.booking_code})`,
    `LOCATION:${pass.studio.address}`,
    `DESCRIPTION:Sessão confirmada na ${pass.studio.studio_name}.`,
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n')
  const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `${pass.booking_code}.ics`
  a.click()
  URL.revokeObjectURL(url)
}
