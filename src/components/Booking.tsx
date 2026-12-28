import { useEffect, useMemo, useState } from 'react'
import type { ChangeEvent, FormEvent } from 'react'
import { residents, studio } from '../data/studio'
import type { ArtistId } from '../data/studio'
import { channels, messageFor } from '../lib/contact'
import type { Project } from '../lib/contact'
import { playWatchDetent } from '../lib/sound'
import { triggerBookingPush } from '../lib/push'
import {
  buildWhatsAppLink,
  fetchPublicAvailability,
  formatDateShortBR,
  formatHour,
  getSupabase,
  uploadReferenceFiles,
  vipPassUrl,
} from '../lib/supabase'
import type { CreatedBookingResponse, PublicAvailability } from '../lib/supabase'
import { Arrow, Star } from './Marks'
import { Dialog } from './Dialog'
import { Photo } from './Photo'

const BODY_PARTS = [
  '',
  'Antebraço',
  'Braço / Ombro',
  'Peito',
  'Costas',
  'Perna / Panturrilha',
  'Mão / Pulso',
  'Pescoço / Costela',
  'Outra região',
]

const SIZES = [
  '',
  'Até 7 cm (Pequena)',
  '8 a 15 cm (Média)',
  '16 a 25 cm (Grande)',
  'Fechamento / Projeto maior',
]

const ROUTING_LABELS: Record<string, string> = {
  escolha_cliente: 'Artista escolhido por você',
  unico_disponivel: 'Artista disponível neste horário',
  mais_vagas: 'Direcionado ao artista com agenda mais livre',
  sorteio_empate: 'Agenda equilibrada entre os residentes',
}

