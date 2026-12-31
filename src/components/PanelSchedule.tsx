import { useLayoutEffect, useRef, useState } from 'react'
import type { SubmitEvent } from 'react'
import {
  ArrowUpRight, CalendarDays, CalendarOff, CheckCircle2, ChevronLeft, ChevronRight,
  Clock3, Coffee, LockKeyhole, Plus, X,
} from 'lucide-react'
import type { ArtistId } from '../data/studio'
import { STATUS_OPTIONS, parseReaisToCents, todayISO } from '../lib/panel'
import { cleanWhatsAppDigits, formatDateShortBR, formatHour, getSupabase } from '../lib/supabase'
import type { AppointmentRow, ArtistProfileRow, ScheduleBlockRow } from '../lib/supabase'
import '../styles/panel-schedule.css'

type ScheduleProps = {
  myArtistId: ArtistId
  artistsMap: Record<ArtistId, ArtistProfileRow | undefined>
  appointments: AppointmentRow[]
  blocks: ScheduleBlockRow[]
  onReload: () => Promise<void>
  onOpenBooking: (code: string) => void
  openManual: boolean
}

type Action =
  | { kind: 'manual'; hour: number }
  | { kind: 'block' }
  | { kind: 'remove'; block: ScheduleBlockRow }

const hours = Array.from({ length: 24 }, (_, i) => i)
const artistNames = { jhonatas: 'Jhonatas', jeiel: 'Jeiel' }
const artistIds = Object.keys(artistNames) as ArtistId[]

function offsetDay(iso: string, days: number) {
  const date = new Date(iso + 'T12:00:00Z')
  date.setUTCDate(date.getUTCDate() + days)
  return date.toISOString().slice(0, 10)
}

function range(start: number, end: number) {
  return start === 0 && end === 24 ? 'Dia inteiro' : formatHour(start) + ' – ' + formatHour(end)
}

function dayAgenda({ artistsMap, appointments, blocks }: ScheduleProps, artist: ArtistId, date: string) {
  const day = new Date(date + 'T12:00:00').getDay()
  const hoursConfig = artistsMap[artist]?.working_hours?.[day]
  const bookings = appointments.filter(a =>
    a.assigned_artist_id === artist && a.appointment_date === date && a.status !== 'cancelado')
  const rests = blocks.filter(b => b.artist_id === artist && b.block_date === date)
  const slots = hours.map(hour => {
    if (bookings.some(a => hour >= a.start_hour && hour < a.start_hour + a.duration_hours)) return 'booked'
    if (rests.some(b => hour >= b.start_hour && hour < b.end_hour)) return 'blocked'
    if (!hoursConfig?.enabled || hour < hoursConfig.start || hour >= hoursConfig.end) return 'off'
    if (hoursConfig.break_start >= 0 && hour >= hoursConfig.break_start && hour < hoursConfig.break_end) return 'break'
    return 'free'
  })
  return { bookings, rests, slots, hoursConfig }
}

