import { test as base, expect } from '@playwright/test'
import type { Locator, Page } from '@playwright/test'
import { simulateStudio } from './simulateStudio'
import { AxeBuilder } from '@axe-core/playwright'
import { artists, artworks, residents, studio } from '../src/data/studio'

// Keep console, network and CLS checks active for every user journey.
const test = base.extend<{ monitor: void }>({
  monitor: [async ({page}, use) => {
    const errors: string[] = []
    page.on('pageerror', e => errors.push(e.message))
    page.on('response', r => { if (r.status() >= 400) errors.push(r.status()+' '+r.url()) })
    page.on('console', msg => { if (['error','warning'].includes(msg.type())) errors.push(msg.text()) })
    await page.addInitScript(() => {
      let value = 0
      new PerformanceObserver(entries => {
        for(const e of entries.getEntries() as (PerformanceEntry & {hadRecentInput:boolean;value:number})[]) {
          if(!e.hadRecentInput) value += e.value
        }
        document.documentElement.dataset.cls = String(value)
      }).observe({ type:'layout-shift', buffered:true })
    })
    await use()
    expect(errors).toEqual([])
  },{auto:true}],
})

const loaded = (img: Locator) => expect.poll(() => img.evaluate(node => node instanceof HTMLImageElement && node.complete && node.naturalWidth>0)).toBe(true)
const noOverflow = (page: Page) => expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
const sectionTop = (page: Page, section: string) => expect.poll(async() => {
  const top = await page.locator(section).evaluate(node => node.getBoundingClientRect().top)
  return top>=60 && top<160
}).toBe(true)
async function audit(page: Page) {
  const {violations} = await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa']).analyze()
  expect(violations.map(v => [v.id,...v.nodes.map(n => [n.target, n.failureSummary])])).toEqual([])
}

test('A abertura mostra a marca completa antes de revelar a capa', async ({page}) => {
  await page.addInitScript(() => {
    const observer = new MutationObserver(() => {
      const phase = document.documentElement.dataset.prelude
      if (phase === 'loading') performance.mark('start-prelude')
      if (phase === 'opening') {
        performance.measure('prelude', 'start-prelude')
        observer.disconnect()
      }
    })
    observer.observe(document, { subtree: true, attributes: true, attributeFilter: ['data-prelude'] })
  })
  await page.goto('/')
  await expect(page.locator('.prelude-readout span:last-child')).toHaveText('100')
  await expect(page.locator('.mark-fill')).toHaveCSS('opacity', '1')
  await expect(page.locator('html')).toHaveAttribute('data-prelude', 'done')
  const duration = await page.evaluate(() => performance.getEntriesByName('prelude')[0].duration)
  expect(duration).toBeGreaterThanOrEqual(2000)
})

