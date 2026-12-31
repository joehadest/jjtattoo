import { useRef, useState } from 'react'
import type { SubmitEvent } from 'react'
import { CalendarDays, Check, ChevronDown, Copy, ExternalLink, Eye, EyeOff, KeyRound, MapPin, MessageCircle, Save, TicketCheck, UserRound } from 'lucide-react'
import type { ArtistId } from '../data/studio'
import { cleanWhatsAppDigits, fillMessageTemplate, formatHour, getSupabase } from '../lib/supabase'
import type { ArtistProfileRow, DayHoursConfig, StudioSettingsRow, WorkingHoursMap } from '../lib/supabase'
import '../styles/panel-settings.css'

type Reload = () => Promise<void>
type ProfileProps = {
  artistsMap: Record<ArtistId, ArtistProfileRow | undefined>
  myArtistId: ArtistId
  onReload: Reload
}
type ProfileChanges = Partial<Pick<ArtistProfileRow, 'whatsapp' | 'instagram' | 'pix_key' | 'active' | 'working_hours'>>
type StudioChanges = Partial<Omit<StudioSettingsRow, 'id'>>

// Keep only edited fields locally. A realtime refresh can then update the untouched fields.
function useSettingsForm<T extends object>() {
  const [changes, setChanges] = useState<T | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  function edit(next: T | null) {
    setError('')
    setNotice('')
    setChanges(previous => next && { ...previous, ...next })
  }
  async function save(write: () => PromiseLike<{ error: unknown }>, onReload: Reload, success: string) {
    if (busy || !changes) return
    setBusy(true)
    setError('')
    try {
      const result = await write()
      if (result.error) throw result.error
      await onReload()
      setChanges(null)
      setNotice(success)
    } catch {
      setError('Não foi possível concluir a atualização. Verifique sua conexão e tente de novo.')
    } finally {
      setBusy(false)
    }
  }
  function actions(label: string) {
    return (
      <div className="settings-actions" data-edited={!!changes || !!notice}>
        {error ? <p role="alert" className="panel-error">{error}</p> :
          <p role="status" className={notice ? 'panel-feedback' : 'panel-hint'}>
            {notice || (changes ? 'Alterações não salvas' : '')}
          </p>}
        {changes && <button type="button" className="panel-btn" onClick={() => edit(null)}>Desfazer</button>}
        <button type="submit" className="panel-btn primary" disabled={busy || !changes}>
          <Save size={17} aria-hidden="true"/>{busy ? 'Salvando…' : label}
        </button>
      </div>
    )
  }
  return { changes, edit, busy, save, actions, setError }
}

const days = ['Domingo', 'Segunda-feira', 'Terça-feira', 'Quarta-feira', 'Quinta-feira', 'Sexta-feira', 'Sábado']
const week = [1, 2, 3, 4, 5, 6, 0]
const initialDay: DayHoursConfig = { enabled: false, start: 9, end: 19, break_start: 12, break_end: 13 }
const hours = Array.from({ length: 25 }, (_, i) => i)

function invalidHours(day?: DayHoursConfig) {
  if (!day?.enabled) return ''
  if (day.end <= day.start) return 'Escolha um fim de expediente depois do início.'
  if (day.break_start >= 0 && (day.break_start < day.start || day.break_end <= day.break_start || day.break_end > day.end)) {
    return 'Ajuste o intervalo dentro do expediente ou selecione “Sem pausa”.'
  }
  return ''
}