export function Booking({
  project,
  close,
  openPass,
  liveArtists,
}: {
  project: Project
  close: () => void
  openPass?: (token: string) => void
  liveArtists?: PublicAvailability['artists']
}) {
  const { artwork } = project
  const [artist, setArtist] = useState<ArtistId | undefined>(project.artist)
  const [availability, setAvailability] = useState<PublicAvailability | null>(null)
  const [loadingSlots, setLoadingSlots] = useState(true)
  const [attempt, setAttempt] = useState(0)
  const [selectedDate, setSelectedDate] = useState('')
  const [selectedHour, setSelectedHour] = useState<number | null>(null)
  const [bodyPart, setBodyPart] = useState('')
  const [sizeCm, setSizeCm] = useState('')
  const [idea, setIdea] = useState('')
  const [clientName, setClientName] = useState('')
  const [clientWhatsapp, setClientWhatsapp] = useState('')
  const [files, setFiles] = useState<File[]>([])
  const [previews, setPreviews] = useState<string[]>([])
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [created, setCreated] = useState<CreatedBookingResponse | null>(null)
  const [copied, setCopied] = useState<'copied' | 'manual' | null>(null)
  const [tieBreak] = useState<0 | 1>(() => (Math.random() < 0.5 ? 0 : 1))

  useEffect(() => {
    let alive = true
    setLoadingSlots(true)
    void fetchPublicAvailability(14).then(data => {
      if (!alive) return
      setAvailability(data)
      setLoadingSlots(false)
    })
    return () => { alive = false }
  }, [attempt])

  useEffect(() => {
    const urls = files.map(f => URL.createObjectURL(f))
    setPreviews(urls)
    return () => { urls.forEach(u => URL.revokeObjectURL(u)) }
  }, [files])

  const openDays = useMemo(() => {
    const key = artist ?? 'any'
    return availability?.days.filter(d => d[key].length > 0) ?? []
  }, [availability, artist])

  useEffect(() => {
    if (!openDays.length) {
      setSelectedDate('')
      setSelectedHour(null)
      return
    }
    const currentValid = openDays.find(d => d.date === selectedDate)
    const activeDay = currentValid ?? openDays[0]
    if (activeDay.date !== selectedDate) {
      setSelectedDate(activeDay.date)
    }
    const key = artist ?? 'any'
    const hours = activeDay[key]
    if (selectedHour === null || !hours.includes(selectedHour)) {
      setSelectedHour(hours[0] ?? null)
    }
  }, [openDays, artist, selectedDate, selectedHour])

  const activeHours = useMemo(() => {
    const day = openDays.find(d => d.date === selectedDate)
    if (!day) return []
    return day[artist ?? 'any']
  }, [openDays, selectedDate, artist])

  const { whatsapp, instagram, routedArtistId } = channels(artist, availability?.artists ?? liveArtists, tieBreak)
  const message = messageFor(
    { artist, artwork },
    idea,
    {
      clientName,
      bodyPart,
      sizeCm,
      date: selectedDate || undefined,
      hour: selectedHour,
    }
  )
  const directLink = (whatsapp ?? 'https://wa.me/') + '?text=' + encodeURIComponent(message)

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(message)
      setCopied('copied')
    } catch {
      setCopied('manual')
    }
  }

  const onPickFiles = (e: ChangeEvent<HTMLInputElement>) => {
    const incoming = Array.from(e.target.files ?? [])
    if (!incoming.length) return
    setFiles(prev => [...prev, ...incoming].slice(0, 3))
    e.target.value = ''
  }

  const removeFile = (idx: number) => {
    setFiles(prev => prev.filter((_, i) => i !== idx))
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (submitting || loadingSlots || !availability) return
    setError(null)
    if (clientName.trim().length < 2) {
      setError('Informe seu nome para registrar o horário.')
      return
    }
    if (clientWhatsapp.replace(/\D/g, '').length < 10) {
      setError('Informe seu WhatsApp com DDD (ex.: 84 99999-9999).')
      return
    }
    if (!selectedDate || selectedHour === null) {
      setError('Escolha um dia e horário disponíveis.')
      return
    }

    setSubmitting(true)
    try {
      const refUrls = files.length ? await uploadReferenceFiles(files) : []
      const sb = getSupabase()
      const { data, error: rpcErr } = await sb.rpc('create_booking_request', {
        p_preferred_artist: artist ?? null,
        p_client_name: clientName.trim(),
        p_client_whatsapp: clientWhatsapp,
        p_date: selectedDate,
        p_hour: selectedHour,
        p_body_part: bodyPart,
        p_size_cm: sizeCm,
        p_idea: idea.trim(),
        p_artwork_id: artwork?.id ?? null,
        p_artwork_title: artwork?.title ?? null,
        p_reference_urls: refUrls,
      })

      if (rpcErr || !data) {
        throw new Error(rpcErr?.message || 'Não foi possível concluir a reserva agora.')
      }

      const result = data as CreatedBookingResponse
      void triggerBookingPush(result.access_token)
      playWatchDetent(2)
      setCreated(result)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao registrar seu pedido.')
    } finally {
      setSubmitting(false)
    }
  }

  if (created) {
    const passLink = vipPassUrl(created.access_token)
    const finalMsg = messageFor(
      { artist: created.assigned_artist_id, artwork },
      idea,
      {
        clientName,
        bodyPart,
        sizeCm,
        date: created.appointment_date,
        hour: created.start_hour,
        bookingCode: created.booking_code,
        vipUrl: passLink,
      }
    )
    const waUrl = buildWhatsAppLink(created.artist_whatsapp, finalMsg)
    const fmt = formatDateShortBR(created.appointment_date)

    return (
      <Dialog close={close} labelledBy="booking-title" className="booking booking-wide">
        <div className="eyebrow flex items-center"><Star/>Solicitação registrada</div>
        <h2 id="booking-title">{created.booking_code}</h2>
        <p className="body-copy">
          Pré-reserva enviada para <strong>{created.assigned_artist_name}</strong> em{' '}
          <strong>{fmt.full} às {formatHour(created.start_hour)}</strong>.
        </p>
        <div className="routing-pill index">
          {ROUTING_LABELS[created.routing_reason] ?? 'Horário pré-reservado'}
        </div>

        <a
          href={waUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="button primary"
        >
          Enviar no WhatsApp de {created.assigned_artist_name} <Arrow size={20}/>
        </a>

        <p className="help">
          {created.artist_whatsapp
            ? `Toque acima para iniciar a conversa direta com ${created.assigned_artist_name} e combinar o orçamento e o sinal.`
            : `Toque acima e selecione o contato de ${created.assigned_artist_name} no WhatsApp para enviar os detalhes da pré-reserva.`}
          {' '}Assim que ele confirmar, seu Passe VIP libera todas as orientações da sessão.
        </p>

        <div className="alternative">
          {openPass ? (
            <button
              type="button"
              className="text-link"
              onClick={() => { close(); openPass(created.access_token) }}
            >
              Abrir meu Cartão de Sessão VIP <Arrow size={15}/>
            </button>
          ) : (
            <a href={passLink} className="text-link">
              Abrir meu Cartão de Sessão VIP <Arrow size={15}/>
            </a>
          )}
        </div>
      </Dialog>
    )
  }

  return (
    <Dialog close={close} labelledBy="booking-title" className="booking booking-wide">
      <form onSubmit={handleSubmit} noValidate>
        <div className="eyebrow flex items-center"><Star/>Agendamento online</div>
        <h2 id="booking-title">{studio.booking.title}</h2>
        <p className="body-copy">{studio.booking.intro}</p>

        {artwork && (
          <div className="reference">
            <Photo file={artwork.id} alt="" width={50} height={57} displaySize="56px"/>
            <div><span className="index">Referência</span><p>{artwork.title}</p></div>
          </div>
        )}

        <fieldset>
          <legend className="index">Preferência de artista</legend>
          <div className="artist-choice flex">
            {[...residents, { id: undefined, name: 'Sem preferência' }].map(option => (
              <label key={option.name}>
                <input
                  type="radio"
                  name="artista"
                  className="sr-only"
                  value={option.id ?? ''}
                  checked={option.id === artist}
                  onChange={() => {
                    playWatchDetent(1)
                    setArtist(option.id)
                    setCopied(null)
                  }}
                />
                <span>{option.name}</span>
              </label>
            ))}
          </div>
          {!artist && (
            <p className="routing-note">
              Direcionamento automático para o tatuador com mais horários livres (ou sorteio equilibrado em caso de empate).
            </p>
          )}
        </fieldset>

        <div className="schedule-picker">
          <div className="picker-head">
            <span className="index">Dia &amp; horário (de hora em hora)</span>
            {loadingSlots && <span className="index">Sincronizando agenda…</span>}
          </div>

          {loadingSlots ? null : !availability ? (
            <div role="alert">
              <p className="routing-note">Não foi possível consultar a agenda. Tente novamente ou fale pelo WhatsApp.</p>
              <button type="button" className="text-link" onClick={() => setAttempt(n => n + 1)}>Tentar novamente</button>
            </div>
          ) : openDays.length > 0 ? (
            <>
              <div className="date-strip" role="group" aria-label="Escolha o dia da sessão">
                {openDays.slice(0, 10).map(day => {
                  const f = formatDateShortBR(day.date)
                  const active = day.date === selectedDate
                  return (
                    <button
                      type="button"
                      key={day.date}
                      className="date-chip"
                      aria-pressed={active}
                      onClick={() => { playWatchDetent(0); setSelectedDate(day.date) }}
                    >
                      <small className="index">{f.weekday}</small>
                      <strong>{f.dayMonth}</strong>
                    </button>
                  )
                })}
              </div>

              <div className="hour-grid" role="group" aria-label="Escolha o horário da sessão">
                {activeHours.map(h => (
                  <button
                    type="button"
                    key={h}
                    className="hour-chip index"
                    aria-pressed={h === selectedHour}
                    onClick={() => { playWatchDetent(1); setSelectedHour(h) }}
                  >
                    {formatHour(h)}
                  </button>
                ))}
              </div>
            </>
          ) : (
            <p className="routing-note">Nenhum horário livre nos próximos dias — chame diretamente pelo WhatsApp abaixo.</p>
          )}
        </div>

        <div className="brief-row">
          <div>
            <label htmlFor="body-part" className="index block">Região do corpo</label>
            <select id="body-part" value={bodyPart} onChange={e => setBodyPart(e.target.value)}>
              <option value="">Selecionar local…</option>
              {BODY_PARTS.filter(Boolean).map(bp => <option key={bp} value={bp}>{bp}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="tattoo-size" className="index block">Tamanho aprox.</label>
            <select id="tattoo-size" value={sizeCm} onChange={e => setSizeCm(e.target.value)}>
              <option value="">Selecionar escala…</option>
              {SIZES.filter(Boolean).map(sz => <option key={sz} value={sz}>{sz}</option>)}
            </select>
          </div>
        </div>

        <label htmlFor="idea" className="index block">Sua ideia</label>
        <textarea
          id="idea"
          placeholder={studio.booking.placeholder}
          rows={3}
          maxLength={600}
          value={idea}
          onChange={e => { setIdea(e.target.value); setCopied(null) }}
        />

        <div className="ref-upload">
          <div className="ref-upload-bar">
            <label htmlFor="ref-files" className="ref-upload-btn index">
              + Anexar referências ({files.length}/3)
            </label>
            <input
              id="ref-files"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              multiple
              className="sr-only"
              onChange={onPickFiles}
              disabled={files.length >= 3}
            />
          </div>
          {previews.length > 0 && (
            <div className="ref-thumbs">
              {previews.map((src, idx) => (
                <div key={src} className="ref-thumb">
                  <img src={src} alt={`Referência ${idx + 1}`} />
                  <button
                    type="button"
                    onClick={() => removeFile(idx)}
                    aria-label={`Remover referência ${idx + 1}`}
                  >
                    ×
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="brief-row">
          <div>
            <label htmlFor="client-name" className="index block">Seu nome</label>
            <input
              id="client-name"
              type="text"
              placeholder="Como podemos te chamar?"
              maxLength={100}
              value={clientName}
              onChange={e => setClientName(e.target.value)}
            />
          </div>
          <div>
            <label htmlFor="client-phone" className="index block">Seu WhatsApp</label>
            <input
              id="client-phone"
              type="tel"
              placeholder="(84) 99999-9999"
              maxLength={22}
              value={clientWhatsapp}
              onChange={e => setClientWhatsapp(e.target.value)}
            />
          </div>
        </div>

        {error && <p className="booking-error" role="alert">{error}</p>}

        <button type="submit" className="button primary" disabled={submitting || loadingSlots || selectedHour === null}>
          {submitting ? 'Registrando horário…' : 'Reservar horário'}
          <Arrow size={20}/>
        </button>

        <p className="help">
          {artist
            ? `Pré-reserva direta na agenda de ${residents.find(r => r.id === artist)?.name}.`
            : routedArtistId
              ? 'Na pré-reserva ou no WhatsApp direto, o sistema direciona automaticamente para quem tem mais vagas (ou sorteio equilibrado).'
              : 'Depois da pré-reserva, você envia os detalhes diretamente ao tatuador atribuído pelo WhatsApp.'}
        </p>

        <div className="alternative">
          <a href={directLink} target="_blank" rel="noopener noreferrer" className="text-link">
            Continuar no WhatsApp <Arrow size={15}/>
          </a>
          <button type="button" className="text-link" onClick={copy} aria-live="polite">
            {copied === 'copied' ? 'Mensagem copiada' : 'Copiar mensagem'}
          </button>
          {instagram && (
            <a href={instagram} className="text-link" target="_blank" rel="noopener noreferrer">
              Instagram <Arrow size={16}/>
            </a>
          )}
        </div>

        {copied === 'manual' && (
          <textarea
            aria-label="Selecione e copie a mensagem"
            readOnly
            value={message}
            onFocus={e => e.target.select()}
            rows={4}
          />
        )}
      </form>
    </Dialog>
  )
}