test('Capa, orçamento de recursos, console e estabilidade', async ({page, isMobile}) => {
  await page.goto('/',{waitUntil:'networkidle'})
  await loaded(page.locator('.cover-plate[aria-hidden=false] img'))
  await noOverflow(page)
  await expect(page.getByRole('heading', { level: 1 })).toContainText(studio.name)
  await expect(page.locator('.hero').getByRole('link', { name: 'Ver obras' })).toBeInViewport()
  await expect(page.locator('.art-stage')).toHaveAttribute('data-ready',String(!isMobile),{timeout:12000})
  const assets = await page.evaluate(() => performance.getEntriesByType('resource').map(e=>e.name))
  expect(assets.some(url => url.includes('sumi.glb'))).toBe(!isMobile)
  expect(assets.some(url => url.includes('-hd.'))).toBe(false)
  expect(assets.some(url => url.includes('/tatuagens'))).toBe(false)
  expect(assets.some(url => url.includes('/tatuadores/'))).toBe(false)
  const switcher = page.getByRole('group', { name: 'Artista em destaque' })
  await expect(switcher.getByRole('button', { name: /Jhonatas/ })).toHaveAttribute('aria-pressed', 'true')
  await expect(switcher.getByRole('button', { name: /Jeiel/ })).toHaveAttribute('aria-pressed', 'false')
  await switcher.getByRole('button', { name: /Jeiel/ }).click()
  await expect(switcher.getByRole('button', { name: /Jeiel/ })).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('.cover-plate[aria-hidden=false] img')).toHaveAttribute('src', /jeiel-layer/)
  await loaded(page.locator('.cover-plate[aria-hidden=false] img'))
  await switcher.getByRole('button', { name: /Jhonatas/ }).click()
  await expect(switcher.getByRole('button', { name: /Jhonatas/ })).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('.cover-plate[aria-hidden=false] img')).toHaveAttribute('src', /jhonatas-layer/)
  if (isMobile) {
    expect(assets.some(url => /SumiScene|three-renderer|draco_decoder/.test(url))).toBe(false)
  } else {
    await expect(page.locator('canvas')).toBeVisible()
    const canvas = page.locator('canvas')
    await expect.poll(() => canvas.evaluate(el=>el instanceof HTMLCanvasElement ? el.width : 0)).toBeGreaterThan(800)
    const model = await page.request.get('/assets/3d/sumi.glb')
    const glb = await model.body()
    expect(glb.byteLength).toBeLessThan(3_000_000)
    const metadata = JSON.parse(glb.subarray(20,20+glb.readUInt32LE(12)).toString())
    expect(metadata.extensionsUsed).toContain('KHR_draco_mesh_compression')
    expect(metadata.nodes.map((n:{name:string})=>n.name)).toEqual(expect.arrayContaining(['Frente','Verso']))
    await page.mouse.move(1220,380)
  }
  await page.waitForTimeout(550)
  const cls = await page.evaluate(() => Number(document.documentElement.dataset.cls ?? 0))
  expect(cls).toBeLessThan(0.001)
})

test('O círculo fica inteiro e centralizado ao girar ou redimensionar a tela', async ({page, isMobile}) => {
  await page.goto('/')
  await expect(page.locator('html')).toHaveAttribute('data-prelude','done',{timeout:8000})
  const stage = page.locator('.art-stage')
  const sizes = isMobile
    ? [[320,568], [390,844], [844,390], [768,1024], [1024,768]]
    : [[1366,768], [1280,720], [960,600], [820,1180], [1024,768]]
  for (const [width,height] of sizes) {
    await page.setViewportSize({width,height})
    const webgl = !isMobile && width >= 900
    await expect(stage).toHaveAttribute('data-ready',String(webgl),{timeout:12000})
    await noOverflow(page)
    const box = (await stage.boundingBox())!
    // A margem transparente das camadas do Blender é assimétrica.
    const center = box.x + box.width * 705 / 1600
    expect(Math.abs(center - width / 2)).toBeLessThan(2)
    expect(box.x + box.width * 41 / 1600).toBeGreaterThan(0)
    expect(box.x + box.width * 1368 / 1600).toBeLessThan(width)
    expect(box.y + box.height * 131 / 1600).toBeGreaterThan(0)
    expect(box.y + box.height * 1530 / 1600).toBeLessThan(height)
    await expect(page.locator('.cover-works')).toBeInViewport({ratio:1})
    if (!webgl) {
      for (const side of ['.sumi-back', '.sumi-front']) {
        await loaded(stage.locator(side))
        await expect(stage.locator(side)).toHaveCSS('animation-name','sumi-drift')
      }
    }
  }
  await page.emulateMedia({reducedMotion:'reduce'})
  await expect(stage.locator('.sumi-front')).toHaveCSS('animation-name','none')
})

test('Navegação, seleção dos dois artistas e filtros', async ({page, isMobile}) => {
  await page.goto('/')
  if (isMobile) await page.getByRole('button',{name:'Abrir navegação'}).click()
  await page.getByRole('navigation').getByText('Artistas').click()
  await sectionTop(page,'#artistas')
  await expect(page.locator('#jhonatas .artist-photo img')).toHaveAttribute('src', /jhonatas-retrato/)
  await loaded(page.locator('#jhonatas .artist-photo img'))
  await expect(page.locator('#jeiel .artist-photo img')).toHaveAttribute('src', /jeiel-retrato/)
  await loaded(page.locator('#jeiel .artist-photo img'))
  for (const person of residents) {
    await page.locator('#'+person.id).getByText('Ver seleção de obras').click()
    await sectionTop(page,'#obras')
    await expect(page.locator('.filters button[aria-pressed=true]')).toHaveText(person.name)
    await expect(page.locator('.work')).toHaveCount(artworks.filter(a=>(a.artist ?? a.selection)===person.id).length)
    await expect(page.locator('.selection-note')).not.toContainText('Referências de estilo')
  }
  await page.getByRole('button',{name:'Todos',exact:true}).click()
  await expect(page.locator('.work')).toHaveCount(artworks.length)
  await noOverflow(page)
})

