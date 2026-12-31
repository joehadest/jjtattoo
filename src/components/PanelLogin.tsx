import { useState } from 'react'
import type { FormEvent } from 'react'
import { ArrowLeft, ArrowRight, Check, Eye, EyeOff, LoaderCircle, LockKeyhole } from 'lucide-react'
import type { ArtistId } from '../data/studio'
import { getSupabase } from '../lib/supabase'
import { Wordmark } from './Marks'
import { media } from './Photo'

export function ArtistAvatar({ id }: { id: ArtistId }) {
  return <img className="artist-avatar" src={media(id + '-retrato-sm.webp')} alt="" width="38" height="38" />
}

const presets = [
  { id: 'jhonatas', name: 'Jhonatas', email: 'jhonatas@jjtattoo.com.br' },
  { id: 'jeiel', name: 'Jeiel', email: 'jeiel@jjtattoo.com.br' },
] as const

export default function PanelLogin({ close }: { close: () => void }) {
  const [email, setEmail] = useState<string>(presets[0].email)
  const [password, setPassword] = useState('')
  const [visible, setVisible] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const selected = presets.find(p => p.email === email.trim().toLowerCase())
  const portrait = selected?.id ?? presets[0].id

  async function signIn(event: FormEvent) {
    event.preventDefault()
    if (busy) return
    setBusy(true)
    setError('')
    try {
      const { error } = await getSupabase().auth.signInWithPassword({ email: email.trim(), password })
      if (error) setError(error.status === 400 ? 'Confira seu e-mail e sua senha e tente de novo.' : 'Não foi possível entrar agora. Confira sua conexão e tente novamente.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="panel-entry">
      <header className="panel-topbar">
        <Wordmark href="/" />
        <button type="button" onClick={close} className="entry-back"><ArrowLeft size={17} />Voltar ao site</button>
      </header>
      <main className="entry-content">
        <div className="entry-art" aria-hidden="true">
          <img className="entry-ring" alt="" src={media('sumi-layer-verso.webp')} />
          {presets.map(p => <img key={p.id} className="entry-portrait" data-active={p.id === portrait} src={media(p.id + '-layer.webp')} alt="" />)}
          <img className="entry-ring" alt="" src={media('sumi-layer-frente.webp')} />
        </div>
        <form className="panel-login-box" onSubmit={signIn}>
          <div className="entry-label"><LockKeyhole size={15}/> Acesso restrito</div>
          <h1>Painel do tatuador</h1>
          <p>Escolha seu perfil e entre com a sua senha.</p>
          <div className="entry-artists" role="group" aria-label="Perfil de acesso">
            {presets.map(p => (
              <button type="button" key={p.id} aria-pressed={p.id === selected?.id} disabled={busy}
                onClick={() => {
                  if (email !== p.email) { setPassword(''); setVisible(false) }
                  setEmail(p.email)
                  setError('')
                  document.getElementById('panel-pwd')?.focus()
                }}>
                <ArtistAvatar id={p.id} /> {p.name}
                {p.id === selected?.id && <Check size={17} aria-hidden="true" />}
              </button>
            ))}
          </div>
          <label className="panel-field">E-mail de acesso
            <input id="panel-email" type="email" autoComplete="username" required value={email}
              onChange={e => { setEmail(e.target.value); setError('') }} />
          </label>
          <div className="panel-field">
            <label htmlFor="panel-pwd">Senha</label>
            <div className="entry-password">
              <input id="panel-pwd" type={visible ? 'text' : 'password'} placeholder="Digite sua senha"
                autoComplete="current-password" required value={password}
                onChange={e => { setPassword(e.target.value); setError('') }} />
              <button type="button" aria-label={visible ? 'Ocultar senha' : 'Mostrar senha'} onClick={() => setVisible(!visible)}>
                {visible ? <EyeOff size={19} /> : <Eye size={19} />}
              </button>
            </div>
          </div>
          {error && <p className="panel-error" role="alert">{error}</p>}
          <button type="submit" className="panel-btn primary" disabled={busy}>
            {busy ? <>Entrando… <LoaderCircle className="panel-spin" size={19} /></> : <>Entrar no painel <ArrowRight size={19} /></>}
          </button>
        </form>
      </main>
    </div>
  )
}
