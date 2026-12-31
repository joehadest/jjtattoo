import { useCallback, useEffect, useRef, useState } from 'react'
import {
  ArrowLeft, ArrowUpRight, Bell, CalendarDays, CalendarPlus, CircleAlert, ClipboardList,
  LoaderCircle, LogOut, RefreshCw, Store, UserRound, X,
} from 'lucide-react'
import type { ArtistId } from '../data/studio'
import { getActiveBrowserSubscription } from '../lib/push'
import type { PushSubscriptionRow } from '../lib/push'
import { playBookingBell } from '../lib/sound'
import { cleanWhatsAppDigits, formatDateShortBR, formatHour, getSupabase } from '../lib/supabase'
import type { AppointmentRow, ArtistProfileRow, ScheduleBlockRow, StudioSettingsRow } from '../lib/supabase'
import { todayISO } from '../lib/panel'
import { Wordmark } from './Marks'
import PanelLogin, { ArtistAvatar } from './PanelLogin'
import PanelAlerts from './PanelAlerts'
import PanelSchedule from './PanelSchedule'
import { PanelProfile, PanelStudio } from './PanelSettings'
import PanelBookings from './PanelBookings'
import PanelBookingEditor from './PanelBookingEditor'
import '../styles/panel.css'

const sections = [
  { key: 'bookings', title: 'Pedidos', icon: ClipboardList },
  { key: 'schedule', title: 'Agenda', icon: CalendarDays },
  { key: 'profile', title: 'Meu perfil', icon: UserRound },
  { key: 'studio', title: 'Estúdio', icon: Store },
] as const

type Tab = typeof sections[number]['key'] | 'alerts'

type StudioData = {
  artistId: ArtistId
  artistsMap: Record<ArtistId, ArtistProfileRow | undefined>
  settings: StudioSettingsRow | null
  appointments: AppointmentRow[]
  blocks: ScheduleBlockRow[]
  pushSubs: PushSubscriptionRow[]
  endpoint: string | null
}

function discardChanges() {
  return !document.querySelector('.artist-panel [data-dirty="true"]') ||
    window.confirm('Há alterações que ainda não foram salvas. Deseja descartá-las?')
}

export default function ArtistPanel({ close }: { close: () => void }) {
  const [account, setAccount] = useState<string | null>()
  const [incoming] = useState(() => new URLSearchParams(window.location.search).get('pedido'))
  useEffect(() => {
    const url = new URL(window.location.href)
    if (url.searchParams.has('pedido')) {
      url.searchParams.delete('pedido')
      window.history.replaceState(null, '', url.pathname + url.search)
    }
    const { data } = getSupabase().auth.onAuthStateChange((_event, session) => {
      setAccount(session?.user.id ?? null)
    })
    const warn = (event: BeforeUnloadEvent) => {
      if (document.querySelector('.artist-panel [data-dirty="true"]')) event.preventDefault()
    }
    window.addEventListener('beforeunload', warn)
    return () => {
      window.removeEventListener('beforeunload', warn)
      data.subscription.unsubscribe()
    }
  }, [])
  return (
    <div className="artist-panel" role="region" aria-label="Painel dos tatuadores">
      {account === undefined ? <div className="panel-loading" role="status"><LoaderCircle className="panel-spin" /> Verificando acesso…</div>
        : account ? <Workspace key={account} close={close} incoming={incoming} />
          : <PanelLogin close={close} />}
    </div>
  )
}