test('Passar o cursor entre obras preserva a luminosidade das demais fotos', async ({page, isMobile}) => {
  test.skip(isMobile, 'Interação com mouse')
  await page.goto('/#obras')
  const works = page.locator('.work')
  const neighbor = works.nth(2)
  await loaded(neighbor.locator('img'))
  for (const work of [works.first(), works.nth(1)]) {
    await work.hover()
    await expect(work.locator('.expand')).toHaveCSS('opacity', '1')
    await expect(neighbor).toHaveCSS('opacity', '1')
    await expect(neighbor).toHaveCSS('filter', 'none')
    await expect(work.locator('img')).toHaveCSS('filter', 'none')
  }
})

test('Todas as obras abrem em alta, com zoom, teclas e retorno à galeria', async ({page}) => {
  await page.goto('/#obras')
  const first = page.locator('.work').first()
  await first.click()
  const dialog = page.getByRole('dialog')
  await expect(dialog).toBeVisible()
  for(const work of artworks) {
    await expect(dialog.getByRole('heading')).toHaveText(work.title)
    await loaded(dialog.locator('.high-res img'))
    await expect(dialog.locator('.high-res img')).toHaveAttribute('src',new RegExp(work.id+'-hd'))
    if (work.artist) await expect(dialog.locator('.viewer-footer .index')).toContainText(artists[work.artist].name)
    await page.keyboard.press('ArrowRight')
  }
  await expect(dialog.getByRole('heading')).toHaveText(artworks[0].title)
  await dialog.getByRole('button',{name:'Obra anterior'}).click()
  await expect(dialog.getByRole('heading')).toHaveText(artworks.at(-1)!.title)
  await dialog.getByRole('button',{name:'Próxima obra'}).click()
  await dialog.locator('.zoom').click()
  await expect(dialog.locator('.zoom')).toHaveAttribute('aria-pressed','true')
  await page.keyboard.press('Escape')
  await expect(dialog).not.toBeVisible()
  await expect(first).toBeFocused()
})

test('O pedido mantém artista, referência e texto, sem enviar mensagens', async ({page}) => {
  await page.goto('/#obras')
  await page.getByRole('group', {name:'Filtrar por artista'}).getByRole('button',{name:artists.jeiel.name,exact:true}).click()
  const expected = artworks.find(work=>(work.artist ?? work.selection)==='jeiel')!
  await page.locator('.work').first().click()
  await page.getByText('Quero um projeto nessa linha').click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByRole('radio',{name:'Jeiel'})).toBeChecked()
  await expect(dialog.locator('.reference')).toContainText(expected.title)
  await dialog.locator('#idea').fill('Desenho floral, 12 cm, braço & ombro.')
  const href = await dialog.getByText('Continuar no WhatsApp').getAttribute('href')
  const dest = new URL(href!)
  expect(dest.host).toBe('wa.me')
  expect(dest.searchParams.get('text')).toContain('Jeiel')
  expect(dest.searchParams.get('text')).toContain(expected.title)
  expect(dest.searchParams.get('text')).toContain('braço & ombro')
  await dialog.getByRole('button',{name:'Fechar'}).click()
  await expect(dialog).not.toBeVisible()
  await page.getByRole('button',{name:'Todos',exact:true}).click()
  await page.locator('.work[data-art="soberano"]').click()
  await page.getByText('Quero um projeto nessa linha').click()
  await expect(dialog.getByRole('radio',{name:'Jhonatas'})).toBeChecked()
  await expect(dialog.locator('.reference')).toContainText('Soberano')
  await dialog.getByRole('button',{name:'Fechar'}).click()
  await expect(dialog).not.toBeVisible()
  await page.locator('.book-small').click()
  await expect(page.getByRole('dialog')).not.toContainText(expected.title)
  await expect(page.getByRole('radio',{name:'Sem preferência'})).toBeChecked()
})

