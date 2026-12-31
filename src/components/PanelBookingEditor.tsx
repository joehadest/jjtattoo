import { useLayoutEffect, useRef, useState } from 'react'
import { ArrowUpRight, Check, ChevronRight, LockKeyhole, MessageCircle, Save, Trash2, X } from 'lucide-react'
import { STATUS_OPTIONS, parseReaisToCents } from '../lib/panel'
import { triggerTransferPush } from '../lib/push'
import { buildWhatsAppLink, fillMessageTemplate, formatBRL, formatDateShortBR, formatHour, getSupabase, vipPassUrl } from '../lib/supabase'
import type { AppointmentRow, ArtistProfileRow, BookingStatus, StudioSettingsRow } from '../lib/supabase'
import type { ArtistId } from '../data/studio'

type Props = {
  item: AppointmentRow
  artistsMap: Record<ArtistId, ArtistProfileRow | undefined>
  settings: StudioSettingsRow | null
  onReload: () => Promise<void>
  onClose: () => void
}
const messages = {
  tpl_quote: { title: 'Orçamento + Pix', status: 'aguardando_sinal' },
  tpl_confirm: { title: 'Confirmar + liberar VIP', status: 'confirmado' },
  tpl_reminder: { title: 'Lembrete de 24 horas', status: undefined },
  tpl_aftercare: { title: 'Pós-tatuagem', status: 'concluido' },
} as const
type Template = keyof typeof messages
type Section = 'Sessão' | 'Orçamento' | 'WhatsApp'

function inputValue(cents: number | null) {
  return cents == null ? '' : (cents / 100).toFixed(2).replace('.', ',')
}

function editable(item: AppointmentRow) {
  return {
    status: item.status, assigned_artist_id: item.assigned_artist_id,
    appointment_date: item.appointment_date, start_hour: item.start_hour, duration_hours: item.duration_hours,
    price: inputValue(item.price_cents), deposit: inputValue(item.deposit_cents), deposit_paid: item.deposit_paid,
    client_note_from_artist: item.client_note_from_artist || '', artist_notes: item.artist_notes || '',
  }
}

