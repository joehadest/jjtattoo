// Síntese sonora procedural de galeria via Web Audio API (zero arquivos MP3 externos).
// Mutado por padrão (opt-in pelo visitante no cabeçalho).

type AudioNodes = {
  ctx: AudioContext
  master: GainNode
  roomFilter: BiquadFilterNode
  roomGain: GainNode
  purrGain: GainNode
}

let enabled = false
let nodes: AudioNodes | null = null
const listeners = new Set<(on: boolean) => void>()

function createNoiseBuffer(ctx: AudioContext, seconds = 2.5) {
  const length = Math.floor(ctx.sampleRate * seconds)
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate)
  const data = buffer.getChannelData(0)
  let last = 0
  for (let i = 0; i < length; i++) {
    const white = Math.random() * 2 - 1
    last = (last + 0.024 * white) / 1.024
    data[i] = last * 2.8
  }
  return buffer
}

function ensureContext(): AudioNodes | null {
  if (typeof window === 'undefined') return null
  if (nodes) return nodes
  const Ctor = window.AudioContext || (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  if (!Ctor) return null
  const ctx = new Ctor()
  const master = ctx.createGain()
  master.gain.value = 0.0001
  master.connect(ctx.destination)

  // Textura atmosférica quase subliminar de sala de exposição
  const noise = ctx.createBufferSource()
  noise.buffer = createNoiseBuffer(ctx)
  noise.loop = true
  const roomFilter = ctx.createBiquadFilter()
  roomFilter.type = 'lowpass'
  roomFilter.frequency.value = 155
  roomFilter.Q.value = 0.7
  const roomGain = ctx.createGain()
  roomGain.gain.value = 0.055
  noise.connect(roomFilter)
  roomFilter.connect(roomGain)
  roomGain.connect(master)
  noise.start()

  // Harmônico sutil da máquina rotativa (ativo apenas no macro de agulha do Ritual)
  const purrOsc = ctx.createOscillator()
  purrOsc.type = 'triangle'
  purrOsc.frequency.value = 92
  const purrFilter = ctx.createBiquadFilter()
  purrFilter.type = 'lowpass'
  purrFilter.frequency.value = 210
  const purrGain = ctx.createGain()
  purrGain.gain.value = 0.0001
  purrOsc.connect(purrFilter)
  purrFilter.connect(purrGain)
  purrGain.connect(master)
  purrOsc.start()

  nodes = { ctx, master, roomFilter, roomGain, purrGain }
  return nodes
}

export function isSoundEnabled() {
  return enabled
}

export function subscribeSound(fn: (on: boolean) => void) {
  listeners.add(fn)
  return () => { listeners.delete(fn) }
}

export function toggleSound() {
  enabled = !enabled
  const audio = ensureContext()
  if (audio) {
    if (enabled && audio.ctx.state === 'suspended') {
      void audio.ctx.resume()
    }
    const now = audio.ctx.currentTime
    audio.master.gain.cancelScheduledValues(now)
    audio.master.gain.setTargetAtTime(enabled ? 0.34 : 0.0001, now, 0.14)
    if (enabled) playWatchDetent(1)
  }
  for (const fn of listeners) fn(enabled)
  return enabled
}

export function modulateRoomByVelocity(velocity: number) {
  if (!enabled || !nodes) return
  const speed = Math.min(1, Math.abs(velocity))
  const now = nodes.ctx.currentTime
  nodes.roomFilter.frequency.setTargetAtTime(150 + speed * 240, now, 0.08)
  nodes.roomGain.gain.setTargetAtTime(0.05 + speed * 0.045, now, 0.08)
}

export function setNeedlePurr(amount: number) {
  if (!nodes) return
  const target = enabled ? Math.max(0.0001, Math.min(1, amount) * 0.026) : 0.0001
  nodes.purrGain.gain.setTargetAtTime(target, nodes.ctx.currentTime, 0.12)
}

/** Chicote de ar + ressonância de aço escovado ao alternar artista na capa. */
export function playArtistWhip() {
  if (!enabled) return
  const audio = ensureContext()
  if (!audio) return
  const { ctx, master } = audio
  const now = ctx.currentTime

  // Sopro de lente
  const src = ctx.createBufferSource()
  src.buffer = createNoiseBuffer(ctx, 0.45)
  const bp = ctx.createBiquadFilter()
  bp.type = 'bandpass'
  bp.Q.value = 1.8
  bp.frequency.setValueAtTime(190, now)
  bp.frequency.exponentialRampToValueAtTime(680, now + 0.13)
  bp.frequency.exponentialRampToValueAtTime(140, now + 0.42)
  const gain = ctx.createGain()
  gain.gain.setValueAtTime(0.0001, now)
  gain.gain.linearRampToValueAtTime(0.13, now + 0.09)
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.42)
  src.connect(bp)
  bp.connect(gain)
  gain.connect(master)
  src.start(now)
  src.stop(now + 0.44)

  // Fio de aço harmônico
  const osc = ctx.createOscillator()
  osc.type = 'sine'
  osc.frequency.setValueAtTime(528, now)
  osc.frequency.exponentialRampToValueAtTime(440, now + 0.36)
  const chime = ctx.createGain()
  chime.gain.setValueAtTime(0.0001, now)
  chime.gain.linearRampToValueAtTime(0.032, now + 0.02)
  chime.gain.exponentialRampToValueAtTime(0.0001, now + 0.38)
  osc.connect(chime)
  chime.connect(master)
  osc.start(now)
  osc.stop(now + 0.4)
}