test('Etapas, estúdio, convite e retorno ao início', async ({page}) => {
  await page.goto('/#processo')
  for(const [i,step] of (await page.locator('.steps button').all()).entries()){
    if (i>0) await step.click()
    await expect(step).toHaveAttribute('aria-expanded','true')
    await expect(page.locator('.steps [aria-expanded=true]')).toHaveCount(1)
  }
  await expect(page.locator('.future')).toContainText(studio.space.next)
  await expect(page.locator('iframe')).toHaveCount(0)
  await page.locator('.space .text-link').click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await page.keyboard.press('Escape')
  await page.locator('footer .primary').click()
  await page.getByRole('button',{name:'Fechar',exact:true}).click()
  await page.getByText('Voltar ao topo').click()
  await expect.poll(()=>page.evaluate(()=>window.scrollY)).toBe(0)
})

test('Movimento reduzido, acessibilidade e fotos carregadas', async ({page}) => {
  await page.emulateMedia({reducedMotion:'reduce'})
  await page.goto('/',{waitUntil:'networkidle'})
  await expect(page.locator('canvas')).toHaveCount(0)
  await expect(page.locator('html')).not.toHaveClass(/lenis/)
  await audit(page)
  for(const thumbnail of await page.locator('.work img').all()) {
    await thumbnail.scrollIntoViewIfNeeded()
    await loaded(thumbnail)
  }
  await page.locator('.work').first().click()
  await loaded(page.locator('.high-res img'))
  await audit(page)
  await page.getByText('Quero um projeto nessa linha').click()
  await audit(page)
  await noOverflow(page)
})

test('A capa continua legível sem WebGL ou com uma tela estreita', async ({page,isMobile}) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'WebGL2RenderingContext', {value: undefined})
  })
  if (isMobile) await page.setViewportSize({width:320,height:650})
  await page.goto('/',{waitUntil:'networkidle'})
  await loaded(page.locator('.cover-plate[aria-hidden=false] img'))
  await expect(page.locator('canvas')).toHaveCount(0)
  const book = page.getByRole('banner').getByRole('button', { name: 'Agendar' })
  await expect(book).toBeInViewport()
  await noOverflow(page)
  await book.click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await noOverflow(page)
})

test('A cena responde ao ponteiro e a galeria responde ao gesto de deslizar', async ({page,isMobile}) => {
  if (isMobile) {
    await page.goto('/#obras')
    await page.locator('.work').first().click()
    const zoom = page.locator('.zoom')
    await zoom.dispatchEvent('touchstart',{touches:[{identifier:1,clientX:280,clientY:250}]})
    await zoom.dispatchEvent('touchend',{changedTouches:[{identifier:1,clientX:60,clientY:260}]})
    await expect(page.locator('#work-title')).toHaveText(artworks[1].title)
  } else {
    await page.goto('/')
    await page.locator('.art-stage[data-ready=true]').waitFor({timeout:12000})
    await page.mouse.move(100,300)
    await page.waitForTimeout(1400)
    const clip = { x:570,y:200,width:420,height:465 }
    const first = await page.screenshot({clip})
    await page.mouse.move(1320,720)
    await page.waitForTimeout(1100)
    const second = await page.screenshot({clip})
    expect(second.equals(first)).toBe(false)
    await page.emulateMedia({reducedMotion:'reduce'})
    await expect(page.locator('canvas')).toHaveCount(0)
    await expect(page.locator('.art-stage')).toHaveAttribute('data-ready','false')
  }
})