function Workspace({ close, incoming }: { close: () => void; incoming: string | null }) {
  const [tab, setTab] = useState<Tab>('bookings')
  const [openManual, setOpenManual] = useState(false)
  const [activeCode, setActiveCode] = useState(incoming)
  const [live, setLive] = useState<AppointmentRow | null>(null)
  const [data, setData] = useState<StudioData | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [signingOut, setSigningOut] = useState(false)
  const request = useRef(0)
  const heading = useRef<HTMLHeadingElement>(null)
  const sb = getSupabase()

  const reload = useCallback(async () => {
    const token = ++request.current
    setBusy(true)
    try {
      const [claimed, artists, studio, bookings, blocks, subs, device] = await Promise.all([
        sb.rpc('claim_artist_profile'),
        sb.from('artists').select('*').order('id'),
        sb.from('studio_settings').select('*').eq('id', 1).maybeSingle(),
        sb.from('appointments').select('*').order('appointment_date').order('start_hour'),
        sb.from('schedule_blocks').select('*').gte('block_date', todayISO()).order('block_date'),
        sb.from('push_subscriptions').select('*').order('created_at', { ascending: false }),
        getActiveBrowserSubscription(),
      ])
      if (token !== request.current) return
      if (claimed.error || artists.error || bookings.error || blocks.error || studio.error ||
        (claimed.data !== 'jhonatas' && claimed.data !== 'jeiel')) {
        setError('Não foi possível atualizar os dados do estúdio. Confira a conexão e o acesso da sua conta.')
        return
      }
      const rows = artists.data as ArtistProfileRow[]
      setData({
        artistId: claimed.data,
        artistsMap: { jhonatas: rows.find(a => a.id === 'jhonatas'), jeiel: rows.find(a => a.id === 'jeiel') },
        settings: studio.data as StudioSettingsRow | null,
        appointments: bookings.data as AppointmentRow[],
        blocks: blocks.data as ScheduleBlockRow[],
        pushSubs: (subs.data ?? []) as PushSubscriptionRow[],
        endpoint: device?.endpoint ?? null,
      })
      setError(subs.error ? 'Não foi possível consultar os alertas do celular.' : '')
    } catch {
      if (token === request.current) setError('Não foi possível atualizar os dados. Verifique sua conexão.')
    } finally {
      if (token === request.current) setBusy(false)
    }
  }, [sb])

  const currentDevice = data?.pushSubs.find(sub => sub.endpoint === data.endpoint)
  const artistId = data?.artistId
  const notifyAll = currentDevice?.notify_all_studio
  useEffect(() => { void reload() }, [reload])
  useEffect(() => {
    if (!artistId) return
    const channel = sb.channel('jj-panel-appointments')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'appointments' }, payload => {
        if (payload.eventType === 'INSERT') {
          const row = payload.new as AppointmentRow
          if (row.assigned_artist_id === artistId || notifyAll) {
            playBookingBell()
            setLive(row)
          }
        }
        void reload()
      }).subscribe()
    return () => { void sb.removeChannel(channel) }
  }, [sb, artistId, notifyAll, reload])

  const navigate = (next: Tab, create = false) => {
    if (next !== tab && !discardChanges()) return
    setTab(next)
    setOpenManual(create)
    window.scrollTo({ top: 0, behavior: 'instant' })
    requestAnimationFrame(() => heading.current?.focus({ preventScroll: true }))
  }

  const logout = async () => {
    if (signingOut || !discardChanges()) return
    setSigningOut(true)
    const { error } = await sb.auth.signOut()
    if (error) setError('Não foi possível sair. Verifique sua conexão e tente de novo.')
    setSigningOut(false)
  }

  const alert = error && (
    <div className="panel-notice" role="alert">
      <CircleAlert size={19}/><span>{error}</span>
      <button className="panel-btn" disabled={busy} onClick={reload}><RefreshCw size={16}/> Tentar novamente</button>
    </div>
  )
  if (!data) return (
    <div className="panel-loading">
      {alert || <p role="status"><LoaderCircle className="panel-spin"/>Carregando sua agenda…</p>}
      <button className="entry-back" onClick={close}><ArrowLeft size={17}/>Voltar ao site</button>
      {error && <button className="panel-btn" onClick={logout}>Sair</button>}
    </div>
  )

  const { artistsMap, artistId: me, appointments, blocks, settings } = data
  const name = artistsMap[me]?.name || (me === 'jhonatas' ? 'Jhonatas' : 'Jeiel')
  const phone = cleanWhatsAppDigits(artistsMap[me]?.whatsapp ?? '')
  const partner = artistsMap[me === 'jhonatas' ? 'jeiel' : 'jhonatas']
  const samePhone = partner && phone === cleanWhatsAppDigits(partner.whatsapp ?? '')
  const pending = appointments.filter(a => a.assigned_artist_id === me && a.status === 'pendente').length
  const active = activeCode ? appointments.find(a => a.booking_code === activeCode) : null

  return (
    <div className="panel-workspace">
      <aside className="panel-sidebar">
        <Wordmark href="/" />
        <nav className="panel-tabs" aria-label="Seções do painel">
          {sections.map(({ key, title, icon: Icon }) => (
            <button key={key} aria-pressed={tab === key} onClick={() => navigate(key)}>
              <Icon size={20} /><span>{title}</span>
              {key === 'bookings' && pending > 0 && <span className="panel-count" aria-hidden="true">{pending}</span>}
            </button>
          ))}
        </nav>
        <div className="panel-sidebar-end">
          <button onClick={() => { if (discardChanges()) close() }}><ArrowUpRight size={19}/>Ver site</button>
          <button onClick={logout} disabled={signingOut}><LogOut size={19}/>Sair</button>
        </div>
      </aside>
      <div className="panel-column">
        <header className="panel-topbar">
          <Wordmark href="/" />
          <div className="panel-date"><CalendarDays size={17}/><span>{new Date().toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' })}</span></div>
          <div className="panel-tools">
            <button type="button" className="push-pill" data-active={Boolean(currentDevice)} aria-pressed={tab === 'alerts'}
              onClick={() => navigate('alerts')} aria-label="Alertas do celular" title="Alertas do celular">
              <Bell size={19}/><span>Alertas</span>
            </button>
            <button className="panel-user" onClick={() => navigate('profile')} aria-label={`Meu perfil, ${name}`}>
              <ArtistAvatar id={me} /><span>{name}</span>
            </button>
            <button className="mobile-logout" onClick={logout} disabled={signingOut} aria-label="Sair"><LogOut size={19}/></button>
          </div>
        </header>
        <main className="panel-main">
          <div className="panel-title">
            <h1 ref={heading} tabIndex={-1}>{sections.find(s => s.key === tab)?.title ?? 'Alertas'}</h1>
            {tab === 'bookings' && <button className="panel-btn primary" onClick={() => navigate('schedule', true)}>
              <CalendarPlus size={19}/> Novo agendamento
            </button>}
          </div>
          {alert}
          {live && (
            <div className="panel-notice" role="status">
              <Bell size={20}/>
              <div><strong>Novo pedido de {live.client_name}</strong>
                <p>{artistsMap[live.assigned_artist_id]?.name} · {formatDateShortBR(live.appointment_date).full} às {formatHour(live.start_hour)}</p>
              </div>
              <button className="panel-btn" onClick={() => { setActiveCode(live.booking_code); setLive(null) }}>Abrir pedido</button>
              <button className="panel-icon" aria-label="Dispensar" onClick={() => setLive(null)}><X size={18} /></button>
            </div>
          )}
          {activeCode && !active && !busy && <div className="panel-notice" role="status">
            <span>Este pedido não está mais disponível.</span>
            <button className="panel-icon" onClick={() => setActiveCode(null)} aria-label="Dispensar"><X size={18}/></button>
          </div>}
          <div hidden={tab !== 'bookings'}>
            {(phone.length < 12 || samePhone) && (
              <div className="panel-notice">
                <CircleAlert size={19} />
                <span>{phone.length < 12 ? 'Cadastre seu WhatsApp para receber os pedidos do site.' : 'Use um número de WhatsApp diferente do outro tatuador.'}</span>
                <button className="panel-btn" onClick={() => navigate('profile')}>Configurar WhatsApp</button>
              </div>
            )}
            <PanelBookings appointments={appointments} artistsMap={artistsMap} me={me} onOpen={setActiveCode} />
          </div>
          {tab === 'schedule' && <PanelSchedule myArtistId={me} artistsMap={artistsMap} appointments={appointments}
            blocks={blocks} onReload={reload} onOpenBooking={setActiveCode} openManual={openManual} />}
          {tab === 'profile' && <PanelProfile artistsMap={artistsMap} myArtistId={me} onReload={reload} />}
          {tab === 'studio' && <PanelStudio settings={settings} onReload={reload} />}
          {tab === 'alerts' && <PanelAlerts myArtistId={me} name={name} pushSubs={data.pushSubs}
            currentEndpoint={data.endpoint} loadStudioData={reload} />}
        </main>
      </div>
      {active && <PanelBookingEditor key={active.id} item={active} artistsMap={artistsMap} settings={settings}
        onReload={reload} onClose={() => setActiveCode(null)} />}
    </div>
  )
}
