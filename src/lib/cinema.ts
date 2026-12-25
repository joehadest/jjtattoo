import type { ArtistId } from '../data/studio'

export type FlipOrigin = {
  id: string
  rect: { left: number; top: number; width: number; height: number }
}

type Listener = () => void

class CinemaBus {
  artist: ArtistId = 'jhonatas'
  artistSwitchCount = 0
  heroReady = false
  heroEntranceCount = 0
  processStep = 0
  processStepPinnedUntil = 0
  ritualReady = false
  ritualOrbit = { yaw: 0, pitch: 0, dragging: false }
  closingMagnet = { active: false, x: 0, y: 0 }
  scrollVelocity = 0
  flipOrigin: FlipOrigin | null = null
  private listeners = new Set<Listener>()
  private wakers = new Set<Listener>()

  subscribe(fn: Listener) {
    this.listeners.add(fn)
    return () => { this.listeners.delete(fn) }
  }

  onWake(fn: Listener) {
    this.wakers.add(fn)
    return () => { this.wakers.delete(fn) }
  }

  wake() {
    for (const fn of this.wakers) fn()
  }

  private emit() {
    for (const fn of this.listeners) fn()
  }

  setHeroReady(ready: boolean) {
    if (this.heroReady !== ready) {
      this.heroReady = ready
      this.emit()
    }
  }

  triggerHeroEntrance() {
    this.heroEntranceCount += 1
    this.emit()
    this.wake()
  }

  setArtist(id: ArtistId) {
    if (this.artist !== id) {
      this.artist = id
      this.artistSwitchCount += 1
      this.emit()
      this.wake()
    }
  }

  setProcessStep(step: number, userInitiated = false) {
    this.processStep = step
    if (userInitiated) {
      this.processStepPinnedUntil = performance.now() + 6000
    }
    this.emit()
    this.wake()
  }

  releaseProcessPin() {
    this.processStepPinnedUntil = 0
  }

  setRitualReady(ready: boolean) {
    if (this.ritualReady !== ready) {
      this.ritualReady = ready
      this.emit()
    }
  }

  setRitualOrbit(yaw: number, pitch: number, dragging = this.ritualOrbit.dragging) {
    this.ritualOrbit.yaw = yaw
    this.ritualOrbit.pitch = pitch
    this.ritualOrbit.dragging = dragging
    this.wake()
  }

  setClosingMagnet(active: boolean, x = 0, y = 0) {
    this.closingMagnet.active = active
    this.closingMagnet.x = x
    this.closingMagnet.y = y
    this.wake()
  }

  setScrollVelocity(velocity: number) {
    this.scrollVelocity = velocity
  }
}

export const cinema = new CinemaBus()