function WeeklyHours({ value, change }: { value: WorkingHoursMap, change: (hours: WorkingHoursMap) => void }) {
  const [expanded, setExpanded] = useState<number | null>(null)
  const [copied, setCopied] = useState(false)
  function copyHours(day: DayHoursConfig) {
    const updated = { ...value }
    for (const i of week) if (updated[i]?.enabled) updated[i] = { ...day }
    change(updated)
    setCopied(true)
  }
  return (
    <div className="weekly-hours">
      {week.map(i => {
        const day = value[i] ?? initialDay
        const error = invalidHours(day)
        const open = day.enabled && expanded === i
        const update = (patch: Partial<DayHoursConfig>) => {
          change({ ...value, [i]: { ...day, ...patch } })
          setCopied(false)
        }
        function timeSelect(key: Exclude<keyof DayHoursConfig, 'enabled'>, label: string) {
          const isEnd = key === 'end' || key === 'break_end'
          return (
            <label className="panel-field">
              {label}
              <select value={day[key]} onChange={e => {
                const hour = Number(e.target.value)
                if (key === 'break_start') {
                  update({ break_start: hour, break_end: hour < 0 ? -1 : Math.max(hour + 1, day.break_end) })
                } else update({ [key]: hour })
              }}>
                {key === 'break_start' && <option value={-1}>Sem pausa</option>}
                {hours.slice(isEnd ? 1 : 0, isEnd ? 25 : 24).map(h => <option key={h} value={h}>{formatHour(h)}</option>)}
              </select>
            </label>
          )
        }
        return (
          <div className="weekly-day" key={i}>
            <div className="weekly-summary">
              <label className="settings-toggle">
                <input type="checkbox" checked={day.enabled} onChange={e => {
                  update({ enabled: e.target.checked })
                  setExpanded(e.target.checked ? i : null)
                }}/>
                {days[i]}
              </label>
              {day.enabled ? (
                <button type="button" aria-expanded={open} onClick={() => {
                  setExpanded(open ? null : i)
                  setCopied(false)
                }}>
                  <span><span className="sr-only">Horários de {days[i]} </span>{formatHour(day.start)} – {formatHour(day.end)}</span>
                  <span className="panel-hint">{day.break_start >= 0 ?
                    'Pausa ' + formatHour(day.break_start) + ' – ' + formatHour(day.break_end) : 'Sem pausa'}</span>
                  <ChevronDown size={17} aria-hidden="true"/>
                </button>
              ) : <span className="panel-hint">Folga</span>}
            </div>
            {open && <fieldset className="weekly-edit" aria-label={'Expediente de ' + days[i]}>
              {timeSelect('start', 'Início')}
              {timeSelect('end', 'Fim')}
              {timeSelect('break_start', 'Início da pausa')}
              {day.break_start >= 0 && timeSelect('break_end', 'Fim da pausa')}
              {!error && week.some(n => n !== i && value[n]?.enabled) &&
                <button type="button" className="panel-btn" onClick={() => copyHours(day)}>
                  {copied ? <Check size={16}/> : <Copy size={16}/>}
                  {copied ? 'Horários copiados' : 'Repetir nos outros dias ativos'}
                </button>}
            </fieldset>}
            {error && <p role="alert" className="panel-error">{error}</p>}
          </div>
        )
      })}
    </div>
  )
}

function PasswordForm({ name }: { name: string }) {
  const [password, setPassword] = useState('')
  const [visible, setVisible] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [updated, setUpdated] = useState(false)
  async function save(e: SubmitEvent) {
    e.preventDefault()
    if (saving) return
    setSaving(true)
    setError('')
    try {
      const { error } = await getSupabase().auth.updateUser({ password })
      if (error) throw error
      setPassword('')
      setVisible(false)
      setUpdated(true)
    } catch {
      setError('Não foi possível alterar a senha. Verifique sua conexão e escolha uma senha diferente da atual.')
    } finally {
      setSaving(false)
    }
  }
  return (
    <details className="panel-box settings-password">
      <summary><KeyRound size={19}/>Alterar minha senha<ChevronDown size={17}/></summary>
      <form onSubmit={save} data-dirty={!!password}>
        <p className="panel-hint">Esta alteração vale apenas para a sua conta ({name}).</p>
        <div className="settings-password-row">
          <label className="panel-field">Nova senha
            <input type={visible ? 'text' : 'password'} required autoComplete="new-password" minLength={6}
              disabled={saving} placeholder="Mínimo de 6 caracteres" value={password}
              onChange={e => { setPassword(e.target.value); setUpdated(false); setError('') }}/>
          </label>
          <button className="panel-btn" type="button" aria-label={visible ? 'Ocultar senha' : 'Mostrar senha'}
            onClick={() => setVisible(!visible)}>{visible ? <EyeOff size={18}/> : <Eye size={18}/>}</button>
          <button className="panel-btn" disabled={saving || !password}>{saving ? 'Atualizando…' : 'Atualizar minha senha'}</button>
        </div>
        {error && <p className="panel-error" role="alert">{error}</p>}
        {updated && <p className="panel-feedback" role="status">Senha atualizada.</p>}
      </form>
    </details>
  )
}