/** Clique mecânico de relojoaria para o regulador da máquina rotativa e filtros. */
export function playWatchDetent(step = 0) {
  if (!enabled) return
  const audio = ensureContext()
  if (!audio) return
  const { ctx, master } = audio
  const now = ctx.currentTime
  const osc = ctx.createOscillator()
  osc.type = 'sine'
  osc.frequency.setValueAtTime(1950 + step * 210, now)
  osc.frequency.exponentialRampToValueAtTime(620, now + 0.038)
  const gain = ctx.createGain()
  gain.gain.setValueAtTime(0.065, now)
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.042)
  osc.connect(gain)
  gain.connect(master)
  osc.start(now)
  osc.stop(now + 0.045)
}

/** Sino suave de dois tons para avisar de novo agendamento ao vivo no Painel. */
export function playBookingBell() {
  if (typeof window === 'undefined') return
  const Ctor = window.AudioContext || (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  if (!Ctor) return
  try {
    const ctx = nodes?.ctx ?? new Ctor()
    if (ctx.state === 'suspended') void ctx.resume()
    const now = ctx.currentTime
    const notes = [659.25, 987.77]
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.type = 'sine'
      osc.frequency.setValueAtTime(freq, now + idx * 0.13)
      gain.gain.setValueAtTime(0.0001, now + idx * 0.13)
      gain.gain.linearRampToValueAtTime(0.08, now + idx * 0.13 + 0.02)
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.13 + 0.42)
      osc.connect(gain)
      gain.connect(ctx.destination)
      osc.start(now + idx * 0.13)
      osc.stop(now + idx * 0.13 + 0.45)
    })
  } catch {
    // Ignora bloqueio de autoplay se ainda não houve gesto
  }
}

/** Toque seco em papel algodão ao abrir uma obra. */
export function playPaperTouch() {
  if (!enabled) return
  const audio = ensureContext()
  if (!audio) return
  const { ctx, master } = audio
  const now = ctx.currentTime
  const src = ctx.createBufferSource()
  src.buffer = createNoiseBuffer(ctx, 0.14)
  const filter = ctx.createBiquadFilter()
  filter.type = 'bandpass'
  filter.frequency.value = 920
  filter.Q.value = 0.9
  const gain = ctx.createGain()
  gain.gain.setValueAtTime(0.0001, now)
  gain.gain.linearRampToValueAtTime(0.075, now + 0.015)
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.11)
  src.connect(filter)
  filter.connect(gain)
  gain.connect(master)
  src.start(now)
  src.stop(now + 0.12)
}
