import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import type { ArtistId } from '../data/studio'
import {
  disableCurrentDevicePush,
  enableDevicePush,
  getActiveBrowserSubscription,
  isIOSOutsidePWA,
  isPushSupported,
  triggerTestPush,
  triggerTransferPush,
} from '../lib/push'
import type { PushSubscriptionRow } from '../lib/push'
import { playBookingBell } from '../lib/sound'
import {
  buildWhatsAppLink,
  cleanWhatsAppDigits,
  fillMessageTemplate,
  formatBRL,
  formatDateShortBR,
  formatHour,
  getSupabase,
  vipPassUrl,
} from '../lib/supabase'
import type {
  AppointmentRow,
  ArtistProfileRow,
  BookingStatus,
  ScheduleBlockRow,
  StudioSettingsRow,
  WorkingHoursMap,
} from '../lib/supabase'
import { Arrow, Star, Wordmark } from './Marks'

const WEEKDAYS = [
  { key: '1', label: 'Segunda-feira' },
  { key: '2', label: 'Terça-feira' },
  { key: '3', label: 'Quarta-feira' },
  { key: '4', label: 'Quinta-feira' },
  { key: '5', label: 'Sexta-feira' },
  { key: '6', label: 'Sábado' },
  { key: '0', label: 'Domingo' },
]

const STATUS_OPTIONS: { value: BookingStatus; label: string }[] = [
  { value: 'pendente', label: 'Pendente (Novo)' },
  { value: 'orcamento', label: 'Orçamento enviado' },
  { value: 'aguardando_sinal', label: 'Aguardando sinal' },
  { value: 'confirmado', label: 'Confirmado (Passe VIP)' },
  { value: 'concluido', label: 'Concluído' },
  { value: 'cancelado', label: 'Cancelado' },
]

const HOURS = Array.from({ length: 16 }, (_, i) => i + 7) // 07:00 .. 22:00

function todayISO() {
  const d = new Date()
  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, '0'),
    String(d.getDate()).padStart(2, '0'),
  ].join('-')
}

function parseReaisToCents(raw: string): number | null {
  const trimmed = raw.trim()
  if (!trimmed) return null
  const normalized = trimmed.replace(/\./g, '').replace(',', '.')
  const num = Number(normalized)
  return Number.isFinite(num) && num >= 0 ? Math.round(num * 100) : null
}

function centsToInput(cents: number | null): string {
  if (cents === null || cents === undefined) return ''
  return (cents / 100).toFixed(2).replace('.', ',')
}

