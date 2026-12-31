import type { Page } from '@playwright/test'
import type { AppointmentRow } from '../src/lib/supabase'

// Um estúdio em memória por teste. Nenhum pedido, login ou arquivo sai do navegador.
export async function simulateStudio(page: Page, initial: Partial<AppointmentRow>[] = []) {
  const date = '2030-06-10'
  const artist = {
    id: 'jhonatas' as const,
    name: 'Jhonatas',
    whatsapp: '5584000000000',
    instagram: 'jhonatastattoo',
    pix_key: 'pix@example.invalid',
    active: true,
    working_hours: Object.fromEntries([0,1,2,3,4,5,6].map(day => [day,
      { enabled:day !== 0, start:9, end:18, break_start:12, break_end:13 },
    ])),
  }
  const artists = [artist, {...artist, id:'jeiel', name:'Jeiel', whatsapp:'5584000000001', instagram:'jeieltattoo'}]
  const studio = {
    id:1, studio_name:'Estúdio QA', address:'Rua de teste', maps_url:'https://example.invalid/',
    google_rating:4.9, google_reviews_count:13, prep_instructions:'Chegue cedo.', aftercare_instructions:'Siga as orientações.',
    tpl_quote:'Olá, {cliente}! Valor {valor}. Sinal {sinal}. Pix {pix}.', tpl_confirm:'Seu passe {link_vip}',
    tpl_reminder:'Lembrete para {data}.', tpl_aftercare:'Obrigado, {cliente}!',
  }
  const user = { id:'qa', email:'teste@example.invalid' }
  let serial = 0
  const newRow = (input: Partial<AppointmentRow>): AppointmentRow => {
    const id = 'qa-' + ++serial
    return {
      id, booking_code:'JJ-' + serial, access_token:id, status:'pendente', preferred_artist_id:null,
      assigned_artist_id:'jhonatas', routing_reason:'escolha_cliente', client_name:'Marina Alves',
      client_whatsapp:'5584000000000', appointment_date:date, start_hour:10, duration_hours:1,
      body_part:'Antebraço', size_cm:'12 cm', idea:'Ramo de flores', reference_urls:[],
      artwork_id:null, artwork_title:null, price_cents:null, deposit_cents:null, client_note_from_artist:'',
      artist_notes:'', deposit_paid:false, source:'site', created_at:new Date().toISOString(),
      updated_at:new Date().toISOString(), ...input,
    }
  }
  const bookings = initial.map(newRow)
  const blocks: Record<string, unknown>[] = []
  let pushSubs: Record<string, unknown>[] = []
  const pushCalls: Record<string, unknown>[] = []
  await page.routeWebSocket('**/*', () => {})
  await page.route('**/*', async route => {
    const req = route.request()
    const url = new URL(req.url())
    if (url.origin === 'http://127.0.0.1:4173') return route.continue()
    const send = (json: unknown) => route.fulfill({json})
    const rowId = url.searchParams.get('id')?.replace(/^eq\./, '')
    switch (url.pathname) {
      case '/rest/v1/rpc/get_public_channels':
        return send({artists:[artist], studio})
      case '/rest/v1/rpc/get_public_availability':
        return send({today:date, artists:[artist], studio,
          days:[{date, any:[10], jeiel:[], jhonatas:[10]}]})
      case '/rest/v1/rpc/create_booking_request': {
        const input = req.postDataJSON()
        const booking = newRow({
          id:'qa', booking_code:'JJ-QA', access_token:'qa-pass', status:'pendente',
          assigned_artist_id:artist.id, routing_reason:'unico_disponivel',
          client_name:input.p_client_name, client_whatsapp:input.p_client_whatsapp,
          appointment_date:input.p_date, start_hour:input.p_hour, duration_hours:1,
          body_part:input.p_body_part, size_cm:input.p_size_cm, idea:input.p_idea,
          reference_urls:input.p_reference_urls, price_cents:null, deposit_cents:null,
          client_note_from_artist:'', artist_notes:'', deposit_paid:false,
        })
        bookings.push(booking)
        return send({...booking, assigned_artist_name:artist.name, artist_whatsapp:artist.whatsapp})
      }
      case '/rest/v1/rpc/get_booking_pass': {
        const booking = bookings.find(b => b.access_token === req.postDataJSON().p_token)
        const assigned = artists.find(a => a.id === booking?.assigned_artist_id)
        return send(booking && assigned ? {
          ...booking, artist:assigned, assigned_artist_name:assigned.name, artist_whatsapp:assigned.whatsapp,
          studio, vip_unlocked:booking.status === 'confirmado',
        } : null)
      }
      case '/auth/v1/token':
        return send({access_token:'qa-session', refresh_token:'qa-refresh', expires_in:3600, token_type:'bearer', user})
      case '/auth/v1/user': return send(user)
      case '/rest/v1/rpc/claim_artist_profile': return send(artist.id)
      case '/rest/v1/artists': {
        if (req.method() === 'GET') return send(artists)
        const target = artists.find(a => a.id === rowId)
        if (!target || req.method() !== 'PATCH') return route.abort()
        Object.assign(target, req.postDataJSON())
        return route.fulfill({status:204})
      }
      case '/rest/v1/studio_settings':
        if (req.method() === 'GET') return send(studio)
        if (rowId !== '1' || req.method() !== 'PATCH') return route.abort()
        Object.assign(studio, req.postDataJSON())
        return route.fulfill({status:204})
      case '/rest/v1/schedule_blocks': {
        if (req.method() === 'GET') return send(blocks)
        const idx = blocks.findIndex(b => b.id === rowId)
        if (req.method() === 'POST') blocks.push({id:'block-' + ++serial, ...req.postDataJSON()})
        else if (req.method() === 'DELETE' && idx >= 0) blocks.splice(idx, 1)
        else return route.abort()
        return route.fulfill({status:204})
      }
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
      case '/rest/v1/appointments': {
        if (req.method() === 'GET') return send(bookings)
        const idx = bookings.findIndex(b => b.id === rowId)
        if (req.method() === 'POST') bookings.push(newRow(req.postDataJSON()))
        else if (req.method() === 'PATCH' && idx >= 0) Object.assign(bookings[idx], req.postDataJSON())
        else if (req.method() === 'DELETE' && idx >= 0) bookings.splice(idx, 1)
        else return route.abort()
        return route.fulfill({status:204})
      }
      default: throw new Error('Requisição inesperada no teste: ' + url.pathname)
    }
  })
  return { pushCalls, bookings, blocks }
}
