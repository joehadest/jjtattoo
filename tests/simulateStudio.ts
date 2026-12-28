import type { Page } from '@playwright/test'

// Um estúdio em memória por teste. Nenhum pedido, login ou arquivo sai do navegador.
export async function simulateStudio(page: Page) {
  const date = '2030-06-10'
  const artist = {
    id: 'jhonatas',
    name: 'Jhonatas',
    whatsapp: '5584000000000',
    instagram: 'jhonatastattoo',
    pix_key: 'pix@example.invalid',
    active: true,
    working_hours: {},
  }
  const studio = { studio_name:'Estúdio QA', address:'Rua de teste', maps_url:'https://example.invalid/' }
  const user = { id:'qa', email:'teste@example.invalid' }
  let booking: Record<string, unknown> | null = null
  let pushSubs: Record<string, unknown>[] = []
  const pushCalls: Record<string, unknown>[] = []
  await page.routeWebSocket('**/*', () => {})
  await page.route('**/*', async route => {
    const req = route.request()
    const url = new URL(req.url())
    if (url.origin === 'http://127.0.0.1:4173') return route.continue()
    const send = (json: unknown) => route.fulfill({json})
    switch (url.pathname) {
      case '/rest/v1/rpc/get_public_channels':
        return send({artists:[artist], studio})
      case '/rest/v1/rpc/get_public_availability':
        return send({today:date, artists:[artist], studio,
          days:[{date, any:[10], jeiel:[], jhonatas:[10]}]})
      case '/rest/v1/rpc/create_booking_request': {
        const input = req.postDataJSON()
        booking = {
          id:'qa', booking_code:'JJ-QA', access_token:'qa-pass', status:'pendente',
          assigned_artist_id:artist.id, assigned_artist_name:artist.name,
          artist_whatsapp:artist.whatsapp, routing_reason:'unico_disponivel',
          client_name:input.p_client_name, client_whatsapp:input.p_client_whatsapp,
          appointment_date:input.p_date, start_hour:input.p_hour, duration_hours:1,
          body_part:input.p_body_part, size_cm:input.p_size_cm, idea:input.p_idea,
          reference_urls:input.p_reference_urls, price_cents:null, deposit_cents:null,
          client_note_from_artist:'', artist_notes:'', deposit_paid:false,
        }
        return send(booking)
      }
      case '/rest/v1/rpc/get_booking_pass':
        return send(booking && req.postDataJSON().p_token === booking.access_token
          ? {...booking, artist, studio, vip_unlocked:booking.status === 'confirmado'} : null)
      case '/auth/v1/token':
        return send({access_token:'qa-session', refresh_token:'qa-refresh', expires_in:3600, token_type:'bearer', user})
      case '/auth/v1/user': return send(user)
      case '/rest/v1/rpc/claim_artist_profile': return send(artist.id)
      case '/rest/v1/artists': return send([artist])
      case '/rest/v1/studio_settings': return send(studio)
      case '/rest/v1/schedule_blocks': return send([])
      case '/rest/v1/push_subscriptions': {
        if (req.method() === 'GET') return send(pushSubs)
        if (req.method() === 'POST') {
          const body = req.postDataJSON()
          pushSubs = [{ id:'sub-qa', created_at:new Date().toISOString(), ...body }]
          return route.fulfill({status:201, json:pushSubs})
        }
        if (req.method() === 'PATCH') {
          const patch = req.postDataJSON()
          pushSubs = pushSubs.map(s => ({ ...s, ...patch }))
          return route.fulfill({status:204})
        }
        if (req.method() === 'DELETE') {
          pushSubs = []
          return route.fulfill({status:204})
        }
        return route.abort()
      }
      case '/functions/v1/notify-artist': {
        const body = req.postDataJSON() ?? {}
        pushCalls.push(body)
        if (body.mode === 'public_key') return send({ vapid_public_key: 'BQaFakeVapidPublicKeyForTesting0123456789' })
        return send({ sent: 1, failed: 0 })
      }
      case '/rest/v1/appointments':
        if (req.method() === 'GET') return send(booking ? [booking] : [])
        if (url.searchParams.get('id') !== 'eq.qa') return route.abort()
        if (req.method() === 'PATCH') booking = {...booking, ...req.postDataJSON()}
        else if (req.method() === 'DELETE') booking = null
        else return route.abort()
        return route.fulfill({status:204})
      default: throw new Error('Requisição inesperada no teste: ' + url.pathname)
    }
  })
  return { pushCalls }
}