test('Palco 3D contínuo, máquina rotativa no Ritual, lupa macro e som ambiente', async ({page, isMobile}) => {
  await page.goto('/', {waitUntil: 'networkidle'})
  const soundBtn = page.getByRole('button', {name: /áudio ambiente do estúdio/})
  await expect(soundBtn).toHaveAttribute('aria-pressed', 'false')
  await soundBtn.click()
  await expect(soundBtn).toHaveAttribute('aria-pressed', 'true')
  await soundBtn.click()
  await expect(soundBtn).toHaveAttribute('aria-pressed', 'false')

  if (!isMobile) {
    await page.locator('.art-stage[data-ready=true]').waitFor({timeout: 12000})
    await page.locator('.process-detail[data-webgl-ritual=true]').waitFor({timeout: 12000})

    await page.locator('#processo').scrollIntoViewIfNeeded()
    await page.locator('.steps button').nth(1).click()
    await expect.poll(() => page.locator('.process-detail').getAttribute('data-beat')).toBe('1')

    await page.locator('.steps button').nth(2).click()
    await expect.poll(() => page.locator('.process-detail').getAttribute('data-beat')).toBe('2')

    await page.locator('#obras').scrollIntoViewIfNeeded()
    await page.locator('.work').first().click()
    const dialog = page.getByRole('dialog')
    await loaded(dialog.locator('.high-res img'))
    const loupeBtn = dialog.getByRole('button', {name: 'Lente macro'})
    await loupeBtn.click()
    await expect(loupeBtn).toHaveAttribute('aria-pressed', 'true')
    await expect(dialog.locator('.macro-loupe')).toHaveCount(1)
  }
})

test('Agenda indisponível não oferece horários fictícios e permite tentar de novo', async ({page}) => {
  await simulateStudio(page)
  await page.route('**/rpc/get_public_availability', route => route.fulfill({json:null}), {times:1})
  await page.goto('/')
  await page.locator('.book-small').click()
  await expect(page.getByRole('alert')).toContainText('consultar a agenda')
  await expect(page.locator('.hour-chip')).toHaveCount(0)
  await expect(page.getByRole('button', {name:'Reservar horário'})).toBeDisabled()
  await page.getByText('Tentar novamente').click()
  await expect(page.locator('.hour-chip')).toHaveText('10:00')
  await page.getByRole('button',{name:'Reservar horário'}).click()
  await expect(page.getByRole('alert')).toContainText('nome')
})

test('Painel abre por link direto e acompanha o histórico do navegador', async ({page}) => {
  await page.goto('/painel')
  await expect(page.locator('#panel-email')).toBeVisible()
  await noOverflow(page)
  await page.getByText('Voltar ao site').click()
  await page.locator('.footer-links button').click()
  await expect(page.locator('#panel-email')).toBeVisible()
  await page.goBack()
  await expect(page.locator('.masthead')).toBeVisible()
  await page.goForward()
  await expect(page.locator('#panel-email')).toBeVisible()
  await page.locator('.panel-topbar .wordmark').click()
  await expect(page.locator('.masthead')).toBeVisible()
})