export default function PanelSchedule(props: ScheduleProps) {
  const { artistsMap, blocks, myArtistId, onOpenBooking } = props
  const [artist, setArtist] = useState(myArtistId)
  const [date, setDate] = useState(todayISO)
  const [notice, setNotice] = useState('')
  const schedule = useRef<HTMLElement>(null)
  const { bookings, rests, slots, hoursConfig } = dayAgenda(props, artist, date)
  const free = hours.filter(h => slots[h] === 'free')
  const nextHour = free.find(h => date !== todayISO() || h > new Date().getHours()) ?? free[0] ?? 14
  const [action, setAction] = useState<Action | null>(() =>
    props.openManual ? { kind: 'manual', hour: nextHour } : null)

  const changeDay = (next: string, id = artist, message = '') => {
    setDate(next)
    setArtist(id)
    setNotice(message)
    setAction(null)
    if (message) schedule.current?.scrollIntoView({ block: 'start' })
  }

  return (
    <section className="schedule" aria-label="Agenda diária" ref={schedule}>
      <div className="schedule-tools">
        <div className="panel-segment" role="group" aria-label="Escolher tatuador">
          {artistIds.map(id => (
            <button key={id} type="button" aria-pressed={id === artist} onClick={() => changeDay(date, id)}>
              {artistsMap[id]?.name || artistNames[id]}
            </button>
          ))}
        </div>
        <div className="schedule-actions">
          <button type="button" className="panel-btn" onClick={() => setAction({ kind: 'block' })}>
            <CalendarOff size={17}/> Bloquear horário
          </button>
          <button type="button" className="panel-btn primary" onClick={() => setAction({ kind: 'manual', hour: nextHour })}>
            <Plus size={18}/> Novo agendamento
          </button>
        </div>
      </div>

      {notice && <div role="status" className="schedule-notice panel-feedback"><CheckCircle2 size={18}/>{notice}</div>}
      <div className="schedule-grid">
        <div className="panel-box">
          <div className="schedule-date">
            <button className="panel-btn" type="button" aria-label="Dia anterior" disabled={!date}
              onClick={() => changeDay(offsetDay(date, -1))}><ChevronLeft size={18}/></button>
            <input type="date" aria-label="Data da agenda" value={date} onChange={e => changeDay(e.target.value)} />
            <button className="panel-btn" type="button" aria-label="Próximo dia" disabled={!date}
              onClick={() => changeDay(offsetDay(date, 1))}><ChevronRight size={18}/></button>
            <button type="button" className="panel-btn" onClick={() => changeDay(todayISO())}>Hoje</button>
          </div>
          {!date ? <p className="panel-hint">Selecione uma data para ver os horários.</p> : (
            <>
              <div className="schedule-summary" aria-live="polite">
                <h2>{new Date(date + 'T12:00:00').toLocaleDateString('pt-BR', { weekday: 'long' })}</h2>
                <span>{bookings.length} {bookings.length === 1 ? 'sessão' : 'sessões'} · {free.length}h livres</span>
              </div>
              {!artistsMap[artist]?.active && <p className="panel-hint">Agenda online fechada. Você pode marcar sessões manualmente.</p>}
              {!hoursConfig?.enabled && !rests.length && (
                <p className="panel-hint">Sem expediente neste dia. Para atender mesmo assim, escolha “Novo agendamento”.</p>
              )}
              <ul className="schedule-slots">
                {hours.filter(h => slots[h] === 'free' || slots[h] === 'break' ||
                  bookings.some(a => a.start_hour === h) || rests.some(b => b.start_hour === h)).map(h => (
                  <li key={h}>
                    {bookings.filter(a => a.start_hour === h).map(a => (
                      <button className="schedule-slot is-booked" key={a.id} type="button"
                        onClick={() => onOpenBooking(a.booking_code)}>
                        <time>{formatHour(h)}<small>até {formatHour(h + a.duration_hours)}</small></time>
                        <span><strong>{a.client_name}</strong>
                          <small>{STATUS_OPTIONS.find(o => o.value === a.status)?.label} · {a.booking_code}</small>
                        </span>
                        <ArrowUpRight size={18}/>
                        <span className="sr-only">Abrir pedido</span>
                      </button>
                    ))}
                    {rests.filter(b => b.start_hour === h).map(b => (
                      <div className="schedule-slot is-blocked" key={b.id}>
                        <time>{formatHour(h)}<small>até {formatHour(b.end_hour)}</small></time>
                        <span>Bloqueado<small>{b.reason}</small></span>
                        <LockKeyhole size={16}/>
                      </div>
                    ))}
                    {slots[h] === 'break' && (
                      <div className="schedule-slot is-break">
                        <time>{formatHour(h)}</time><span>Intervalo</span><Coffee size={16}/>
                      </div>
                    )}
                    {slots[h] === 'free' && (
                      <button className="schedule-slot is-free" type="button"
                        onClick={() => setAction({ kind: 'manual', hour: h })}>
                        <time><span className="sr-only">Usar horário das </span>{formatHour(h)}</time><span>Livre</span>
                        <span className="schedule-quick"><Plus size={16}/> Agendar</span>
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>

        <aside className="panel-box">
          <h2 className="schedule-side-title"><CalendarDays size={20}/> Bloqueios do estúdio</h2>
          {blocks.length === 0 ? (
            <p className="panel-hint">Nenhum bloqueio programado. Use “Bloquear horário” para reservar uma pausa ou folga.</p>
          ) : (
            <ul className="schedule-blocks">
              {blocks.map(b => (
                <li key={b.id}>
                  <button className="schedule-block-link" type="button" onClick={() => {
                    changeDay(b.block_date, b.artist_id)
                    schedule.current?.scrollIntoView({ block: 'start' })
                  }}>
                    <strong>{formatDateShortBR(b.block_date).full} · {artistsMap[b.artist_id]?.name || artistNames[b.artist_id]}</strong>
                    <span>{range(b.start_hour, b.end_hour)}</span>
                    <small>{b.reason}</small>
                  </button>
                  <button className="panel-btn danger" type="button" onClick={() => setAction({ kind: 'remove', block: b })}>
                    Remover
                  </button>
                </li>
              ))}
            </ul>
          )}
        </aside>
      </div>
      {action && (
        <ScheduleDialog panel={props} action={action} date={date || todayISO()} artist={artist}
          close={() => setAction(null)} onSaved={changeDay}/>
      )}
    </section>
  )
}

type DialogProps = {
  panel: ScheduleProps
  action: Action
  date: string
  artist: ArtistId
  close: () => void
  onSaved: (date: string, id: ArtistId, message: string) => void
}

function ScheduleDialog({ panel, action, date, artist, close, onSaved }: DialogProps) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [selected, setSelected] = useState(artist)
  const [when, setWhen] = useState(date)
  const { slots, hoursConfig } = dayAgenda(panel, selected, when)
  const [start, setStart] = useState(action.kind === 'manual' ? action.hour : hoursConfig?.start ?? 9)
  const [duration, setDuration] = useState(slots[start + 1] === 'free' ? 2 : 1)
  const [end, setEnd] = useState(hoursConfig?.end ?? 19)
  const [allDay, setAllDay] = useState(false)
  const [dirty, setDirty] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [status, setStatus] = useState('confirmado')
  const removing = action.kind === 'remove'
  const manual = action.kind === 'manual'
  const title = manual ? 'Novo agendamento' : removing ? 'Remover bloqueio' : 'Bloquear horário'
  const submitText = manual ? 'Criar agendamento' : removing ? title : allDay ? 'Bloquear dia inteiro' : 'Bloquear período'
  const from = allDay ? 0 : start
  const to = allDay ? 24 : manual ? start + duration : end
  const overlap = slots.slice(from, to)

  useLayoutEffect(() => {
    const el = dialog.current!
    el.showModal()
    return () => el.close()
  }, [])

  const cancel = () => {
    if (!busy && (!dirty || window.confirm('Descartar os dados que você preencheu?'))) close()
  }

  const submit = async (e: SubmitEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (busy) return
    const form = new FormData(e.currentTarget)
    const read = (key: string) => String(form.get(key) ?? '').trim()
    const phone = cleanWhatsAppDigits(read('phone'))
    const price = parseReaisToCents(read('price'))
    if (manual) {
      if (read('name').length < 2) return setError('Informe o nome do cliente.')
      if (phone.length < 12) return setError('Confira o número do WhatsApp com DDD.')
      if (read('price') && price === null) return setError('Use um valor em reais, como 350,00.')
      if (to > 24) return setError('A sessão deve terminar até a meia-noite.')
      if (status !== 'cancelado' && overlap.includes('booked')) return setError('Já existe uma sessão nesse horário. Escolha outro horário ou ajuste a duração.')
    } else if (!removing && to <= from) {
      return setError('O fim do bloqueio deve ser depois do início.')
    }
    setBusy(true)
    setError('')
    let message = ''
    try {
      const sb = getSupabase()
      if (manual) {
        const code = 'JJ-' + Math.random().toString(36).slice(2, 7).toUpperCase()
        const { error } = await sb.from('appointments').insert({
          booking_code: code,
          preferred_artist_id: selected,
          assigned_artist_id: selected,
          routing_reason: 'manual_painel',
          status,
          client_name: read('name'),
          client_whatsapp: phone,
          idea: read('idea'),
          appointment_date: when,
          start_hour: start,
          duration_hours: duration,
          price_cents: price,
          source: 'manual',
        })
        if (error) throw error
        message = `Agendamento ${code} criado para ${read('name')} às ${formatHour(start)}.`
      } else if (removing) {
        const { error } = await sb.from('schedule_blocks').delete().eq('id', action.block.id)
        if (error) throw error
        message = 'Bloqueio removido.'
      } else {
        const { error } = await sb.from('schedule_blocks').insert({
          artist_id: selected, block_date: when, start_hour: from, end_hour: to,
          reason: read('reason') || 'Folga',
        })
        if (error) throw error
        message = allDay ? 'Dia inteiro bloqueado.' : 'Horário bloqueado.'
      }
    } catch {
      setBusy(false)
      setError('Não foi possível salvar. Confira os dados e sua conexão antes de tentar novamente.')
      return
    }
    try {
      await panel.onReload()
    } catch {
      message += ' Atualize a página para ver a agenda mais recente.'
    }
    onSaved(when, selected, message)
  }

  return (
    <dialog ref={dialog} className="panel-dialog schedule-dialog" aria-labelledby="schedule-title"
      onCancel={e => { e.preventDefault(); cancel() }}>
      <form data-dirty={dirty} onSubmit={submit} onChange={() => { setError(''); setDirty(true) }}>
        <header className="panel-dialog-head">
          <h2 id="schedule-title">{title}</h2>
          <button type="button" className="panel-icon" aria-label="Fechar" disabled={busy} onClick={cancel}><X size={18}/></button>
        </header>
        <div className="panel-dialog-body">
          {removing ? (
            <p>Remover “{action.block.reason}” de {panel.artistsMap[action.block.artist_id]?.name || artistNames[action.block.artist_id]} em {formatDateShortBR(action.block.block_date).full} ({range(action.block.start_hour, action.block.end_hour)})?</p>
          ) : (
            <fieldset disabled={busy} className="schedule-fields">
              {manual && (
                <div className="panel-form-grid">
                  <label className="panel-field">Cliente
                    <input name="name" type="text" required minLength={2} placeholder="Nome do cliente" autoComplete="off" />
                  </label>
                  <label className="panel-field">WhatsApp com DDD
                    <input name="phone" type="tel" required placeholder="84 99999-9999" autoComplete="off" />
                  </label>
                </div>
              )}
              <div className="panel-form-grid">
                <label className="panel-field">Tatuador
                  <select value={selected} onChange={e => setSelected(e.target.value as ArtistId)}>
                    {artistIds.map(id => <option value={id} key={id}>{panel.artistsMap[id]?.name || artistNames[id]}</option>)}
                  </select>
                </label>
                <label className="panel-field">Data
                  <input type="date" required value={when} onChange={e => setWhen(e.target.value)} />
                </label>
              </div>
              {!manual && (
                <div className="panel-segment" role="group" aria-label="Duração do bloqueio">
                  <button type="button" aria-pressed={!allDay} onClick={() => setAllDay(false)}>Por período</button>
                  <button type="button" aria-pressed={allDay} onClick={() => { setAllDay(true); setError('') }}>Dia inteiro</button>
                </div>
              )}
              {!allDay && (
                <div className="panel-form-grid">
                  <label className="panel-field">{manual ? 'Hora inicial' : 'De'}
                    <select value={start} onChange={e => setStart(Number(e.target.value))}>
                      {hours.map(h => <option key={h} value={h}>{formatHour(h)}</option>)}
                    </select>
                  </label>
                  {manual ? (
                    <label className="panel-field">Duração
                      <select value={duration} onChange={e => setDuration(Number(e.target.value))}>
                        {Array.from({ length: 10 }, (_, i) => (
                          <option key={i} value={i + 1}>{i + 1} {i ? 'horas' : 'hora'}</option>
                        ))}
                      </select>
                    </label>
                  ) : (
                    <label className="panel-field">Até
                      <select value={end} onChange={e => setEnd(Number(e.target.value))}>
                        {hours.map(h => <option key={h} value={h + 1}>{formatHour(h + 1)}</option>)}
                      </select>
                    </label>
                  )}
                </div>
              )}
              {manual ? (
                <>
                  <div className="panel-form-grid">
                    <label className="panel-field">Status inicial
                      <select value={status} onChange={e => setStatus(e.target.value)}>
                        {STATUS_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
                      </select>
                    </label>
                    <label className="panel-field">Valor (R$)
                      <input type="text" name="price" inputMode="decimal" placeholder="Opcional" />
                    </label>
                  </div>
                  <label className="panel-field">Projeto ou observação
                    <input name="idea" type="text" placeholder="Leão no antebraço, 15 cm" />
                  </label>
                  {status === 'confirmado' && <p className="panel-hint">A sessão confirmada libera o passe VIP do cliente.</p>}
                </>
              ) : (
                <label className="panel-field">Motivo
                  <input name="reason" type="text" placeholder="Folga" />
                </label>
              )}
              {when && to > from && (
                <div className="schedule-preview">
                  <Clock3 size={17}/>{formatDateShortBR(when).full} · {range(from, to)}
                </div>
              )}
              {overlap.includes('booked') && !manual && (
                <p className="panel-hint">Há sessões nesse período. O bloqueio impede novas reservas, mas mantém os agendamentos existentes.</p>
              )}
              {manual && !overlap.includes('booked') && overlap.some(s => s !== 'free') && (
                <p className="panel-hint">{overlap.includes('blocked') ? 'Atenção, o horário inclui um bloqueio.' : 'O horário inclui um intervalo ou está fora do expediente.'}</p>
              )}
            </fieldset>
          )}
        </div>
        <footer className="panel-dialog-foot">
          {error && <p className="panel-error" role="alert">{error}</p>}
          <button type="button" className="panel-btn" disabled={busy} onClick={cancel}>Cancelar</button>
          <button type="submit" className={removing ? 'panel-btn danger' : 'panel-btn primary'} disabled={busy}>
            {busy ? 'Salvando…' : submitText}
          </button>
        </footer>
      </form>
    </dialog>
  )
}
