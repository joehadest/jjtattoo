import { useMemo, useState } from 'react'
import { ArrowUpRight, CalendarCheck2, Check, ChevronRight, CircleDollarSign, Inbox, ListFilter, Search, SearchX, X } from 'lucide-react'
import type { ArtistId } from '../data/studio'
import type { AppointmentRow, ArtistProfileRow, BookingStatus } from '../lib/supabase'
import { formatBRL, formatDateShortBR, formatHour } from '../lib/supabase'
import { STATUS_OPTIONS, todayISO } from '../lib/panel'
import { ArtistAvatar } from './PanelLogin'

type Props = {
  appointments: AppointmentRow[]
  artistsMap: Record<ArtistId, ArtistProfileRow | undefined>
  me: ArtistId
  onOpen: (code: string) => void
}

const shortcuts = [
  { value: 'pendente', label: 'Novos pedidos', icon: Inbox },
  { value: 'valores', label: 'Orçamentos e sinais', icon: CircleDollarSign },
  { value: 'confirmado', label: 'Confirmados', icon: CalendarCheck2 },
] as const

type Filter = BookingStatus | 'valores' | 'todos'
const matches = (a: AppointmentRow, status: Filter) => status === 'valores'
  ? a.status === 'orcamento' || a.status === 'aguardando_sinal'
  : status === 'todos' || a.status === status
const normalize = (s: string) => s.toLowerCase().normalize('NFD').replace(/\p{M}|[^\p{L}\d]/gu, '')

function priority(a: AppointmentRow, today: string) {
  if (a.status === 'concluido' || a.status === 'cancelado') return 3
  if (a.appointment_date < today) return 2
  return a.status === 'pendente' ? 0 : 1
}

export default function PanelBookings({ appointments, artistsMap, me, onOpen }: Props) {
  const [mine, setMine] = useState(true)
  const [filter, setFilter] = useState<Filter>('todos')
  const [query, setQuery] = useState('')
  const [limit, setLimit] = useState(20)
  const scoped = useMemo(() => mine ? appointments.filter(a => a.assigned_artist_id === me) : appointments, [appointments, me, mine])
  const today = todayISO()
  const results = useMemo(() => {
    const term = normalize(query)
    return scoped.filter(a => matches(a, filter) && (!term ||
      [a.client_name, a.booking_code, a.client_whatsapp, a.idea].some(value => value && normalize(value).includes(term))
    )).sort((a, b) => {
      const rank = priority(a, today)
      const date = a.appointment_date.localeCompare(b.appointment_date) || a.start_hour - b.start_hour
      return rank - priority(b, today) || (rank >= 2 ? -date : date)
    })
  }, [query, filter, scoped, today])

  const filtered = filter !== 'todos' || Boolean(query.trim())
  const reset = () => { setQuery(''); setFilter('todos'); setLimit(20) }

  return (
    <section aria-label="Lista de pedidos" className="order-view">
      <div className="panel-segment order-scope" role="group" aria-label="Mostrar pedidos de">
        <button aria-pressed={mine} onClick={() => { setMine(true); setLimit(20) }}>Meus pedidos</button>
        <button aria-pressed={!mine} onClick={() => { setMine(false); setLimit(20) }}>Todo o estúdio</button>
      </div>
      <div className="panel-stats">
        {shortcuts.map(({ value, label, icon: Icon }) => (
          <button key={value} data-status={value} className="stat-card" aria-pressed={filter === value}
            onClick={() => { setLimit(20); setFilter(filter === value ? 'todos' : value) }}>
            <span className="stat-icon"><Icon size={21}/></span>
            <span className="stat-label">{label}</span>
            <strong>{scoped.filter(a => matches(a, value)).length}</strong>
            {filter === value ? <Check size={18} /> : <ArrowUpRight size={18} />}
          </button>
        ))}
      </div>
      <div className="panel-list">
        <div className="panel-toolbar">
          <label className="order-search">
            <Search size={18}/>
            <input type="search" placeholder="Cliente, WhatsApp ou código" aria-label="Buscar cliente, WhatsApp ou código" value={query}
              onChange={e => { setQuery(e.target.value); setLimit(20) }} />
          </label>
          <label className="order-filter">
            <ListFilter size={17}/>
            <select value={filter} aria-label="Filtrar por status"
              onChange={e => { setFilter(e.target.value as Filter); setLimit(20) }}>
              <option value="todos">Todos os status</option>
              <option value="valores">Orçamentos e sinais</option>
              {STATUS_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
          </label>
          {filtered && <button className="order-reset" onClick={reset}><X size={16} /> Limpar filtros</button>}
          <span className="order-total" role="status">{results.length} {results.length === 1 ? 'pedido' : 'pedidos'}</span>
        </div>
        {results.length === 0 ? (
          <div className="panel-empty">
            {filtered ? <SearchX size={32}/> : <Inbox size={32}/>}
            <h2>{filtered ? 'Nenhum resultado' : 'Nenhum pedido por aqui'}</h2>
            <p className="panel-hint">{filtered ? 'Confira a busca ou limpe os filtros para ver os outros pedidos.' :
              'Os pedidos do site aparecerão aqui. Para marcar uma sessão por conta própria, use Novo agendamento.'}</p>
          </div>
        ) : (
          <>
            <div className="order-grid order-headers" aria-hidden="true">
              <span>Cliente</span><span>Sessão</span><span>Tatuador</span><span>Status</span><span>Valor</span>
            </div>
            <ul>
              {results.slice(0, limit).map(a => {
                const date = formatDateShortBR(a.appointment_date)
                return (
                  <li key={a.id} className="panel-card">
                    <button className="order-grid" onClick={() => onOpen(a.booking_code)} aria-haspopup="dialog">
                      <span className="order-person">
                        <strong>{a.client_name}</strong>
                        <small>{a.booking_code}</small>
                      </span>
                      <span className="order-when">
                        {a.appointment_date === today ? 'Hoje' : date.weekday + ', ' + (a.appointment_date.slice(0,4) === today.slice(0,4) ? date.dayMonth : date.full)}
                        <small>{formatHour(a.start_hour)} – {formatHour(a.start_hour + a.duration_hours)}</small>
                      </span>
                      <span className="order-artist"><ArtistAvatar id={a.assigned_artist_id}/>{artistsMap[a.assigned_artist_id]?.name ?? a.assigned_artist_id}</span>
                      <span className="order-status" data-status={a.status}>{STATUS_OPTIONS.find(o => o.value === a.status)?.label}</span>
                      <span className="order-price">{formatBRL(a.price_cents)}</span>
                      <ChevronRight className="order-open" size={19} />
                    </button>
                  </li>
                )
              })}
            </ul>
            {limit < results.length && <button className="panel-btn order-more" onClick={() => setLimit(limit + 20)}>Mostrar mais pedidos</button>}
          </>
        )}
      </div>
    </section>
  )
}