test('Canais individuais e roteamento justo entre Jhonatas e Jeiel', async ({page}) => {
  const mockArtists = [
    { id: 'jhonatas', name: 'Jhonatas', whatsapp: '5584111111111', instagram: 'jhonatastattoo', has_whatsapp: true, free_slots: 12 },
    { id: 'jeiel', name: 'Jeiel', whatsapp: '5584222222222', instagram: 'jeieltattoo', has_whatsapp: true, free_slots: 4 },
  ]
  const mockStudio = { studio_name: 'JJ TATTOO Estúdio', address: 'Rua Teste', maps_url: 'https://example.invalid/', google_rating: 4.9, google_reviews_count: 13 }

  await page.route('**/rest/v1/rpc/get_public_channels', route =>
    route.fulfill({ json: { studio: mockStudio, artists: mockArtists } })
  )
  await page.route('**/rest/v1/rpc/get_public_availability', route =>
    route.fulfill({
      json: {
        today: '2030-06-10',
        studio: mockStudio,
        artists: mockArtists,
        days: [{ date: '2030-06-10', jhonatas: [10, 11], jeiel: [14], any: [10, 11, 14] }],
      },
    })
  )

  await page.goto('/#artistas')
  // Links diretos na seção Artistas refletem ao vivo os dados cadastrados no Painel
  await expect(page.locator('#jhonatas').getByRole('link', { name: 'WhatsApp de Jhonatas' })).toHaveAttribute('href', 'https://wa.me/5584111111111')
  await expect(page.locator('#jhonatas').getByRole('link', { name: 'Instagram' })).toHaveAttribute('href', /jhonatastattoo/)
  await expect(page.locator('#jeiel').getByRole('link', { name: 'WhatsApp de Jeiel' })).toHaveAttribute('href', 'https://wa.me/5584222222222')
  await expect(page.locator('#jeiel').getByRole('link', { name: 'Instagram' })).toHaveAttribute('href', /jeieltattoo/)

  await page.locator('#jhonatas').getByRole('button', { name: 'Agendar com Jhonatas' }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByRole('radio', { name: 'Jhonatas' })).toBeChecked()
  await expect(dialog.getByText('Continuar no WhatsApp')).toHaveAttribute('href', /^https:\/\/wa\.me\/5584111111111\?/)
  await expect(dialog.getByRole('link', { name: 'Instagram' })).toHaveAttribute('href', /jhonatastattoo/)

  await dialog.getByRole('radio', { name: 'Jeiel' }).click({ force: true })
  await expect(dialog.getByText('Continuar no WhatsApp')).toHaveAttribute('href', /^https:\/\/wa\.me\/5584222222222\?/)
  await expect(dialog.getByRole('link', { name: 'Instagram' })).toHaveAttribute('href', /jeieltattoo/)

  // Sem preferência direciona automaticamente para quem tem mais vagas livres (Jhonatas: 12 > Jeiel: 4)
  await dialog.getByRole('radio', { name: 'Sem preferência' }).click({ force: true })
  await expect(dialog.getByText('Continuar no WhatsApp')).toHaveAttribute('href', /^https:\/\/wa\.me\/5584111111111\?/)
  await expect(dialog.getByRole('link', { name: 'Instagram' })).toHaveCount(0)
  await dialog.getByRole('button', { name: 'Fechar' }).click()

  // Rodapé reflete os canais individuais vindos do Painel para ambos os residentes
  const cards = page.locator('footer .partner-card')
  await expect(cards.nth(0).getByRole('link', { name: 'WhatsApp' })).toHaveAttribute('href', 'https://wa.me/5584111111111')
  await expect(cards.nth(1).getByRole('link', { name: 'WhatsApp' })).toHaveAttribute('href', 'https://wa.me/5584222222222')
  await page.locator('footer .partner-strip').getByRole('button', { name: 'Agendar com Jeiel' }).click()
  await expect(dialog.getByRole('radio', { name: 'Jeiel' })).toBeChecked()
  await dialog.getByRole('button', { name: 'Fechar' }).click()
})

test('Reserva, passe, notificação push e painel com Supabase simulado', async ({page}) => {
  const { pushCalls } = await simulateStudio(page)
  await bookingJourney(page, 'teste@example.invalid', 'simulado', true)
  expect(pushCalls).toEqual(
    expect.arrayContaining([expect.objectContaining({ mode: 'booking', access_token: 'qa-pass' })])
  )
  await page.goto('/?sessao=qa-pass')
  await expect(page.getByRole('dialog')).toContainText('Link inválido')
  await page.keyboard.press('Escape')
  await expect(page).toHaveURL('/')
})

test.describe('Integração manual em ambiente de testes', () => {
  test('Fluxo completo Supabase com escrita', async ({page, isMobile}) => {
    const { QA_STUDIO_URL, QA_STUDIO_EMAIL, QA_STUDIO_PASSWORD } = process.env
    test.skip(isMobile || !QA_STUDIO_URL || !QA_STUDIO_EMAIL || !QA_STUDIO_PASSWORD,
      'Requer um projeto de testes e credenciais externas')
    // Impede que uma build apontada para outro projeto faça alterações.
    await page.route('**/*', route => {
      const origin = new URL(route.request().url()).origin
      return origin === 'http://127.0.0.1:4173' || origin === QA_STUDIO_URL ? route.continue() : route.abort()
    })
    await bookingJourney(page, QA_STUDIO_EMAIL!, QA_STUDIO_PASSWORD!)
  })
})