export function PanelProfile({ artistsMap, myArtistId, onReload }: ProfileProps) {
  const [id, setId] = useState(myArtistId)
  const form = useSettingsForm<ProfileChanges>()
  const artist = artistsMap[id]
  const profile = { ...artist, ...form.changes }
  const whatsapp = cleanWhatsAppDigits(profile.whatsapp ?? '')
  const instagram = (profile.instagram ?? '').trim().replace(/^@/, '')
  const schedule = profile.working_hours ?? {}
  function save(e: SubmitEvent) {
    e.preventDefault()
    if (!form.changes || !artist) return
    if (profile.whatsapp?.trim() && whatsapp.length < 12) {
      form.setError('Confira o número de WhatsApp, incluindo o DDD.')
      return
    }
    const invalid = week.find(i => invalidHours(schedule[i]))
    if (invalid !== undefined) {
      form.setError(days[invalid] + ' · ' + invalidHours(schedule[invalid]))
      return
    }
    const patch = { ...form.changes }
    if ('whatsapp' in patch) patch.whatsapp = whatsapp
    if ('instagram' in patch) patch.instagram = instagram
    if ('pix_key' in patch) patch.pix_key = patch.pix_key?.trim()
    void form.save(() => getSupabase().from('artists').update(patch).eq('id', id), onReload, 'Perfil salvo.')
  }
  return (
    <div className="settings-stack">
      <form onSubmit={save} data-dirty={!!form.changes}>
        <fieldset className="settings-stack" disabled={form.busy}>
          <section className="panel-box settings-stack">
            <div className="settings-title-row">
              <h2><UserRound size={20}/>Contato e Pix</h2>
              <div className="panel-segment" role="group" aria-label="Editar perfil do tatuador">
                {(['jhonatas', 'jeiel'] as const).map(key =>
                  <button key={key} type="button" aria-pressed={id === key} disabled={!artistsMap[key]} onClick={() => {
                    if (key === id || (form.changes && !window.confirm('Descartar as alterações deste perfil e trocar de tatuador?'))) return
                    form.edit(null)
                    setId(key)
                  }}>{artistsMap[key]?.name ?? (key === 'jeiel' ? 'Jeiel' : 'Jhonatas')}</button>
                )}
              </div>
            </div>
            {!artist ? <p role="alert" className="panel-error">Perfil indisponível. Atualize a página para tentar de novo.</p> : <>
              <p className="panel-hint">Os contatos de {artist.name} aparecem no site. A chave Pix entra na mensagem de orçamento.</p>
              <div className="panel-form-grid">
                <label className="panel-field">WhatsApp com DDD
                  <input type="tel" placeholder="(84) 99999-9999" value={profile.whatsapp ?? ''} onChange={e => form.edit({ whatsapp: e.target.value })}/>
                </label>
                <label className="panel-field">Instagram
                  <input type="text" placeholder="@usuario" autoCapitalize="none" value={profile.instagram ?? ''} onChange={e => form.edit({ instagram: e.target.value })}/>
                </label>
                <label className="panel-field">Chave Pix para o sinal
                  <input type="text" placeholder="CPF, telefone, e-mail ou chave aleatória" value={profile.pix_key ?? ''} onChange={e => form.edit({ pix_key: e.target.value })}/>
                </label>
                <div className="settings-test-links">
                  {whatsapp.length >= 12 && <a target="_blank" rel="noopener noreferrer" href={'https://wa.me/' + whatsapp}>Testar WhatsApp <ExternalLink size={14}/></a>}
                  {instagram && <a target="_blank" rel="noopener noreferrer" href={'https://www.instagram.com/' + encodeURIComponent(instagram) + '/'}>Testar Instagram <ExternalLink size={14}/></a>}
                </div>
              </div>
            </>}
          </section>
          {artist && <section className="panel-box settings-stack">
            <div className="settings-title-row">
              <h2><CalendarDays size={20}/>Horários de {artist.name}</h2>
              <label className="settings-toggle"><input type="checkbox" checked={profile.active ?? true}
                onChange={e => form.edit({ active: e.target.checked })}/>Agenda online aberta</label>
            </div>
            <p className="panel-hint">{profile.active === false ? 'A agenda está fechada para novos pedidos pelo site.' :
              'Ative os dias de atendimento e toque nos horários para ajustar o expediente e as pausas.'}</p>
            <WeeklyHours key={id} value={schedule} change={working_hours => form.edit({ working_hours })}/>
          </section>}
          {artist && form.actions('Salvar perfil de ' + artist.name)}
        </fieldset>
      </form>
      <PasswordForm name={artistsMap[myArtistId]?.login_email || artistsMap[myArtistId]?.name || myArtistId}/>
    </div>
  )
}

