self.addEventListener('install', () => {
  self.skipWaiting()
})

self.addEventListener('activate', event => {
  event.waitUntil(self.clients.claim())
})

self.addEventListener('push', event => {
  let payload = {
    title: 'JJ Tattoo · Novo agendamento',
    body: 'Um novo cliente solicitou horário no estúdio.',
    url: '/?painel=1',
    tag: 'jj-tattoo-booking',
    icon: '/assets/icon-192.png',
    badge: '/assets/badge-72.png',
  }

  if (event.data) {
    try {
      payload = { ...payload, ...event.data.json() }
    } catch {
      const text = event.data.text()
      if (text) payload.body = text
    }
  }

  event.waitUntil(
    self.registration.showNotification(payload.title, {
      body: payload.body,
      icon: payload.icon || '/assets/icon-192.png',
      badge: payload.badge || '/assets/badge-72.png',
      tag: payload.tag || 'jj-tattoo-booking',
      renotify: true,
      vibrate: [180, 70, 180],
      data: { url: payload.url || '/?painel=1' },
    })
  )
})

self.addEventListener('notificationclick', event => {
  event.notification.close()
  const targetUrl = new URL(
    (event.notification.data && event.notification.data.url) || '/?painel=1',
    self.location.origin
  ).href

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(windowClients => {
      for (const client of windowClients) {
        if (client.url.startsWith(self.location.origin) && 'focus' in client) {
          client.navigate(targetUrl)
          return client.focus()
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl)
      }
      return undefined
    })
  )
})