async function bookingJourney(page: Page, email: string, password: string, simulated = false) {
  await page.goto('/#estudio', {waitUntil: 'networkidle'})
  await expect(page.locator('.google-rating')).toContainText('4,9')
  await expect(page.locator('.google-rating')).toContainText('13 avaliações')

  // 1. Cliente cria uma pré-reserva horária com "Sem preferência" (roteamento inteligente)
  await page.locator('.space .text-link').click()
  const dialog = page.getByRole('dialog')
  await expect(dialog).toBeVisible()
  await expect(dialog.getByRole('radio', {name: 'Sem preferência'})).toBeChecked()
  await expect(dialog.locator('.hour-chip').first()).toBeVisible({timeout: 10000})
  await dialog.locator('.hour-chip').first().click()
  await dialog.locator('#body-part').selectOption('Antebraço')
  await dialog.locator('#tattoo-size').selectOption('8 a 15 cm (Média)')
  await dialog.locator('#idea').fill('Teste automatizado E2E — ramo fine line.')
  if (simulated) {
    await dialog.locator('#ref-files').setInputFiles('public/assets/processed/arcanjo-sm.webp')
    await expect(dialog.locator('.ref-thumb')).toHaveCount(1)
    await dialog.getByRole('button',{name:'Remover referência 1'}).click()
    await expect(dialog.locator('.ref-thumb')).toHaveCount(0)
  }
  await dialog.locator('#client-name').fill('Cliente Teste E2E')
  await dialog.locator('#client-phone').fill('84999990000')
  await dialog.getByRole('button', {name: /Reservar horário/}).click()

  await expect(dialog.locator('#booking-title')).toContainText('JJ-', {timeout: 12000})
  const code = (await dialog.locator('#booking-title').textContent())!.trim()
  const whatsapp = new URL((await dialog.locator('a[href^="https://wa.me/"]').getAttribute('href'))!)
  expect(whatsapp.searchParams.get('text')).toContain(code)
  expect(whatsapp.searchParams.get('text')).toContain('/?sessao=')

  // 2. Abre o Cartão de Sessão VIP gerado
  await dialog.getByRole('button', {name: /Cartão de Sessão VIP/}).click()
  await expect(page.getByRole('dialog')).toContainText(code)
  await expect(page.getByRole('dialog')).toContainText('Em análise')
  await page.keyboard.press('Escape')

  // 3. Tatuador entra no Painel com login individual, confirma a sessão (liberando VIP) e exclui o teste
  await page.goto('/?painel=1', {waitUntil: 'networkidle'})
  await page.locator('#panel-email').fill(email)
  await page.locator('#panel-pwd').fill(password)
  await page.getByRole('button', {name: 'Entrar no painel'}).click()

  const card = page.locator('.panel-card', {hasText: code})
  await expect(card).toBeVisible({timeout: 12000})
  await noOverflow(page)
  await card.getByRole('button').click()
  await dialog.getByRole('combobox', {name: 'Status', exact: true}).selectOption('confirmado')
  await dialog.getByRole('button', {name: 'Salvar alterações'}).click()
  await expect(dialog).toContainText('Alterações salvas.', {timeout: 10000})
  if (simulated) {
    await page.goto('/?sessao=qa-pass')
    await expect(dialog).toContainText('Sessão confirmada')
    await expect(dialog.locator('.pass-vip')).toBeVisible()
    const download = page.waitForEvent('download')
    await dialog.getByText('Salvar na Agenda (.ics)').click()
    expect((await download).suggestedFilename()).toBe(code+'.ics')
    await page.goto('/painel')
    await page.locator('.push-pill').click()
    await expect(page.locator('#alertas-celular')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Ativar alertas neste celular' })).toBeVisible()
    await noOverflow(page)
    await page.getByRole('navigation', { name: 'Seções do painel' }).getByRole('button', { name:'Pedidos' }).click()
    await card.getByRole('button').click()
  }

  page.once('dialog', d => d.accept())
  await dialog.getByRole('button', {name: 'Excluir'}).click()
  await expect(card).toHaveCount(0, {timeout: 10000})
}