const messages = {
  tpl_quote: 'Orçamento e Pix',
  tpl_confirm: 'Confirmação e passe VIP',
  tpl_reminder: 'Lembrete de 24 horas',
  tpl_aftercare: 'Pós-sessão',
}
const sample = {
  cliente: 'Marina', artista: 'Jhonatas', codigo: 'JJ-12345', data: '10/06/2030', hora: '14:00',
  valor: 'R$ 450,00', sinal: 'R$ 100,00', pix: 'pix@exemplo.invalid', link_vip: 'https://exemplo.invalid/passe',
}
const fieldNames: Record<keyof typeof sample, string> = {
  cliente: 'Nome do cliente', artista: 'Tatuador', codigo: 'Código do pedido', data: 'Data da sessão',
  hora: 'Horário', valor: 'Valor total', sinal: 'Valor do sinal', pix: 'Chave Pix', link_vip: 'Link do passe VIP',
}
type MessageKey = keyof typeof messages

function MessageEditor({ studio, edit }: { studio: StudioSettingsRow, edit: (value: StudioChanges) => void }) {
  const [key, setKey] = useState<MessageKey>('tpl_quote')
  const input = useRef<HTMLTextAreaElement>(null)
  const text = studio[key] ?? ''
  function insert(token: string) {
    const field = input.current
    if (!field) return
    const start = field.selectionStart
    const end = field.selectionEnd
    edit({ [key]: text.slice(0, start) + token + text.slice(end) })
    requestAnimationFrame(() => {
      field.focus()
      field.setSelectionRange(start + token.length, start + token.length)
    })
  }
  return (
    <section className="panel-box settings-stack">
      <h2><MessageCircle size={20}/>Mensagens de WhatsApp</h2>
      <div className="settings-message-grid">
        <div className="settings-stack">
          <label className="panel-field">Escolha uma mensagem
            <select value={key} onChange={e => setKey(e.target.value as MessageKey)}>
              {Object.entries(messages).map(([value, name]) => <option key={value} value={value}>{name}</option>)}
            </select>
          </label>
          <label className="panel-field">{messages[key]}
            <textarea ref={input} key={key} rows={5} value={text} onChange={e => edit({ [key]: e.target.value })}/>
          </label>
          <label className="panel-field">Inserir dado do pedido
            <select value="" onChange={e => insert('{' + e.target.value + '}')}>
              <option value="" disabled>Escolha o dado para inserir</option>
              {Object.entries(fieldNames).map(([field, name]) => <option key={field} value={field}>{name}</option>)}
            </select>
          </label>
        </div>
        <div className="settings-preview">
          <strong>Prévia com dados de exemplo</strong>
          <p className="panel-hint">O painel substitui as palavras entre chaves pelos dados de cada cliente.</p>
          <p>{fillMessageTemplate(text, sample) || 'Escreva a mensagem para ver como ela ficará.'}</p>
        </div>
      </div>
    </section>
  )
}

