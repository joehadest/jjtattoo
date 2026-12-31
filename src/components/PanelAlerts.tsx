import { useState } from 'react'
import { BellRing, Smartphone, Trash2 } from 'lucide-react'
import type { ArtistId } from '../data/studio'
import { getSupabase } from '../lib/supabase'
import { disableCurrentDevicePush, enableDevicePush, isIOSOutsidePWA, isPushSupported, triggerTestPush } from '../lib/push'
import type { PushSubscriptionRow } from '../lib/push'

type Props = {
  myArtistId: ArtistId
  name: string
  currentEndpoint: string | null
  pushSubs: PushSubscriptionRow[]
  loadStudioData: () => Promise<void>
}

export default function PanelAlerts({ myArtistId, name, pushSubs, currentEndpoint, loadStudioData }: Props) {
  const pushSupported = isPushSupported()
  const iosOutsidePWA = isIOSOutsidePWA()
  const currentDeviceSub = currentEndpoint ? pushSubs.find(s => s.endpoint === currentEndpoint) : undefined
  const deviceActive = Boolean(currentDeviceSub)
  const [notifyAllStudio, setNotifyAllStudio] = useState(currentDeviceSub?.notify_all_studio ?? false)
  const [pushBusy, setPushBusy] = useState(false)
  const [pushFeedback, setPushFeedback] = useState('')
  const [pushError, setPushError] = useState('')
  const handleEnablePush = async () => {
    setPushBusy(true)
    setPushError('')
    setPushFeedback('')
    try {
      await enableDevicePush(myArtistId, notifyAllStudio)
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
    setPushFeedback('')
    setPushError('')
    if (!currentDeviceSub) return
    setPushBusy(true)
    const { error } = await getSupabase()
      .from('push_subscriptions')
      .update({ notify_all_studio: checked })
      .eq('id', currentDeviceSub.id)
    setPushBusy(false)
    if (error) {
      setNotifyAllStudio(!checked)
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
    if (!window.confirm('Remover os alertas de ' + sub.device_label + '?')) return
    setPushError('')
    if (sub.endpoint === currentEndpoint) {
      await handleDisablePush()
      return
    }
    setPushBusy(true)
    setPushFeedback('')
    const { error } = await getSupabase().from('push_subscriptions').delete().eq('id', sub.id)
    setPushBusy(false)
    if (error) {
      setPushError('Não foi possível remover o aparelho. Tente novamente.')
      return
    }
    setPushFeedback(`Aparelho "${sub.device_label}" removido.`)
    await loadStudioData()
  }
  return (
    <section id="alertas-celular" className="panel-box panel-alert-settings">
      <h2><BellRing size={20} /> Alertas de {name}</h2>
      <p className="panel-hint">Receba avisos de novos pedidos e de sessões transferidas para você.</p>
      <div className="panel-device">
        <Smartphone size={22} />
        <strong>{deviceActive ? 'Alertas ativos neste aparelho' : 'Alertas desativados neste aparelho'}</strong>
      </div>
      {iosOutsidePWA && <p className="panel-hint">No Safari, toque em Compartilhar e em Adicionar à Tela de Início. Abra o ícone JJ Tattoo e ative os alertas.</p>}
      {!pushSupported && !iosOutsidePWA && <p className="panel-hint">Seu navegador não oferece notificações em segundo plano. Use o Chrome no Android ou instale o site na tela de início pelo Safari no iPhone.</p>}
      <label className="panel-checkbox">
        <input type="checkbox" disabled={pushBusy} checked={notifyAllStudio} onChange={e => void handleToggleNotifyAll(e.target.checked)} />
        Receber também os pedidos do outro tatuador
      </label>
      <div className="panel-device-actions">
        {deviceActive
          ? <button className="panel-btn danger" disabled={pushBusy} onClick={handleDisablePush}>Desativar neste aparelho</button>
          : <button className="panel-btn primary" disabled={pushBusy || !pushSupported || iosOutsidePWA} onClick={handleEnablePush}>Ativar alertas neste celular</button>}
        {pushSubs.length > 0 && <button className="panel-btn" disabled={pushBusy} onClick={handleTestPush}>Enviar notificação de teste</button>}
      </div>
      {pushBusy ? <p role="status">Aguarde…</p> : pushFeedback && <p role="status" className="panel-feedback">{pushFeedback}</p>}
      {pushError && <p role="alert" className="panel-error">{pushError}</p>}
      {pushSubs.length > 0 && <>
        <h3>Aparelhos conectados</h3>
        <ul>{pushSubs.map(sub => (
          <li key={sub.id}>
            <div>{sub.device_label}{sub.endpoint === currentEndpoint && ' · Este aparelho'}
              <p className="panel-hint">{sub.notify_all_studio ? 'Todo o estúdio' : 'Só meus pedidos'}</p>
            </div>
            <button className="panel-btn danger" disabled={pushBusy} onClick={() => void handleRemoveDevice(sub)}><Trash2 size={16}/>Remover</button>
          </li>
        ))}</ul>
      </>}
    </section>
  )
}
