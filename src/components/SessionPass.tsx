import { useCallback, useEffect, useState } from 'react'
import {
  buildWhatsAppLink,
  downloadSessionICS,
  formatBRL,
  formatDateShortBR,
  formatHour,
  getSupabase,
} from '../lib/supabase'
import type { BookingPassData, BookingStatus } from '../lib/supabase'
import { Arrow, Star } from './Marks'
import { Dialog } from './Dialog'

const STATUS_META: Record<BookingStatus, { label: string; step: number; summary: string }> = {
  pendente: {
    label: 'Em análise',
    step: 1,
    summary: 'Seu pedido chegou para o tatuador. Combine os detalhes e o orçamento pelo WhatsApp.',
  },
  orcamento: {
    label: 'Orçamento enviado',
    step: 2,
    summary: 'Confira o valor acordado e envie o comprovante do sinal no WhatsApp para travar o horário.',
  },
  aguardando_sinal: {
    label: 'Aguardando sinal',
    step: 2,
    summary: 'Assim que o tatuador confirmar o sinal, seu Passe VIP com preparo e agenda será liberado.',
  },
  confirmado: {
    label: 'Sessão confirmada · VIP',
    step: 3,
    summary: 'Tudo certo para a sua tattoo! Confira abaixo o endereço, rota e preparo da pele.',
  },
  concluido: {
    label: 'Tattoo concluída',
    step: 4,
    summary: 'Obrigado pela confiança! Siga as recomendações de cicatrização abaixo.',
  },
  cancelado: {
    label: 'Cancelado / Reagendar',
    step: 0,
    summary: 'Esta reserva foi encerrada. Fale com o tatuador se quiser escolher uma nova data.',
  },
}

