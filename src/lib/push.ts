import type { ArtistId } from '../data/studio'
import { getSupabase } from './supabase'

export type PushSubscriptionRow = {
  id: string
  artist_id: ArtistId
  user_id: string
  endpoint: string
  device_label: string
  notify_all_studio: boolean
  created_at: string
  last_used_at: string
}

export function isPushSupported(): boolean {
  if (typeof window === 'undefined') return false
  return 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window
}

export function isIOSOutsidePWA(): boolean {
  if (typeof window === 'undefined') return false
  const ua = navigator.userAgent
  const isIOS = /iPhone|iPad|iPod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  if (!isIOS) return false
  const standalone =
    window.matchMedia('(display-mode: standalone)').matches ||
    Boolean((navigator as Navigator & { standalone?: boolean }).standalone)
  return !standalone
}

export function detectDeviceLabel(): string {
  if (typeof navigator === 'undefined') return 'Aparelho'
  const ua = navigator.userAgent
  const os = /Android/i.test(ua)
    ? 'Android'
    : /iPhone/i.test(ua)
      ? 'iPhone'
      : /iPad/i.test(ua)
        ? 'iPad'
        : /Windows/i.test(ua)
          ? 'Windows'
          : /Mac OS X/i.test(ua)
            ? 'Mac'
            : 'Navegador'
  const browser = /Edg\//i.test(ua)
    ? 'Edge'
    : /Chrome|CriOS/i.test(ua)
      ? 'Chrome'
      : /Safari/i.test(ua)
        ? 'Safari'
        : /Firefox|FxiOS/i.test(ua)
          ? 'Firefox'
          : 'Web'
  const standalone = typeof window !== 'undefined' && window.matchMedia('(display-mode: standalone)').matches
  return standalone ? `${os} · App JJ` : `${os} · ${browser}`
}

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4)
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/')
  const rawData = window.atob(base64)
  const output = new Uint8Array(new ArrayBuffer(rawData.length))
  for (let i = 0; i < rawData.length; i++) {
    output[i] = rawData.charCodeAt(i)
  }
  return output
}

function arrayBufferToBase64Url(buffer: ArrayBuffer | null): string {
  if (!buffer) return ''
  const bytes = new Uint8Array(buffer)
  let binary = ''
  for (const b of bytes) binary += String.fromCharCode(b)
  return window.btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

export async function getActiveBrowserSubscription(): Promise<PushSubscription | null> {
  if (!isPushSupported()) return null
  try {
    const reg = await navigator.serviceWorker.getRegistration('/')
    if (!reg) return null
    return await reg.pushManager.getSubscription()
  } catch {
    return null
  }
}

export async function enableDevicePush(
  artistId: ArtistId,
  notifyAllStudio: boolean
): Promise<{ endpoint: string }> {
  if (isIOSOutsidePWA()) {
    throw new Error('No iPhone, adicione o Painel à Tela de Início (Compartilhar → Adicionar à Tela de Início) e abra pelo ícone.')
  }
  if (!isPushSupported()) {
    throw new Error('Este navegador não suporta notificações push.')
  }

  const permission = await Notification.requestPermission()
  if (permission !== 'granted') {
    throw new Error('Permissão de notificação negada. Libere nas configurações do navegador.')
  }

  const sb = getSupabase()
  const { data: sessionData } = await sb.auth.getSession()
  const userId = sessionData.session?.user?.id
  if (!userId) throw new Error('Faça login novamente para ativar as notificações.')

  const keyRes = await sb.functions.invoke('notify-artist', {
    body: { mode: 'public_key' },
  })
  const vapidPublicKey = keyRes.data?.vapid_public_key as string | undefined
  if (keyRes.error || !vapidPublicKey) {
    throw new Error('Não foi possível obter a chave de notificação do servidor.')
  }

  const reg = await navigator.serviceWorker.register('/sw.js', { scope: '/' })
  await navigator.serviceWorker.ready

  let sub = await reg.pushManager.getSubscription()
  if (!sub) {
    sub = await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(vapidPublicKey),
    })
  }

  const p256dh = arrayBufferToBase64Url(sub.getKey('p256dh'))
  const auth = arrayBufferToBase64Url(sub.getKey('auth'))
  if (!p256dh || !auth) {
    throw new Error('Chaves de criptografia do navegador indisponíveis.')
  }

  const { error } = await sb.from('push_subscriptions').upsert(
    {
      artist_id: artistId,
      user_id: userId,
      endpoint: sub.endpoint,
      p256dh,
      auth,
      device_label: detectDeviceLabel(),
      notify_all_studio: notifyAllStudio,
      last_used_at: new Date().toISOString(),
    },
    { onConflict: 'endpoint' }
  )

  if (error) {
    throw new Error('Erro ao salvar aparelho: ' + error.message)
  }

  return { endpoint: sub.endpoint }
}

export async function disableCurrentDevicePush(): Promise<void> {
  const sub = await getActiveBrowserSubscription()
  if (!sub) return
  const endpoint = sub.endpoint
  await sub.unsubscribe().catch(() => {})
  await getSupabase().from('push_subscriptions').delete().eq('endpoint', endpoint)
}

export async function triggerBookingPush(accessToken: string): Promise<void> {
  try {
    await getSupabase().functions.invoke('notify-artist', {
      body: { mode: 'booking', access_token: accessToken },
    })
  } catch {
    // Disparo não bloqueante — o agendamento já foi salvo com segurança no banco
  }
}

export async function triggerTestPush(): Promise<{ sent: number; failed: number }> {
  const { data, error } = await getSupabase().functions.invoke('notify-artist', {
    body: { mode: 'test' },
  })
  if (error) throw new Error(error.message || 'Falha ao enviar alerta de teste.')
  return { sent: Number(data?.sent ?? 0), failed: Number(data?.failed ?? 0) }
}

export async function triggerTransferPush(appointmentId: string): Promise<void> {
  try {
    await getSupabase().functions.invoke('notify-artist', {
      body: { mode: 'transfer', appointment_id: appointmentId },
    })
  } catch {
    // Disparo silencioso
  }
}