export function PanelStudio({ settings, onReload }: { settings: StudioSettingsRow | null, onReload: Reload }) {
  const form = useSettingsForm<StudioChanges>()
  if (!settings) return (
    <div className="panel-box settings-stack">
      <p role="alert">Não foi possível carregar as configurações do estúdio.</p>
      <button type="button" className="panel-btn" onClick={() => void onReload()}>Tentar novamente</button>
    </div>
  )
  const studio = { ...settings, ...form.changes }
  function save(e: SubmitEvent) {
    e.preventDefault()
    const changes = form.changes
    if (changes) void form.save(() => getSupabase().from('studio_settings').update(changes).eq('id', 1), onReload, 'Configurações salvas.')
  }
  return (
    <form onSubmit={save} data-dirty={!!form.changes}>
      <fieldset className="settings-stack" disabled={form.busy}>
        <section className="panel-box settings-stack">
          <h2><MapPin size={20}/>Dados do estúdio</h2>
          <p className="panel-hint">Estas informações são compartilhadas pelos dois tatuadores.</p>
          <div className="panel-form-grid">
            <label className="panel-field">Nome do estúdio
              <input type="text" value={studio.studio_name ?? ''} onChange={e => form.edit({ studio_name: e.target.value })}/>
            </label>
            <label className="panel-field">Endereço completo
              <input type="text" value={studio.address ?? ''} onChange={e => form.edit({ address: e.target.value })}/>
            </label>
            <label className="panel-field">Link do Google Maps
              <input type="url" value={studio.maps_url ?? ''} onChange={e => form.edit({ maps_url: e.target.value })}/>
            </label>
            <div className="settings-rating">
              <label className="panel-field">Nota no Google
                <input type="number" min="0" max="5" step="0.1" value={studio.google_rating ?? ''}
                  required={!!form.changes && 'google_rating' in form.changes}
                  onChange={e => form.edit({ google_rating: e.target.value ? e.target.valueAsNumber : undefined })}/>
              </label>
              <label className="panel-field">Avaliações
                <input type="number" min="0" value={studio.google_reviews_count ?? ''}
                  required={!!form.changes && 'google_reviews_count' in form.changes}
                  onChange={e => form.edit({ google_reviews_count: e.target.value ? e.target.valueAsNumber : undefined })}/>
              </label>
            </div>
          </div>
        </section>
        <section className="panel-box settings-stack">
          <h2><TicketCheck size={20}/>Orientações do passe VIP</h2>
          <div className="panel-form-grid">
            <label className="panel-field">Preparo antes da sessão
              <textarea rows={4} value={studio.prep_instructions ?? ''} onChange={e => form.edit({ prep_instructions: e.target.value })}/>
            </label>
            <label className="panel-field">Cuidados de cicatrização
              <textarea rows={4} value={studio.aftercare_instructions ?? ''} onChange={e => form.edit({ aftercare_instructions: e.target.value })}/>
            </label>
          </div>
        </section>
        <MessageEditor studio={studio} edit={form.edit}/>
        {form.actions('Salvar configurações do estúdio')}
      </fieldset>
    </form>
  )
}