export default function PanelBookingEditor({ item, artistsMap, settings, onReload, onClose }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const body = useRef<HTMLDivElement>(null)
  const [section, setSection] = useState<Section>('Sessão')
  const [template, setTemplate] = useState<Template>(
    item.status === 'confirmado' ? 'tpl_reminder' : item.status === 'concluido' ? 'tpl_aftercare' :
      item.status === 'aguardando_sinal' || item.status === 'orcamento' ? 'tpl_confirm' : 'tpl_quote'
  )
  const [draft, setDraft] = useState<Partial<ReturnType<typeof editable>>>({})
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [feedback, setFeedback] = useState('')
  const initial = editable(item)
  // Live updates can change untouched fields while the artist is editing.
  const data = { ...initial, ...draft }
  const dirty = Object.keys(draft).length > 0
  const artist = artistsMap[data.assigned_artist_id]
  const total = parseReaisToCents(data.price)
  const deposit = parseReaisToCents(data.deposit)
  const pass = vipPassUrl(item.access_token)
  const next = messages[template].status ?? data.status
  const text = fillMessageTemplate(settings?.[template] ||
    'Olá, {cliente}! Aqui é {artista} da JJ Tattoo ({codigo}). Veja sua ficha em {link_vip}', {
    cliente: item.client_name, artista: artist?.name ?? data.assigned_artist_id, codigo: item.booking_code,
    data: data.appointment_date ? formatDateShortBR(data.appointment_date).full : 'A combinar',
    hora: formatHour(data.start_hour), valor: formatBRL(total), sinal: formatBRL(deposit),
    pix: artist?.pix_key || '(informar Pix)', link_vip: pass,
  })

  useLayoutEffect(() => {
    const element = dialog.current!
    element.showModal()
    return () => element.close()
  }, [])
  function switchTo(to: Section) {
    setSection(to)
    setFeedback('')
    setError('')
    body.current?.scrollTo(0, 0)
  }
  function update(change: Partial<typeof initial>) {
    const edited = { ...draft, ...change }
    for (const key of Object.keys(change) as (keyof typeof initial)[]) {
      if (edited[key] === initial[key]) delete edited[key]
    }
    setDraft(edited)
    setFeedback('')
    setError('')
  }
  function close() {
    if (!busy && (!dirty || window.confirm('Fechar o pedido e descartar as alterações não salvas?'))) onClose()
  }
  async function save(status: BookingStatus) {
    if (busy) return
    setFeedback('')
    setError('')
    if (!data.appointment_date || data.start_hour + data.duration_hours > 24) {
      switchTo('Sessão')
      setError('Informe a data e escolha um horário que termine até meia-noite.')
      return
    }
    const { price, deposit: amount, ...fields } = data
    if ((price.trim() && total == null) || (amount.trim() && deposit == null) || (deposit ?? 0) > (total ?? Infinity)) {
      switchTo('Orçamento')
      setError('Use valores como 450,00. O sinal não pode ser maior que o total.')
      return
    }
    setBusy(true)
    try {
      const changed = Object.entries(fields).filter(([key, value]) => value !== initial[key as keyof typeof initial])
      const patch: Partial<AppointmentRow> = Object.fromEntries(changed)
      if (status !== item.status) patch.status = status
      if (price !== initial.price) patch.price_cents = total
      if (amount !== initial.deposit) patch.deposit_cents = deposit
      const { error } = await getSupabase().from('appointments').update(patch).eq('id', item.id)
      if (error) {
        setError(error.code === '23P01' || error.code === '23505' ? 'Horário ocupado. Escolha outra hora na aba Sessão.' :
          'Não foi possível salvar. Confira os dados e tente novamente.')
        return
      }
      const transferred = data.assigned_artist_id !== item.assigned_artist_id
      if (transferred) void triggerTransferPush(item.id)
      await onReload()
      setDraft({})
      setFeedback(transferred ? 'Pedido transferido.' : 'Alterações salvas.')
    } finally { setBusy(false) }
  }
  async function remove() {
    if (busy || !window.confirm(`Excluir definitivamente o pedido ${item.booking_code} de ${item.client_name}? Esta ação não pode ser desfeita.`)) return
    setBusy(true)
    setFeedback('')
    try {
      const { error } = await getSupabase().from('appointments').delete().eq('id', item.id)
      if (error) { setError('Não foi possível excluir o pedido. Tente novamente.'); return }
      onClose()
      await onReload()
    } finally { setBusy(false) }
  }

  const whatsapp = section === 'WhatsApp'
  function primaryAction() {
    if (dirty || busy || (whatsapp && item.status !== next)) {
      return <button className="panel-btn primary" disabled={busy} onClick={() => save(whatsapp ? next : data.status)}>
        <Save size={17}/> {busy ? 'Salvando…' : whatsapp ? 'Salvar e preparar envio' : 'Salvar alterações'}
      </button>
    }
    if (whatsapp) {
      return <a className="panel-btn primary" href={buildWhatsAppLink(item.client_whatsapp, text)} target="_blank" rel="noopener noreferrer">
        Abrir WhatsApp <ArrowUpRight size={17}/></a>
    }
    if (section === 'Orçamento') {
      return <button className="panel-btn primary" onClick={() => {
        setTemplate(data.deposit_paid ? 'tpl_confirm' : 'tpl_quote')
        switchTo('WhatsApp')
      }}><MessageCircle size={17}/> {data.deposit_paid ? 'Preparar confirmação' : 'Preparar orçamento'}</button>
    }
    const billing = ['pendente','orcamento','aguardando_sinal'].includes(item.status)
    const nextStep = billing ? item.status === 'pendente' ? 'Fazer orçamento' : 'Conferir sinal'
      : item.status === 'confirmado' ? 'Preparar lembrete' : 'Ver mensagens'
    return <button className="panel-btn primary" onClick={() => {
      if (item.status === 'confirmado') setTemplate('tpl_reminder')
      switchTo(billing ? 'Orçamento' : 'WhatsApp')
    }}>{nextStep} <ChevronRight size={16}/></button>
  }
  return (
    <dialog ref={dialog} className="panel-dialog order-dialog" aria-labelledby="order-title" data-dirty={dirty}
      onCancel={event => { event.preventDefault(); close() }}
      onClick={event => { if (event.target === dialog.current) close() }}>
      <header className="panel-dialog-head">
        <div><span className="panel-hint">{item.booking_code} · {item.client_whatsapp}</span>
          <h2 id="order-title">{item.client_name}</h2></div>
        <button className="panel-icon" onClick={close} disabled={busy} aria-label="Fechar pedido"><X size={21}/></button>
      </header>
      <div className="order-sections" role="group" aria-label="Detalhes do pedido">
        {(['Sessão','Orçamento','WhatsApp'] as const).map(s =>
          <button key={s} aria-pressed={section === s} disabled={busy} onClick={() => switchTo(s)}>{s}</button>)}
      </div>
      <div ref={body} className="panel-dialog-body">
        <fieldset disabled={busy} className="order-fields">
          {section === 'Sessão' && <>
            <div className="order-project">
              <h3>{[item.body_part, item.size_cm].filter(Boolean).join(' · ') || 'Projeto'}</h3>
              {item.idea && <p>{item.idea}</p>}
              {item.artwork_title && <p className="panel-hint">Referência da galeria · {item.artwork_title}</p>}
              {item.reference_urls?.length > 0 && <div className="ref-thumbs">
                {item.reference_urls.map((url, i) => (
                  <a key={url} href={url} target="_blank" rel="noopener noreferrer" className="ref-thumb">
                    <img src={url} alt={`Referência ${i + 1}`} />
                  </a>
                ))}
              </div>}
            </div>
            <div className="panel-form-grid">
              <label className="panel-field">Status
                <select value={data.status} onChange={e => update({ status: e.target.value as BookingStatus })}>
                  {STATUS_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
                </select>
              </label>
              <label className="panel-field">Tatuador responsável
                <select value={data.assigned_artist_id} onChange={e => update({ assigned_artist_id: e.target.value as ArtistId })}>
                  <option value="jhonatas">Jhonatas</option><option value="jeiel">Jeiel</option>
                </select>
              </label>
            </div>
            {data.assigned_artist_id !== item.assigned_artist_id ? <p className="panel-hint">Ao salvar, o pedido será transferido para {artist?.name ?? data.assigned_artist_id}.</p>
              : !['escolha_cliente','manual_painel'].includes(item.routing_reason) && <p className="panel-hint">Tatuador escolhido automaticamente pela disponibilidade.</p>}
            <div className="order-time">
              <label className="panel-field">Data da sessão
                <input type="date" value={data.appointment_date} onChange={e => update({ appointment_date: e.target.value })}/>
              </label>
              <label className="panel-field">Início
                <select value={data.start_hour} onChange={e => update({ start_hour: Number(e.target.value) })}>
                  {Array.from({ length: 24 }, (_, h) => <option value={h} key={h}>{formatHour(h)}</option>)}
                </select>
              </label>
              <label className="panel-field">Duração
                <select value={data.duration_hours} onChange={e => update({ duration_hours: Number(e.target.value) })}>
                  {Array.from({ length: 12 }, (_, i) => <option key={i} value={i+1}>{i+1} {i ? 'horas' : 'hora'}</option>)}
                </select>
              </label>
            </div>
            <label className="panel-field">Orientação para o cliente no passe VIP
              <textarea rows={2} value={data.client_note_from_artist} onChange={e => update({ client_note_from_artist: e.target.value })}/>
            </label>
            <label className="panel-field"><span><LockKeyhole size={14}/> Anotações internas da equipe</span>
              <textarea rows={2} value={data.artist_notes} onChange={e => update({ artist_notes: e.target.value })}/>
            </label>
            <a className="panel-btn" href={pass} target="_blank" rel="noopener noreferrer">Ver passe VIP <ArrowUpRight size={16}/></a>
          </>}
          {section === 'Orçamento' && <>
            <div className="panel-form-grid">
              <label className="panel-field">Valor total (R$)
                <input inputMode="decimal" placeholder="450,00" value={data.price} onChange={e => update({ price: e.target.value })}/>
              </label>
              <label className="panel-field">Valor do sinal (R$)
                <input inputMode="decimal" placeholder="100,00" value={data.deposit} onChange={e => update({ deposit: e.target.value })}/>
              </label>
            </div>
            <label className="panel-checkbox">
              <input type="checkbox" checked={data.deposit_paid} onChange={e => update({ deposit_paid: e.target.checked })}/> Sinal pago
            </label>
            <div className="order-project">
              <span className="panel-hint">Valor a receber</span>
              <strong>{formatBRL(total === null ? null : Math.max(0, total - (data.deposit_paid ? deposit ?? 0 : 0)))}</strong>
              <p>Pix de {artist?.name ?? data.assigned_artist_id} · {artist?.pix_key || 'Não cadastrado'}</p>
            </div>
          </>}
          {whatsapp && <>
            <label className="panel-field">Mensagem para o cliente
              <select value={template} onChange={e => { setTemplate(e.target.value as Template); setFeedback(''); setError('') }}>
                {Object.entries(messages).map(([id, message]) => <option key={id} value={id}>{message.title}</option>)}
              </select>
            </label>
            <div className="order-project">
              <span className="panel-hint">Prévia da mensagem</span>
              <p>{text}</p>
            </div>
            {template === 'tpl_quote' && (!artist?.pix_key || total === null) &&
              <p className="panel-hint">Confira o valor total e a chave Pix antes de enviar.</p>}
            {next !== item.status && <p>Ao salvar, o status muda para <strong>{STATUS_OPTIONS.find(o => o.value === next)?.label}</strong>.</p>}
            <p className="panel-hint">Você revisa a mensagem aqui e faz o envio no WhatsApp.</p>
          </>}
        </fieldset>
      </div>
      <footer className="panel-dialog-foot">
        {error && <p className="panel-error" role="alert">{error}</p>}
        {feedback && <p role="status" className="panel-feedback"><Check size={16}/>{feedback}</p>}
        {section === 'Sessão' && <button className="panel-btn danger" onClick={remove} disabled={busy}><Trash2 size={16}/>Excluir</button>}
        {primaryAction()}
      </footer>
    </dialog>
  )
}