export default function SessionPass({
  token,
  close,
}: {
  token: string
  close: () => void
}) {
  const [pass, setPass] = useState<BookingPassData | null>(null)
  const [loading, setLoading] = useState(true)
  const [pixCopied, setPixCopied] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    const sb = getSupabase()
    const { data } = await sb.rpc('get_booking_pass', { p_token: token })
    setPass((data as BookingPassData | null) ?? null)
    setLoading(false)
  }, [token])

  useEffect(() => {
    void load()
  }, [load])

  const copyPix = async (pix: string) => {
    try {
      await navigator.clipboard.writeText(pix)
      setPixCopied(true)
      window.setTimeout(() => setPixCopied(false), 2400)
    } catch {
      // ignore
    }
  }

  return (
    <Dialog close={close} labelledBy="pass-title" className="booking booking-wide session-pass-modal">
      {loading ? (
        <div className="pass-loading">
          <div className="eyebrow flex items-center"><Star/>Cartão da sessão</div>
          <h2 id="pass-title">Carregando ficha…</h2>
        </div>
      ) : !pass ? (
        <div className="pass-loading">
          <div className="eyebrow flex items-center"><Star/>Cartão não encontrado</div>
          <h2 id="pass-title">Link inválido</h2>
          <p className="body-copy">Confira se o link enviado pelo estúdio está completo.</p>
        </div>
      ) : (() => {
        const meta = STATUS_META[pass.status]
        const fmt = formatDateShortBR(pass.appointment_date)
        const endHour = pass.start_hour + Math.max(1, pass.duration_hours)
        const waMsg = `Olá, ${pass.artist.name}! Estou falando sobre minha sessão ${pass.booking_code} (${fmt.full} às ${formatHour(pass.start_hour)}).`
        const waLink = buildWhatsAppLink(pass.artist.whatsapp, waMsg)

        return (
          <div className="pass-card">
            <div className="pass-header">
              <div className="eyebrow flex items-center"><Star/>Passe de Sessão · {pass.booking_code}</div>
              <span className={`status-badge status-${pass.status} index`}>{meta.label}</span>
            </div>

            <h2 id="pass-title">{pass.client_name}</h2>
            <p className="body-copy">{meta.summary}</p>

            {meta.step > 0 && (
              <ol className="pass-timeline index" aria-label="Etapa da reserva">
                <li data-done={meta.step >= 1}>01 Pedido</li>
                <li data-done={meta.step >= 2}>02 Sinal</li>
                <li data-done={meta.step >= 3}>03 Confirmada</li>
                <li data-done={meta.step >= 4}>04 Cicatrização</li>
              </ol>
            )}

            <div className="pass-grid">
              <div>
                <span className="index">Tatuador</span>
                <strong>{pass.artist.name}</strong>
              </div>
              <div>
                <span className="index">Data</span>
                <strong>{fmt.full} ({fmt.weekday})</strong>
              </div>
              <div>
                <span className="index">Horário reservado</span>
                <strong>{formatHour(pass.start_hour)} às {formatHour(endHour)} ({pass.duration_hours}h)</strong>
              </div>
              {(pass.body_part || pass.size_cm) && (
                <div>
                  <span className="index">Local &amp; escala</span>
                  <strong>{[pass.body_part, pass.size_cm].filter(Boolean).join(' · ')}</strong>
                </div>
              )}
              {pass.price_cents !== null && (
                <div>
                  <span className="index">Investimento</span>
                  <strong>{formatBRL(pass.price_cents)}</strong>
                </div>
              )}
              {pass.deposit_cents !== null && (
                <div>
                  <span className="index">Sinal de reserva</span>
                  <strong>{formatBRL(pass.deposit_cents)} {pass.deposit_paid ? '· Pago ✓' : '· Pendente'}</strong>
                </div>
              )}
            </div>

            {pass.artist.pix_key && !pass.deposit_paid && (
              <div className="pass-box">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <span className="index">Chave Pix do sinal ({pass.artist.name})</span>
                    <p className="pix-code">{pass.artist.pix_key}</p>
                  </div>
                  <button
                    type="button"
                    className="map-pill index"
                    onClick={() => copyPix(pass.artist.pix_key)}
                  >
                    {pixCopied ? 'Copiada ✓' : 'Copiar Pix'}
                  </button>
                </div>
              </div>
            )}

            {pass.client_note_from_artist && (
              <div className="pass-box">
                <span className="index">Orientação de {pass.artist.name}</span>
                <p>{pass.client_note_from_artist}</p>
              </div>
            )}

            {pass.vip_unlocked && (
              <div className="pass-box pass-vip">
                <span className="eyebrow flex items-center"><Star size={16}/>Localização &amp; Preparo Liberados</span>
                <p className="pass-address">{pass.studio.address}</p>
                <div className="flex flex-wrap gap-3 my-3">
                  <a
                    href={pass.studio.maps_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="map-pill index"
                  >
                    Abrir rota no Google Maps <Arrow size={14}/>
                  </a>
                  <button
                    type="button"
                    className="map-pill index"
                    onClick={() => downloadSessionICS(pass)}
                  >
                    Salvar na Agenda (.ics)
                  </button>
                </div>
                {pass.studio.prep_instructions && (
                  <>
                    <span className="index block mt-3">Antes da sessão</span>
                    <p>{pass.studio.prep_instructions}</p>
                  </>
                )}
              </div>
            )}

            {pass.studio.aftercare_instructions && (pass.status === 'confirmado' || pass.status === 'concluido') && (
              <div className="pass-box">
                <span className="index">Cuidados de cicatrização</span>
                <p>{pass.studio.aftercare_instructions}</p>
              </div>
            )}

            {pass.reference_urls?.length > 0 && (
              <div className="pass-refs">
                <span className="index block mb-2">Referências anexadas</span>
                <div className="ref-thumbs">
                  {pass.reference_urls.map((url, idx) => (
                    <a key={url} href={url} target="_blank" rel="noopener noreferrer" className="ref-thumb">
                      <img src={url} alt={`Referência ${idx + 1}`} />
                    </a>
                  ))}
                </div>
              </div>
            )}

            <div className="pass-actions">
              <a href={waLink} target="_blank" rel="noopener noreferrer" className="button primary">
                Falar com {pass.artist.name} no WhatsApp <Arrow size={19}/>
              </a>
              <button type="button" className="text-link" onClick={() => void load()}>
                Atualizar status
              </button>
            </div>
          </div>
        )
      })()}
    </Dialog>
  )
}
