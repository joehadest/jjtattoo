import type { BookingStatus } from './supabase'

export const STATUS_OPTIONS: { value: BookingStatus; label: string }[] = [
  { value: 'pendente', label: 'Novo pedido' },
  { value: 'orcamento', label: 'Orçamento enviado' },
  { value: 'aguardando_sinal', label: 'Aguardando sinal' },
  { value: 'confirmado', label: 'Confirmado' },
  { value: 'concluido', label: 'Concluído' },
  { value: 'cancelado', label: 'Cancelado' },
]

export function todayISO() {
  const d = new Date()
  return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-')
}

export function parseReaisToCents(raw: string): number | null {
  const value = raw.trim()
  if (!/^(?:\d{1,3}(?:\.\d{3})+|\d+)(?:,\d{1,2})?$/.test(value) && !/^\d+\.\d{1,2}$/.test(value)) return null
  const amount = /^\d+\.\d{1,2}$/.test(value) ? value : value.replace(/\./g, '').replace(',', '.')
  const cents = Math.round(Number(amount) * 100)
  return Number.isSafeInteger(cents) ? cents : null
}