function AppointmentCard({
  item,
  artistsMap,
  settings,
  onSaved,
}: {
  item: AppointmentRow
  artistsMap: Record<ArtistId, ArtistProfileRow | undefined>
  settings: StudioSettingsRow | null
  onSaved: () => void
}) {
  const [expanded, setExpanded] = useState(item.status === 'pendente')
  const [status, setStatus] = useState<BookingStatus>(item.status)
  const [assigned, setAssigned] = useState<ArtistId>(item.assigned_artist_id)
  const [date, setDate] = useState(item.appointment_date)
  const [hour, setHour] = useState(item.start_hour)
  const [duration, setDuration] = useState(item.duration_hours)
  const [priceStr, setPriceStr] = useState(() => centsToInput(item.price_cents))
  const [depositStr, setDepositStr] = useState(() => centsToInput(item.deposit_cents))
  const [depositPaid, setDepositPaid] = useState(item.deposit_paid)
  const [clientNote, setClientNote] = useState(item.client_note_from_artist)
  const [internalNotes, setInternalNotes] = useState(item.artist_notes)
  const [saving, setSaving] = useState(false)
  const [feedback, setFeedback] = useState('')

  useEffect(() => {
    setStatus(item.status)
    setAssigned(item.assigned_artist_id)
    setDate(item.appointment_date)
    setHour(item.start_hour)
    setDuration(item.duration_hours)
    setPriceStr(centsToInput(item.price_cents))
    setDepositStr(centsToInput(item.deposit_cents))
    setDepositPaid(item.deposit_paid)
    setClientNote(item.client_note_from_artist)
    setInternalNotes(item.artist_notes)
  }, [item])

  const assignedProfile = artistsMap[assigned]
  const fmt = formatDateShortBR(date)
  const passLink = vipPassUrl(item.access_token)
  const priceCents = parseReaisToCents(priceStr)
  const depositCents = parseReaisToCents(depositStr)

  const templateVars = {
    cliente: item.client_name,
    artista: assignedProfile?.name ?? assigned,
    codigo: item.booking_code,
    data: fmt.full,
    hora: formatHour(hour),
    valor: formatBRL(priceCents),
    sinal: formatBRL(depositCents),
    pix: assignedProfile?.pix_key || '(informar Pix)',
    link_vip: passLink,
  }

  const savePatch = async (overrideStatus?: BookingStatus) => {
    setSaving(true)
    setFeedback('')
    const nextStatus = overrideStatus ?? status
    const transferred = assigned !== item.assigned_artist_id
    const sb = getSupabase()
    const { error } = await sb
      .from('appointments')
      .update({
        status: nextStatus,
        assigned_artist_id: assigned,
        appointment_date: date,
        start_hour: hour,
        duration_hours: duration,
        price_cents: priceCents,
        deposit_cents: depositCents,
        deposit_paid: depositPaid,
        client_note_from_artist: clientNote,
        artist_notes: internalNotes,
      })
      .eq('id', item.id)
    setSaving(false)
    if (error) {
      setFeedback('Erro: ' + error.message)
      return
    }
    if (overrideStatus) setStatus(overrideStatus)
    if (transferred) {
      void triggerTransferPush(item.id)
      setFeedback('Salvo e notificado ✓')
    } else {
      setFeedback('Salvo ✓')
    }
    onSaved()
    window.setTimeout(() => setFeedback(''), 2200)
  }

  const removeBooking = async () => {
    if (!window.confirm(`Excluir permanentemente o agendamento ${item.booking_code} de ${item.client_name}?`)) {
      return
    }
    const sb = getSupabase()
    await sb.from('appointments').delete().eq('id', item.id)
    onSaved()
  }

  const openWhatsAppTemplate = (tpl: string | undefined, autoStatus?: BookingStatus) => {
    if (autoStatus && autoStatus !== status) {
      void savePatch(autoStatus)
    }
    const msg = fillMessageTemplate(
      tpl || 'Olá, {cliente}! Aqui é {artista} da JJ Tattoo ({codigo}). Veja sua ficha: {link_vip}',
      templateVars
    )
    window.open(buildWhatsAppLink(item.client_whatsapp, msg), '_blank', 'noopener,noreferrer')
  }

  return (
    <article className="panel-card" data-status={status}>
      <div className="panel-card-head" onClick={() => setExpanded(!expanded)}>
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className={`status-badge status-${status} index`}>
              {STATUS_OPTIONS.find(s => s.value === status)?.label ?? status}
            </span>
            <span className="index">{item.booking_code}</span>
            <span className="index">· {assignedProfile?.name ?? assigned}</span>
            {item.routing_reason !== 'escolha_cliente' && item.routing_reason !== 'manual_painel' && (
              <span className="routing-tag index">Auto</span>
            )}
          </div>
          <h3>{item.client_name}</h3>
          <p className="panel-sub index">
            {fmt.full} ({fmt.weekday}) · {formatHour(hour)} às {formatHour(hour + duration)} ({duration}h)
            {item.body_part ? ` · ${item.body_part}` : ''}
            {item.size_cm ? ` · ${item.size_cm}` : ''}
          </p>
        </div>
        <button
          type="button"
          className="panel-toggle index"
          aria-expanded={expanded}
          onClick={e => { e.stopPropagation(); setExpanded(!expanded) }}
        >
          {expanded ? 'Recolher' : 'Manipular'}
        </button>
      </div>

      {expanded && (
        <div className="panel-card-body">
          {(item.idea || item.artwork_title) && (
            <div className="panel-brief">
              {item.artwork_title && <p className="index">Referência da galeria: {item.artwork_title}</p>}
              {item.idea && <p>{item.idea}</p>}
            </div>
          )}

          {item.reference_urls?.length > 0 && (
            <div className="ref-thumbs my-3">
              {item.reference_urls.map((url, idx) => (
                <a key={url} href={url} target="_blank" rel="noopener noreferrer" className="ref-thumb">
                  <img src={url} alt={`Referência ${idx + 1}`} />
                </a>
              ))}
            </div>
          )}

          <div className="panel-form-grid">
            <div>
              <label className="index block">Status</label>
              <select value={status} onChange={e => setStatus(e.target.value as BookingStatus)}>
                {STATUS_OPTIONS.map(opt => (
                  <option key={opt.value} value={opt.value}>{opt.label}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="index block">Tatuador responsável</label>
              <select value={assigned} onChange={e => setAssigned(e.target.value as ArtistId)}>
                <option value="jhonatas">Jhonatas</option>
                <option value="jeiel">Jeiel</option>
              </select>
            </div>

            <div>
              <label className="index block">Data da sessão</label>
              <input type="date" value={date} onChange={e => setDate(e.target.value)} />
            </div>

            <div>
              <label className="index block">Início (hora)</label>
              <select value={hour} onChange={e => setHour(Number(e.target.value))}>
                {Array.from({ length: 24 }, (_, h) => (
                  <option key={h} value={h}>{formatHour(h)}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="index block">Duração (trava agenda)</label>
              <select value={duration} onChange={e => setDuration(Number(e.target.value))}>
                {Array.from({ length: 12 }, (_, i) => i + 1).map(d => (
                  <option key={d} value={d}>{d} {d === 1 ? 'hora' : 'horas'}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="index block">Valor total (R$)</label>
              <input
                type="text"
                placeholder="Ex: 450,00"
                value={priceStr}
                onChange={e => setPriceStr(e.target.value)}
              />
            </div>

            <div>
              <label className="index block">Valor do sinal (R$)</label>
              <input
                type="text"
                placeholder="Ex: 100,00"
                value={depositStr}
                onChange={e => setDepositStr(e.target.value)}
              />
            </div>

            <div className="panel-check-wrap">
              <label className="panel-checkbox index">
                <input
                  type="checkbox"
                  checked={depositPaid}
                  onChange={e => setDepositPaid(e.target.checked)}
                />
                <span>Sinal pago ✓</span>
              </label>
            </div>
          </div>

          <div className="panel-notes-grid">
            <div>
              <label className="index block">Orientação visível no Passe VIP do cliente</label>
              <input
                type="text"
                placeholder="Ex: Trazer documento e vir com camiseta leve…"
                value={clientNote}
                onChange={e => setClientNote(e.target.value)}
              />
            </div>
            <div>
              <label className="index block">Anotações internas (só tatuadores veem)</label>
              <input
                type="text"
                placeholder="Ex: Agulha 3RL + 7MG, pele clara…"
                value={internalNotes}
                onChange={e => setInternalNotes(e.target.value)}
              />
            </div>
          </div>

          <div className="panel-wa-bar">
            <span className="index">Disparar no WhatsApp ({item.client_whatsapp}):</span>
            <div className="panel-wa-buttons">
              <button
                type="button"
                className="wa-chip index"
                onClick={() => openWhatsAppTemplate(settings?.tpl_quote, 'aguardando_sinal')}
              >
                1. Orçamento + Pix
              </button>
              <button
                type="button"
                className="wa-chip wa-chip-confirm index"
                onClick={() => openWhatsAppTemplate(settings?.tpl_confirm, 'confirmado')}
              >
                2. Confirmar + Liberar VIP
              </button>
              <button
                type="button"
                className="wa-chip index"
                onClick={() => openWhatsAppTemplate(settings?.tpl_reminder)}
              >
                3. Lembrete 24h
              </button>
              <button
                type="button"
                className="wa-chip index"
                onClick={() => openWhatsAppTemplate(settings?.tpl_aftercare, 'concluido')}
              >
                4. Pós-Tattoo
              </button>
            </div>
          </div>

          <div className="panel-card-actions">
            <div className="flex flex-wrap items-center gap-4">
              <button
                type="button"
                className="button primary panel-save-btn"
                disabled={saving}
                onClick={() => void savePatch()}
              >
                {saving ? 'Salvando…' : 'Salvar alterações'}
              </button>
              {feedback && <span className="index text-emerald-400">{feedback}</span>}
            </div>

            <div className="flex flex-wrap items-center gap-4">
              <a href={passLink} target="_blank" rel="noopener noreferrer" className="text-link">
                Ver Passe VIP <Arrow size={14}/>
              </a>
              <button type="button" className="panel-danger index" onClick={() => void removeBooking()}>
                Excluir
              </button>
            </div>
          </div>
        </div>
      )}
    </article>
  )
}

export default function ArtistPanel({ close }: { close: () => void }) {
  const [sessionEmail, setSessionEmail] = useState<string | null>(null)
  const [authChecking, setAuthChecking] = useState(true)
  const [emailInput, setEmailInput] = useState('jhonatas@jjtattoo.com.br')
  const [passwordInput, setPasswordInput] = useState('')
  const [authError, setAuthError] = useState('')
  const [signingIn, setSigningIn] = useState(false)

  const [myArtistId, setMyArtistId] = useState<ArtistId>('jhonatas')
  const [tab, setTab] = useState<'bookings' | 'schedule' | 'profile' | 'studio'>('bookings')
  const [scope, setScope] = useState<'mine' | 'all'>(() => {
    if (typeof window === 'undefined') return 'mine'
    return new URLSearchParams(window.location.search).get('pedido') ? 'all' : 'mine'
  })
  const [statusFilter, setStatusFilter] = useState<'todos' | BookingStatus>('todos')
  const [search, setSearch] = useState(() => {
    if (typeof window === 'undefined') return ''
    return new URLSearchParams(window.location.search).get('pedido') ?? ''
  })

  const [artistsList, setArtistsList] = useState<ArtistProfileRow[]>([])
  const [settings, setSettings] = useState<StudioSettingsRow | null>(null)
  const [appointments, setAppointments] = useState<AppointmentRow[]>([])
  const [blocks, setBlocks] = useState<ScheduleBlockRow[]>([])
  const [pushSubs, setPushSubs] = useState<PushSubscriptionRow[]>([])
  const [currentEndpoint, setCurrentEndpoint] = useState<string | null>(null)
  const [notifyAllStudio, setNotifyAllStudio] = useState(false)
  const [pushBusy, setPushBusy] = useState(false)
  const [pushFeedback, setPushFeedback] = useState('')
  const [pushError, setPushError] = useState('')
  const [liveAlert, setLiveAlert] = useState<{
    code: string
    client: string
    artist: string
    date: string
    hour: number
  } | null>(null)
  const [dataLoaded, setDataLoaded] = useState(false)
  const realtimePrefsRef = useRef({ myArtistId: 'jhonatas' as ArtistId, notifyAllStudio: false })
  realtimePrefsRef.current = { myArtistId, notifyAllStudio }

  // Agenda diária & formulários manuais
  const [agendaDate, setAgendaDate] = useState(todayISO)
  const [agendaArtist, setAgendaArtist] = useState<ArtistId>('jhonatas')

  const [manualName, setManualName] = useState('')
  const [manualPhone, setManualPhone] = useState('')
  const [manualArtist, setManualArtist] = useState<ArtistId>('jhonatas')
  const [manualDate, setManualDate] = useState(todayISO)
  const [manualHour, setManualHour] = useState(14)
  const [manualDuration, setManualDuration] = useState(2)
  const [manualStatus, setManualStatus] = useState<BookingStatus>('confirmado')
  const [manualPrice, setManualPrice] = useState('')
  const [manualIdea, setManualIdea] = useState('')
  const [manualFeedback, setManualFeedback] = useState('')

  const [blockArtist, setBlockArtist] = useState<ArtistId>('jhonatas')
  const [blockDate, setBlockDate] = useState(todayISO)
  const [blockStart, setBlockStart] = useState(9)
  const [blockEnd, setBlockEnd] = useState(19)
  const [blockReason, setBlockReason] = useState('Folga / Indisponível')

  // Edição de Perfil Individual
  const [editingArtistId, setEditingArtistId] = useState<ArtistId>('jhonatas')
  const [profWhatsapp, setProfWhatsapp] = useState('')
  const [profInstagram, setProfInstagram] = useState('')
  const [profPix, setProfPix] = useState('')
  const [profActive, setProfActive] = useState(true)
  const [profHours, setProfHours] = useState<WorkingHoursMap>({})
  const [profFeedback, setProfFeedback] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [pwdFeedback, setPwdFeedback] = useState('')

  // Edição do Estúdio & Templates
  const [studioFeedback, setStudioFeedback] = useState('')

  const loadStudioData = useCallback(async () => {
    const sb = getSupabase()
    const [claimed, artRes, setRes, appRes, blkRes, pushRes, activeSub] = await Promise.all([
      sb.rpc('claim_artist_profile'),
      sb.from('artists').select('*').order('id'),
      sb.from('studio_settings').select('*').eq('id', 1).maybeSingle(),
      sb.from('appointments').select('*').order('appointment_date', { ascending: true }).order('start_hour', { ascending: true }),
      sb.from('schedule_blocks').select('*').gte('block_date', todayISO()).order('block_date', { ascending: true }),
      sb.from('push_subscriptions').select('*').order('created_at', { ascending: false }),
      getActiveBrowserSubscription(),
    ])

    const rows = (artRes.data as ArtistProfileRow[] | null) ?? []
    setArtistsList(rows)
    if (claimed.data === 'jhonatas' || claimed.data === 'jeiel') {
      setMyArtistId(claimed.data)
      setEditingArtistId(prev => (dataLoaded ? prev : claimed.data))
      if (!dataLoaded) {
        setAgendaArtist(claimed.data)
        setManualArtist(claimed.data)
        setBlockArtist(claimed.data)
      }
    }
    if (setRes.data) setSettings(setRes.data as StudioSettingsRow)
    setAppointments((appRes.data as AppointmentRow[] | null) ?? [])
    setBlocks((blkRes.data as ScheduleBlockRow[] | null) ?? [])
    const subs = (pushRes.data as PushSubscriptionRow[] | null) ?? []
    setPushSubs(subs)
    const endpoint = activeSub?.endpoint ?? null
    setCurrentEndpoint(endpoint)
    const currentRow = endpoint ? subs.find(s => s.endpoint === endpoint) : undefined
    if (currentRow) {
      setNotifyAllStudio(currentRow.notify_all_studio)
    }
    setDataLoaded(true)
  }, [dataLoaded])

  // Consome ?pedido= ao abrir o Painel vindo de uma notificação no celular
  useEffect(() => {
    if (typeof window === 'undefined') return
    const url = new URL(window.location.href)
    if (url.searchParams.has('pedido')) {
      url.searchParams.delete('pedido')
      window.history.replaceState(null, '', url.pathname + url.search)
    }
  }, [])

  useEffect(() => {
    const sb = getSupabase()
    void sb.auth.getSession().then(({ data }) => {
      const email = data.session?.user?.email ?? null
      setSessionEmail(email)
      setAuthChecking(false)
      if (email) void loadStudioData()
    })
    const { data: sub } = sb.auth.onAuthStateChange((_event, session) => {
      const email = session?.user?.email ?? null
      setSessionEmail(email)
      if (email) void loadStudioData()
    })
    return () => { sub.subscription.unsubscribe() }
  }, [loadStudioData])

  // Realtime nos agendamentos (com sino e banner ao vivo ao chegar pedido)
  useEffect(() => {
    if (!sessionEmail) return
    const sb = getSupabase()
    const channel = sb
      .channel('jj-panel-appointments')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'appointments' }, payload => {
        if (payload.eventType === 'INSERT' && payload.new) {
          const row = payload.new as Partial<AppointmentRow>
          const { myArtistId: artistId, notifyAllStudio: allStudio } = realtimePrefsRef.current
          if (row.assigned_artist_id === artistId || allStudio) {
            playBookingBell()
            setLiveAlert({
              code: String(row.booking_code ?? ''),
              client: String(row.client_name ?? 'Novo cliente'),
              artist: row.assigned_artist_id === 'jeiel' ? 'Jeiel' : 'Jhonatas',
              date: String(row.appointment_date ?? ''),
              hour: Number(row.start_hour ?? 0),
            })
          }
        }
        void loadStudioData()
      })
      .subscribe()
    return () => { void sb.removeChannel(channel) }
  }, [sessionEmail, loadStudioData])

  const artistsMap = useMemo(() => {
    const map: Record<ArtistId, ArtistProfileRow | undefined> = {
      jhonatas: artistsList.find(a => a.id === 'jhonatas'),
      jeiel: artistsList.find(a => a.id === 'jeiel'),
    }
    return map
  }, [artistsList])

  useEffect(() => {
    const prof = artistsMap[editingArtistId]
    if (!prof) return
    setProfWhatsapp(prof.whatsapp ?? '')
    setProfInstagram(prof.instagram ?? '')
    setProfPix(prof.pix_key ?? '')
    setProfActive(prof.active ?? true)
    setProfHours(prof.working_hours ?? {})
  }, [editingArtistId, artistsMap])

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault()
    setSigningIn(true)
    setAuthError('')
    const sb = getSupabase()
    const { error } = await sb.auth.signInWithPassword({
      email: emailInput.trim(),
      password: passwordInput,
    })
    setSigningIn(false)
    if (error) {
      setAuthError('E-mail ou senha incorretos.')
    } else {
      setPasswordInput('')
    }
  }

  const handleLogout = async () => {
    await getSupabase().auth.signOut()
    setSessionEmail(null)
    setDataLoaded(false)
  }

  const filteredAppointments = useMemo(() => {
    const q = search.trim().toLowerCase()
    return appointments.filter(item => {
      if (scope === 'mine' && item.assigned_artist_id !== myArtistId) return false
      if (statusFilter !== 'todos' && item.status !== statusFilter) return false
      if (q) {
        const hay = `${item.client_name} ${item.booking_code} ${item.client_whatsapp} ${item.idea}`.toLowerCase()
        if (!hay.includes(q)) return false
      }
      return true
    })
  }, [appointments, scope, myArtistId, statusFilter, search])

  const stats = useMemo(() => {
    const base = scope === 'mine'
      ? appointments.filter(a => a.assigned_artist_id === myArtistId)
      : appointments
    const pending = base.filter(a => a.status === 'pendente').length
    const signal = base.filter(a => a.status === 'orcamento' || a.status === 'aguardando_sinal').length
    const confirmed = base.filter(a => a.status === 'confirmado').length
    return { pending, signal, confirmed }
  }, [appointments, scope, myArtistId])

  const myProfile = artistsMap[myArtistId]
  const myPhoneDigits = cleanWhatsAppDigits(myProfile?.whatsapp ?? '')
  const partnerId: ArtistId = myArtistId === 'jhonatas' ? 'jeiel' : 'jhonatas'
  const partnerPhoneDigits = cleanWhatsAppDigits(artistsMap[partnerId]?.whatsapp ?? '')
  const needsOwnWhatsApp =
    artistsList.length > 1 && (myPhoneDigits.length < 12 || (myPhoneDigits === partnerPhoneDigits && myPhoneDigits.length >= 12))

  const pushSupported = isPushSupported()
  const iosOutsidePWA = isIOSOutsidePWA()
  const currentDeviceSub = currentEndpoint ? pushSubs.find(s => s.endpoint === currentEndpoint) : undefined
  const deviceActive = Boolean(currentDeviceSub)

  const handleEnablePush = async () => {
    setPushBusy(true)
    setPushError('')
    setPushFeedback('')
    try {
      const { endpoint } = await enableDevicePush(myArtistId, notifyAllStudio)
      setCurrentEndpoint(endpoint)
      setPushFeedback('Alertas ativados neste aparelho ✓')
      await loadStudioData()
    } catch (err) {
      setPushError(err instanceof Error ? err.message : 'Não foi possível ativar as notificações.')
    } finally {
      setPushBusy(false)
    }
  }

  const handleDisablePush = async () => {
    setPushBusy(true)
    setPushError('')
    setPushFeedback('')
    try {
      await disableCurrentDevicePush()
      setCurrentEndpoint(null)
      setPushFeedback('Alertas desativados neste aparelho.')
      await loadStudioData()
    } catch (err) {
      setPushError(err instanceof Error ? err.message : 'Erro ao desativar notificações.')
    } finally {
      setPushBusy(false)
    }
  }

  const handleToggleNotifyAll = async (checked: boolean) => {
    setNotifyAllStudio(checked)
    setPushError('')
    if (!currentDeviceSub) return
    const { error } = await getSupabase()
      .from('push_subscriptions')
      .update({ notify_all_studio: checked })
      .eq('id', currentDeviceSub.id)
    if (error) {
      setPushError('Erro ao salvar preferência: ' + error.message)
      return
    }
    setPushFeedback(checked ? 'Avisos dos dois tatuadores ativados ✓' : 'Avisos apenas dos seus pedidos ✓')
    await loadStudioData()
  }

  const handleTestPush = async () => {
    setPushBusy(true)
    setPushError('')
    setPushFeedback('')
    try {
      const res = await triggerTestPush()
      if (res.sent > 0) {
        setPushFeedback(`Notificação de teste enviada para ${res.sent} aparelho(s) ✓`)
      } else {
        setPushError('Nenhum aparelho ativo respondeu. Reative os alertas neste celular.')
      }
    } catch (err) {
      setPushError(err instanceof Error ? err.message : 'Falha ao enviar teste.')
    } finally {
      setPushBusy(false)
    }
  }

  const handleRemoveDevice = async (sub: PushSubscriptionRow) => {
    setPushError('')
    if (sub.endpoint === currentEndpoint) {
      await handleDisablePush()
      return
    }
    await getSupabase().from('push_subscriptions').delete().eq('id', sub.id)
    setPushFeedback(`Aparelho "${sub.device_label}" removido.`)
    await loadStudioData()
  }

  const jumpToAlertsSection = () => {
    setTab('profile')
    window.scrollTo({ top: 0, behavior: 'auto' })
  }

  const createManualAppointment = async (e: FormEvent) => {
    e.preventDefault()
    setManualFeedback('')
    if (manualName.trim().length < 2 || manualPhone.replace(/\D/g, '').length < 10) {
      setManualFeedback('Preencha nome e WhatsApp com DDD.')
      return
    }
    const code = 'JJ-' + Math.random().toString(36).slice(2, 7).toUpperCase()
    const sb = getSupabase()
    const { error } = await sb.from('appointments').insert({
      booking_code: code,
      preferred_artist_id: manualArtist,
      assigned_artist_id: manualArtist,
      routing_reason: 'manual_painel',
      status: manualStatus,
      client_name: manualName.trim(),
      client_whatsapp: cleanWhatsAppDigits(manualPhone),
      idea: manualIdea.trim(),
      appointment_date: manualDate,
      start_hour: manualHour,
      duration_hours: manualDuration,
      price_cents: parseReaisToCents(manualPrice),
      source: 'manual',
    })
    if (error) {
      setManualFeedback('Erro: ' + error.message)
      return
    }
    setManualName('')
    setManualPhone('')
    setManualPrice('')
    setManualIdea('')
    setManualFeedback(`Agendamento ${code} criado ✓`)
    void loadStudioData()
  }

  const createBlock = async (e: FormEvent, fullDay = false) => {
    e.preventDefault()
    const startH = fullDay ? 0 : blockStart
    const endH = fullDay ? 24 : Math.max(blockStart + 1, blockEnd)
    const sb = getSupabase()
    await sb.from('schedule_blocks').insert({
      artist_id: blockArtist,
      block_date: blockDate,
      start_hour: startH,
      end_hour: endH,
      reason: blockReason.trim() || 'Bloqueio manual',
    })
    void loadStudioData()
  }

  const deleteBlock = async (id: string) => {
    await getSupabase().from('schedule_blocks').delete().eq('id', id)
    void loadStudioData()
  }

  const saveArtistProfile = async (e: FormEvent) => {
    e.preventDefault()
    setProfFeedback('')
    const sb = getSupabase()
    const { error } = await sb
      .from('artists')
      .update({
        whatsapp: cleanWhatsAppDigits(profWhatsapp ?? ''),
        instagram: (profInstagram ?? '').replace(/^@/, '').trim(),
        pix_key: (profPix ?? '').trim(),
        active: profActive,
        working_hours: profHours,
      })
      .eq('id', editingArtistId)
    setProfFeedback(error ? 'Erro: ' + error.message : 'Horários e contatos salvos ✓')
    void loadStudioData()
  }

  const updateDayConfig = (dayKey: string, field: string, value: boolean | number) => {
    setProfHours(prev => {
      const cur = prev[dayKey] ?? { enabled: true, start: 9, end: 19, break_start: 12, break_end: 13 }
      return { ...prev, [dayKey]: { ...cur, [field]: value } }
    })
  }

  const changePassword = async (e: FormEvent) => {
    e.preventDefault()
    if (newPassword.length < 6) {
      setPwdFeedback('Use ao menos 6 caracteres.')
      return
    }
    const { error } = await getSupabase().auth.updateUser({ password: newPassword })
    if (error) {
      setPwdFeedback('Erro: ' + error.message)
    } else {
      setNewPassword('')
      setPwdFeedback('Senha atualizada com sucesso ✓')
    }
  }

  const saveStudioSettings = async (e: FormEvent) => {
    e.preventDefault()
    if (!settings) return
    setStudioFeedback('')
    const { error } = await getSupabase()
      .from('studio_settings')
      .update({
        studio_name: settings.studio_name,
        address: settings.address,
        maps_url: settings.maps_url,
        google_rating: settings.google_rating,
        google_reviews_count: settings.google_reviews_count,
        prep_instructions: settings.prep_instructions,
        aftercare_instructions: settings.aftercare_instructions,
        tpl_quote: settings.tpl_quote,
        tpl_confirm: settings.tpl_confirm,
        tpl_reminder: settings.tpl_reminder,
        tpl_aftercare: settings.tpl_aftercare,
      })
      .eq('id', 1)
    setStudioFeedback(error ? 'Erro: ' + error.message : 'Configurações e mensagens salvas ✓')
    void loadStudioData()
  }

  // Mapa horário visual do dia selecionado
  const daySlotsView = useMemo(() => {
    const prof = artistsMap[agendaArtist]
    const [y, m, d] = agendaDate.split('-').map(Number)
    const dow = String(new Date(y, (m || 1) - 1, d || 1).getDay())
    const cfg = prof?.working_hours?.[dow]
    const dayAppts = appointments.filter(
      a => a.assigned_artist_id === agendaArtist && a.appointment_date === agendaDate && a.status !== 'cancelado'
    )
    const dayBlocks = blocks.filter(
      b => b.artist_id === agendaArtist && b.block_date === agendaDate
    )

    return HOURS.map(h => {
      const appt = dayAppts.find(a => h >= a.start_hour && h < a.start_hour + a.duration_hours)
      if (appt) {
        return { hour: h, kind: 'booked' as const, label: `${appt.client_name} (${appt.booking_code} · ${appt.status})` }
      }
      const blk = dayBlocks.find(b => h >= b.start_hour && h < b.end_hour)
      if (blk) {
        return { hour: h, kind: 'blocked' as const, label: blk.reason }
      }
      if (!cfg || !cfg.enabled || h < cfg.start || h >= cfg.end) {
        return { hour: h, kind: 'off' as const, label: 'Fora do expediente' }
      }
      if (cfg.break_end > cfg.break_start && h >= cfg.break_start && h < cfg.break_end) {
        return { hour: h, kind: 'break' as const, label: 'Intervalo / Almoço' }
      }
      return { hour: h, kind: 'free' as const, label: 'Livre na agenda online' }
    })
  }, [agendaArtist, agendaDate, artistsMap, appointments, blocks])

  return (
    <div className="artist-panel" role="region" aria-label="Painel dos tatuadores">
      <header className="panel-topbar">
        <div className="frame panel-topbar-inner">
          <div className="flex flex-wrap items-center gap-3 sm:gap-5">
            <Wordmark href="/"/>
            <span className="index panel-badge hidden sm:inline-block">Gestão do Estúdio</span>
          </div>
          <div className="flex flex-wrap items-center gap-2 sm:gap-4">
            {sessionEmail && dataLoaded && (
              <button
                type="button"
                className="push-pill index"
                data-active={deviceActive || pushSubs.length > 0}
                onClick={jumpToAlertsSection}
              >
                <span className="push-dot" aria-hidden="true" />
                {deviceActive
                  ? 'Alertas ativos'
                  : pushSubs.length > 0
                    ? `Alertas (${pushSubs.length})`
                    : 'Ativar alertas'}
              </button>
            )}
            {sessionEmail && (
              <span className="index hidden md:inline">
                {artistsMap[myArtistId]?.name ?? sessionEmail}
              </span>
            )}
            <button type="button" className="map-pill index" onClick={close}>
              ← Voltar ao site
            </button>
            {sessionEmail && (
              <button type="button" className="text-link index" onClick={() => void handleLogout()}>
                Sair
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="frame panel-main">
        {authChecking ? (
          <div className="panel-login-box">
            <p className="index">Verificando sessão…</p>
          </div>
        ) : !sessionEmail ? (
          <form className="panel-login-box" onSubmit={handleLogin}>
            <div className="eyebrow flex items-center"><Star/>Acesso restrito</div>
            <h2>Painel JJ Tattoo</h2>
            <p className="body-copy">Escolha seu perfil de tatuador e entre para gerenciar agenda, valores e WhatsApp.</p>

            <div className="artist-choice flex my-5">
              <button
                type="button"
                className="login-preset index"
                data-active={emailInput.startsWith('jhonatas')}
                onClick={() => setEmailInput('jhonatas@jjtattoo.com.br')}
              >
                01 · Jhonatas
              </button>
              <button
                type="button"
                className="login-preset index"
                data-active={emailInput.startsWith('jeiel')}
                onClick={() => setEmailInput('jeiel@jjtattoo.com.br')}
              >
                02 · Jeiel
              </button>
            </div>

            <label htmlFor="panel-email" className="index block">E-mail de acesso</label>
            <input
              id="panel-email"
              type="email"
              autoComplete="username"
              required
              value={emailInput}
              onChange={e => setEmailInput(e.target.value)}
            />

            <label htmlFor="panel-pwd" className="index block mt-4">Senha</label>
            <input
              id="panel-pwd"
              type="password"
              autoComplete="current-password"
              required
              value={passwordInput}
              onChange={e => setPasswordInput(e.target.value)}
            />

            {authError && <p className="booking-error mt-3" role="alert">{authError}</p>}

            <button type="submit" className="button primary w-full mt-5" disabled={signingIn}>
              {signingIn ? 'Entrando…' : 'Entrar no painel'}
              <Arrow size={19}/>
            </button>
          </form>
        ) : !dataLoaded ? (
          <div className="panel-login-box">
            <p className="index">Sincronizando agenda do estúdio…</p>
          </div>
        ) : (
          <>
            {liveAlert && (
              <div className="live-toast" role="status" aria-live="polite">
                <div>
                  <span className="index">Novo pedido recebido agora</span>
                  <p>
                    <strong>{liveAlert.client}</strong> ({liveAlert.code}) · {liveAlert.artist}
                    {liveAlert.date ? ` · ${formatDateShortBR(liveAlert.date).full} às ${formatHour(liveAlert.hour)}` : ''}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    className="map-pill index"
                    onClick={() => {
                      setTab('bookings')
                      setScope('all')
                      setStatusFilter('todos')
                      setSearch(liveAlert.code)
                      setLiveAlert(null)
                    }}
                  >
                    Abrir pedido →
                  </button>
                  <button type="button" className="text-link index" onClick={() => setLiveAlert(null)}>
                    Dispensar
                  </button>
                </div>
              </div>
            )}

            {needsOwnWhatsApp && (
              <div className="panel-alert" role="status">
                <div>
                  <span className="index">Atenção · WhatsApp individual</span>
                  <p>
                    {myPhoneDigits.length < 12
                      ? `${myProfile?.name ?? 'Seu perfil'} ainda está sem WhatsApp individual cadastrado para receber os redirecionamentos do site.`
                      : 'Seu número de WhatsApp está igual ao do outro tatuador. Defina seu número próprio para separar os atendimentos.'}
                  </p>
                </div>
                <button
                  type="button"
                  className="map-pill index"
                  onClick={() => { setEditingArtistId(myArtistId); setTab('profile') }}
                >
                  Configurar meu WhatsApp →
                </button>
              </div>
            )}

            <div className="panel-stats">
              <div className="stat-card">
                <span className="index">{scope === 'mine' ? 'Meus novos pedidos' : 'Novos pedidos (estúdio)'}</span>
                <strong>{stats.pending}</strong>
              </div>
              <div className="stat-card">
                <span className="index">{scope === 'mine' ? 'Meu orçamento / sinal' : 'Orçamento / sinal'}</span>
                <strong>{stats.signal}</strong>
              </div>
              <div className="stat-card">
                <span className="index">{scope === 'mine' ? 'Minhas confirmadas' : 'Sessões confirmadas'}</span>
                <strong>{stats.confirmed}</strong>
              </div>
            </div>

            <nav className="panel-tabs" aria-label="Seções do painel">
              <button type="button" aria-pressed={tab === 'bookings'} onClick={() => setTab('bookings')}>
                01 · Pedidos &amp; WhatsApp
              </button>
              <button type="button" aria-pressed={tab === 'schedule'} onClick={() => setTab('schedule')}>
                02 · Agenda, Manual &amp; Folgas
              </button>
              <button type="button" aria-pressed={tab === 'profile'} onClick={() => setTab('profile')}>
                03 · Horários, Pix &amp; Alertas
              </button>
              <button type="button" aria-pressed={tab === 'studio'} onClick={() => setTab('studio')}>
                04 · Estúdio &amp; Mensagens
              </button>
            </nav>

            {tab === 'bookings' && (
              <section className="panel-section">
                <div className="panel-toolbar">
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      className="filter-pill index"
                      aria-pressed={scope === 'mine'}
                      onClick={() => setScope('mine')}
                    >
                      Minha agenda ({artistsMap[myArtistId]?.name})
                    </button>
                    <button
                      type="button"
                      className="filter-pill index"
                      aria-pressed={scope === 'all'}
                      onClick={() => setScope('all')}
                    >
                      Estúdio completo (Ambos)
                    </button>
                  </div>

                  <input
                    type="search"
                    className="panel-search"
                    placeholder="Buscar cliente, WhatsApp ou código #JJ…"
                    value={search}
                    onChange={e => setSearch(e.target.value)}
                  />
                </div>

                <div className="flex flex-wrap gap-2 mb-5">
                  {(['todos', 'pendente', 'orcamento', 'aguardando_sinal', 'confirmado', 'concluido', 'cancelado'] as const).map(st => (
                    <button
                      key={st}
                      type="button"
                      className="filter-pill index"
                      aria-pressed={statusFilter === st}
                      onClick={() => setStatusFilter(st)}
                    >
                      {st === 'todos' ? 'Todos' : STATUS_OPTIONS.find(o => o.value === st)?.label ?? st}
                    </button>
                  ))}
                </div>

                {filteredAppointments.length === 0 ? (
                  <div className="panel-empty">
                    <p className="body-copy">Nenhum agendamento neste filtro.</p>
                  </div>
                ) : (
                  <div className="panel-list">
                    {filteredAppointments.map(item => (
                      <AppointmentCard
                        key={item.id}
                        item={item}
                        artistsMap={artistsMap}
                        settings={settings}
                        onSaved={() => void loadStudioData()}
                      />
                    ))}
                  </div>
                )}
              </section>
            )}

            {tab === 'schedule' && (
              <section className="panel-section panel-two-col">
                <div className="panel-box">
                  <span className="eyebrow flex items-center"><Star size={16}/>Grade horária do dia</span>
                  <div className="panel-form-grid my-4">
                    <div>
                      <label className="index block">Tatuador</label>
                      <select value={agendaArtist} onChange={e => setAgendaArtist(e.target.value as ArtistId)}>
                        <option value="jhonatas">Jhonatas</option>
                        <option value="jeiel">Jeiel</option>
                      </select>
                    </div>
                    <div>
                      <label className="index block">Data</label>
                      <input type="date" value={agendaDate} onChange={e => setAgendaDate(e.target.value)} />
                    </div>
                  </div>

                  <div className="timeline-hours">
                    {daySlotsView.map(slot => (
                      <div key={slot.hour} className={`timeline-row kind-${slot.kind}`}>
                        <span className="index">{formatHour(slot.hour)}</span>
                        <span>{slot.label}</span>
                        {slot.kind === 'free' && (
                          <button
                            type="button"
                            className="index timeline-quick"
                            onClick={() => {
                              setManualArtist(agendaArtist)
                              setManualDate(agendaDate)
                              setManualHour(slot.hour)
                            }}
                          >
                            Usar horário →
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </div>

                <div className="grid gap-6">
                  <form className="panel-box" onSubmit={createManualAppointment}>
                    <span className="eyebrow flex items-center"><Star size={16}/>Novo agendamento manual</span>
                    <p className="help">Para clientes vindos direto do Instagram ou presencial (já trava o site e gera Passe VIP).</p>

                    <div className="panel-form-grid mt-3">
                      <div>
                        <label className="index block">Cliente</label>
                        <input type="text" required value={manualName} onChange={e => setManualName(e.target.value)} placeholder="Nome do cliente" />
                      </div>
                      <div>
                        <label className="index block">WhatsApp com DDD</label>
                        <input type="tel" required value={manualPhone} onChange={e => setManualPhone(e.target.value)} placeholder="84 99999-9999" />
                      </div>
                      <div>
                        <label className="index block">Tatuador</label>
                        <select value={manualArtist} onChange={e => setManualArtist(e.target.value as ArtistId)}>
                          <option value="jhonatas">Jhonatas</option>
                          <option value="jeiel">Jeiel</option>
                        </select>
                      </div>
                      <div>
                        <label className="index block">Status inicial</label>
                        <select value={manualStatus} onChange={e => setManualStatus(e.target.value as BookingStatus)}>
                          {STATUS_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
                        </select>
                      </div>
                      <div>
                        <label className="index block">Data</label>
                        <input type="date" value={manualDate} onChange={e => setManualDate(e.target.value)} />
                      </div>
                      <div>
                        <label className="index block">Hora inicial</label>
                        <select value={manualHour} onChange={e => setManualHour(Number(e.target.value))}>
                          {HOURS.map(h => <option key={h} value={h}>{formatHour(h)}</option>)}
                        </select>
                      </div>
                      <div>
                        <label className="index block">Duração</label>
                        <select value={manualDuration} onChange={e => setManualDuration(Number(e.target.value))}>
                          {Array.from({ length: 10 }, (_, i) => i + 1).map(d => (
                            <option key={d} value={d}>{d}h</option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="index block">Valor (R$)</label>
                        <input type="text" value={manualPrice} onChange={e => setManualPrice(e.target.value)} placeholder="Ex: 350,00" />
                      </div>
                    </div>
                    <label className="index block mt-3">Projeto / Observação</label>
                    <input type="text" value={manualIdea} onChange={e => setManualIdea(e.target.value)} placeholder="Ex: Leão antebraço 15cm" />

                    <div className="flex flex-wrap items-center gap-4 mt-4">
                      <button type="submit" className="button primary panel-save-btn">Criar agendamento</button>
                      {manualFeedback && <span className="index text-emerald-400">{manualFeedback}</span>}
                    </div>
                  </form>

                  <form className="panel-box" onSubmit={e => void createBlock(e, false)}>
                    <span className="eyebrow flex items-center"><Star size={16}/>Bloquear horas ou folga</span>
                    <div className="panel-form-grid mt-3">
                      <div>
                        <label className="index block">Tatuador</label>
                        <select value={blockArtist} onChange={e => setBlockArtist(e.target.value as ArtistId)}>
                          <option value="jhonatas">Jhonatas</option>
                          <option value="jeiel">Jeiel</option>
                        </select>
                      </div>
                      <div>
                        <label className="index block">Data</label>
                        <input type="date" value={blockDate} onChange={e => setBlockDate(e.target.value)} />
                      </div>
                      <div>
                        <label className="index block">De</label>
                        <select value={blockStart} onChange={e => setBlockStart(Number(e.target.value))}>
                          {Array.from({ length: 24 }, (_, h) => <option key={h} value={h}>{formatHour(h)}</option>)}
                        </select>
                      </div>
                      <div>
                        <label className="index block">Até</label>
                        <select value={blockEnd} onChange={e => setBlockEnd(Number(e.target.value))}>
                          {Array.from({ length: 24 }, (_, h) => h + 1).map(h => <option key={h} value={h}>{formatHour(h)}</option>)}
                        </select>
                      </div>
                    </div>
                    <label className="index block mt-3">Motivo</label>
                    <input type="text" value={blockReason} onChange={e => setBlockReason(e.target.value)} />

                    <div className="flex flex-wrap gap-3 mt-4">
                      <button type="submit" className="map-pill index">Bloquear faixa de horas</button>
                      <button type="button" className="map-pill index" onClick={e => void createBlock(e, true)}>
                        Bloquear dia inteiro
                      </button>
                    </div>

                    {blocks.length > 0 && (
                      <ul className="blocks-list mt-5">
                        {blocks.map(b => (
                          <li key={b.id} className="index">
                            <span>
                              {artistsMap[b.artist_id]?.name} · {formatDateShortBR(b.block_date).full} ·{' '}
                              {b.start_hour === 0 && b.end_hour === 24 ? 'Dia inteiro' : `${formatHour(b.start_hour)}–${formatHour(b.end_hour)}`} · {b.reason}
                            </span>
                            <button type="button" className="panel-danger" onClick={() => void deleteBlock(b.id)}>
                              Remover
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </form>
                </div>
              </section>
            )}

            {tab === 'profile' && (
              <section className="panel-section grid gap-6">
                <div id="alertas-celular" className="panel-box push-card">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <span className="eyebrow flex items-center">
                      <Star size={16}/>Notificações no Celular (Android &amp; iPhone)
                    </span>
                    <span className="push-status index" data-active={deviceActive || pushSubs.length > 0}>
                      <span className="push-dot" aria-hidden="true" />
                      {deviceActive
                        ? 'Ativo neste aparelho'
                        : pushSubs.length > 0
                          ? `${pushSubs.length} aparelho(s) ativo(s)`
                          : 'Desativado neste aparelho'}
                    </span>
                  </div>

                  <p className="help mt-2">
                    Receba um alerta com vibração na tela bloqueada do celular de{' '}
                    <strong>{artistsMap[myArtistId]?.name ?? myArtistId}</strong> sempre que um cliente enviar um pedido ou quando uma sessão for transferida para você.
                  </p>

                  {iosOutsidePWA && (
                    <div className="push-ios-tip mt-4" role="note">
                      <span className="index block">Passo obrigatório no iPhone / iPad</span>
                      <p>
                        No Safari, toque em <strong>Compartilhar (↑)</strong> → <strong>Adicionar à Tela de Início</strong>. Depois abra o app <strong>JJ Tattoo</strong> pelo ícone da tela inicial e toque em <strong>Ativar alertas neste celular</strong>.
                      </p>
                    </div>
                  )}

                  {!pushSupported && !iosOutsidePWA && (
                    <p className="booking-error mt-3" role="status">
                      Este navegador não oferece suporte a notificações push em segundo plano. Abra o Painel no Chrome (Android) ou Safari instalado na Tela de Início (iPhone).
                    </p>
                  )}

                  <div className="mt-4">
                    <label className="panel-checkbox index">
                      <input
                        type="checkbox"
                        checked={notifyAllStudio}
                        onChange={e => void handleToggleNotifyAll(e.target.checked)}
                      />
                      <span>Receber também avisos dos pedidos do outro tatuador (Jhonatas + Jeiel)</span>
                    </label>
                  </div>

                  <div className="flex flex-wrap items-center gap-3 mt-5">
                    {!deviceActive ? (
                      <button
                        type="button"
                        className="button primary panel-save-btn"
                        disabled={pushBusy || (!pushSupported && !iosOutsidePWA)}
                        onClick={() => void handleEnablePush()}
                      >
                        {pushBusy ? 'Ativando…' : 'Ativar alertas neste celular'}
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="panel-danger index"
                        disabled={pushBusy}
                        onClick={() => void handleDisablePush()}
                      >
                        Desativar neste aparelho
                      </button>
                    )}

                    {(deviceActive || pushSubs.length > 0) && (
                      <button
                        type="button"
                        className="map-pill index"
                        disabled={pushBusy}
                        onClick={() => void handleTestPush()}
                      >
                        {pushBusy ? 'Enviando…' : 'Enviar notificação de teste'}
                      </button>
                    )}

                    {pushFeedback && <span className="index text-emerald-400">{pushFeedback}</span>}
                  </div>

                  {pushError && <p className="booking-error mt-3" role="alert">{pushError}</p>}

                  {pushSubs.length > 0 && (
                    <div className="mt-5">
                      <span className="index block mb-2">Aparelhos conectados à conta de {artistsMap[myArtistId]?.name}</span>
                      <ul className="device-list">
                        {pushSubs.map(sub => (
                          <li key={sub.id} className="index">
                            <span>
                              {sub.device_label}
                              {sub.endpoint === currentEndpoint ? ' · Este aparelho' : ''}
                              {' · '}
                              {sub.notify_all_studio ? 'Estúdio completo' : 'Só meus pedidos'}
                            </span>
                            <button
                              type="button"
                              className="panel-danger"
                              disabled={pushBusy}
                              onClick={() => void handleRemoveDevice(sub)}
                            >
                              Remover
                            </button>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>

                <form className="panel-box" onSubmit={saveArtistProfile}>
                  <div className="flex flex-wrap items-center justify-between gap-4 mb-4">
                    <span className="eyebrow flex items-center"><Star size={16}/>WhatsApp, Pix &amp; Expediente de Hora em Hora</span>
                    <div className="flex gap-2">
                      {(['jhonatas', 'jeiel'] as const).map(id => (
                        <button
                          key={id}
                          type="button"
                          className="filter-pill index"
                          aria-pressed={editingArtistId === id}
                          onClick={() => setEditingArtistId(id)}
                        >
                          {artistsMap[id]?.name ?? id}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="panel-form-grid">
                    <div>
                      <label className="index block">WhatsApp deste tatuador (com DDD)</label>
                      <input
                        type="tel"
                        placeholder="(84) 99999-9999"
                        value={profWhatsapp}
                        onChange={e => setProfWhatsapp(e.target.value)}
                      />
                    </div>
                    <div>
                      <label className="index block">Instagram (usuário)</label>
                      <input
                        type="text"
                        placeholder="usuario_sem_arroba"
                        value={profInstagram}
                        onChange={e => setProfInstagram(e.target.value)}
                      />
                    </div>
                    <div>
                      <label className="index block">Chave Pix para o sinal</label>
                      <input
                        type="text"
                        placeholder="CPF, celular, e-mail ou chave aleatória"
                        value={profPix}
                        onChange={e => setProfPix(e.target.value)}
                      />
                    </div>
                    <div className="panel-check-wrap">
                      <label className="panel-checkbox index">
                        <input
                          type="checkbox"
                          checked={profActive}
                          onChange={e => setProfActive(e.target.checked)}
                        />
                        <span>Agenda online aberta</span>
                      </label>
                    </div>
                  </div>
                  <p className="help mt-3">
                    Ao salvar, o WhatsApp e o Instagram de {artistsMap[editingArtistId]?.name ?? editingArtistId} atualizam automaticamente nos botões da seção Artistas, do Rodapé e do Agendamento.
                    {cleanWhatsAppDigits(profWhatsapp).length >= 12 && (
                      <>
                        {' '}
                        <a
                          href={`https://wa.me/${cleanWhatsAppDigits(profWhatsapp)}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="underline text-[#f3efe8]"
                        >
                          Testar WhatsApp ↗
                        </a>
                      </>
                    )}
                    {(profInstagram ?? '').replace(/^@/, '').trim() && (
                      <>
                        {' · '}
                        <a
                          href={`https://www.instagram.com/${encodeURIComponent((profInstagram ?? '').replace(/^@/, '').trim())}/`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="underline text-[#f3efe8]"
                        >
                          Testar Instagram ↗
                        </a>
                      </>
                    )}
                  </p>

                  <div className="hours-table mt-6">
                    <span className="index block mb-3">Grade semanal de atendimento (hora em hora)</span>
                    {WEEKDAYS.map(({ key, label }) => {
                      const row = profHours[key] ?? { enabled: false, start: 9, end: 19, break_start: 12, break_end: 13 }
                      return (
                        <div key={key} className="hours-row">
                          <label className="panel-checkbox index">
                            <input
                              type="checkbox"
                              checked={row.enabled}
                              onChange={e => updateDayConfig(key, 'enabled', e.target.checked)}
                            />
                            <span>{label}</span>
                          </label>
                          <div className="hours-controls">
                            <label className="index">
                              Início
                              <select
                                disabled={!row.enabled}
                                value={row.start}
                                onChange={e => updateDayConfig(key, 'start', Number(e.target.value))}
                              >
                                {Array.from({ length: 24 }, (_, h) => <option key={h} value={h}>{formatHour(h)}</option>)}
                              </select>
                            </label>
                            <label className="index">
                              Fim
                              <select
                                disabled={!row.enabled}
                                value={row.end}
                                onChange={e => updateDayConfig(key, 'end', Number(e.target.value))}
                              >
                                {Array.from({ length: 24 }, (_, h) => h + 1).map(h => <option key={h} value={h}>{formatHour(h)}</option>)}
                              </select>
                            </label>
                            <label className="index">
                              Pausa de
                              <select
                                disabled={!row.enabled}
                                value={row.break_start}
                                onChange={e => updateDayConfig(key, 'break_start', Number(e.target.value))}
                              >
                                <option value={-1}>Sem pausa</option>
                                {Array.from({ length: 24 }, (_, h) => <option key={h} value={h}>{formatHour(h)}</option>)}
                              </select>
                            </label>
                            <label className="index">
                              até
                              <select
                                disabled={!row.enabled || row.break_start < 0}
                                value={row.break_end}
                                onChange={e => updateDayConfig(key, 'break_end', Number(e.target.value))}
                              >
                                {Array.from({ length: 24 }, (_, h) => h + 1).map(h => <option key={h} value={h}>{formatHour(h)}</option>)}
                              </select>
                            </label>
                          </div>
                        </div>
                      )
                    })}
                  </div>

                  <div className="flex flex-wrap items-center gap-4 mt-5">
                    <button type="submit" className="button primary panel-save-btn">
                      Salvar perfil de {artistsMap[editingArtistId]?.name}
                    </button>
                    {profFeedback && <span className="index text-emerald-400">{profFeedback}</span>}
                  </div>
                </form>

                <form className="panel-box" onSubmit={changePassword}>
                  <span className="eyebrow flex items-center"><Star size={16}/>Alterar senha deste login ({sessionEmail})</span>
                  <div className="flex flex-wrap items-end gap-4 mt-3">
                    <div className="flex-1 min-w-[220px]">
                      <label className="index block">Nova senha</label>
                      <input
                        type="password"
                        placeholder="Mínimo 6 caracteres"
                        value={newPassword}
                        onChange={e => setNewPassword(e.target.value)}
                      />
                    </div>
                    <button type="submit" className="map-pill index">Atualizar minha senha</button>
                    {pwdFeedback && <span className="index text-emerald-400">{pwdFeedback}</span>}
                  </div>
                </form>
              </section>
            )}

            {tab === 'studio' && settings && (
              <section className="panel-section">
                <form className="panel-box" onSubmit={saveStudioSettings}>
                  <span className="eyebrow flex items-center"><Star size={16}/>Endereço, Passe VIP &amp; Templates de WhatsApp</span>

                  <div className="panel-form-grid mt-4">
                    <div>
                      <label className="index block">Nome do estúdio</label>
                      <input
                        type="text"
                        value={settings.studio_name}
                        onChange={e => setSettings({ ...settings, studio_name: e.target.value })}
                      />
                    </div>
                    <div>
                      <label className="index block">Endereço completo</label>
                      <input
                        type="text"
                        value={settings.address}
                        onChange={e => setSettings({ ...settings, address: e.target.value })}
                      />
                    </div>
                    <div>
                      <label className="index block">Link do Google Maps</label>
                      <input
                        type="url"
                        value={settings.maps_url}
                        onChange={e => setSettings({ ...settings, maps_url: e.target.value })}
                      />
                    </div>
                    <div>
                      <label className="index block">Nota Google / Total de avaliações</label>
                      <div className="flex gap-2">
                        <input
                          type="number"
                          step="0.1"
                          value={settings.google_rating}
                          onChange={e => setSettings({ ...settings, google_rating: Number(e.target.value) })}
                        />
                        <input
                          type="number"
                          value={settings.google_reviews_count}
                          onChange={e => setSettings({ ...settings, google_reviews_count: Number(e.target.value) })}
                        />
                      </div>
                    </div>
                  </div>

                  <div className="grid gap-4 mt-5">
                    <div>
                      <label className="index block">Guia pré-sessão (exibido no Passe VIP confirmado)</label>
                      <textarea
                        rows={2}
                        value={settings.prep_instructions}
                        onChange={e => setSettings({ ...settings, prep_instructions: e.target.value })}
                      />
                    </div>
                    <div>
                      <label className="index block">Cuidados de cicatrização</label>
                      <textarea
                        rows={2}
                        value={settings.aftercare_instructions}
                        onChange={e => setSettings({ ...settings, aftercare_instructions: e.target.value })}
                      />
                    </div>

                    <p className="index mt-2">
                      Variáveis automáticas para WhatsApp: {'{cliente}'} {'{artista}'} {'{codigo}'} {'{data}'} {'{hora}'} {'{valor}'} {'{sinal}'} {'{pix}'} {'{link_vip}'}
                    </p>

                    <div>
                      <label className="index block">1. Mensagem de Orçamento + Pix do Sinal</label>
                      <textarea
                        rows={2}
                        value={settings.tpl_quote}
                        onChange={e => setSettings({ ...settings, tpl_quote: e.target.value })}
                      />
                    </div>
                    <div>
                      <label className="index block">2. Mensagem de Confirmação + Passe VIP</label>
                      <textarea
                        rows={2}
                        value={settings.tpl_confirm}
                        onChange={e => setSettings({ ...settings, tpl_confirm: e.target.value })}
                      />
                    </div>
                    <div>
                      <label className="index block">3. Mensagem de Lembrete 24h</label>
                      <textarea
                        rows={2}
                        value={settings.tpl_reminder}
                        onChange={e => setSettings({ ...settings, tpl_reminder: e.target.value })}
                      />
                    </div>
                    <div>
                      <label className="index block">4. Mensagem Pós-Tattoo / Cicatrização</label>
                      <textarea
                        rows={2}
                        value={settings.tpl_aftercare}
                        onChange={e => setSettings({ ...settings, tpl_aftercare: e.target.value })}
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-4 mt-5">
                    <button type="submit" className="button primary panel-save-btn">
                      Salvar configurações do estúdio
                    </button>
                    {studioFeedback && <span className="index text-emerald-400">{studioFeedback}</span>}
                  </div>
                </form>
              </section>
            )}
          </>
        )}
      </main>
    </div>
  )
}
