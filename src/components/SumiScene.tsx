import { Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Canvas, useFrame, useLoader, useThree } from '@react-three/fiber'
import {
  CanvasTexture,
  Color,
  CubeUVReflectionMapping,
  LoadingManager,
  MathUtils,
  Mesh,
  MeshStandardMaterial,
  Plane,
  SRGBColorSpace,
  TextureLoader,
  Vector3,
} from 'three'
import type { DirectionalLight, Group, Material, MeshBasicMaterial, Object3D } from 'three'
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js'
import dracoWasm from 'three/examples/jsm/libs/draco/gltf/draco_decoder.wasm?url'
import dracoWrapper from 'three/examples/jsm/libs/draco/gltf/draco_wasm_wrapper.js?url'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js'
import { cinema } from '../lib/cinema'
import { setNeedlePurr } from '../lib/sound'
import { media } from './Photo'
import { sessions } from '../data/studio'

const photos = sessions.map(artist => media(artist.session + '-layer.webp'))

const decoderFiles: Record<string, string> = {
  'draco_decoder.wasm': dracoWasm,
  'draco_wasm_wrapper.js': dracoWrapper,
}
const manager = new LoadingManager().setURLModifier(url => decoderFiles[url] ?? url)
const draco = new DRACOLoader(manager).setWorkerLimit(2)

const useSculpture = () =>
  useLoader(GLTFLoader, '/assets/3d/sumi.glb', loader => {
    loader.setDRACOLoader(draco)
  })

const useRitualModel = () =>
  useLoader(GLTFLoader, '/assets/3d/ritual.glb', loader => {
    loader.setDRACOLoader(draco)
  })

type Props = { id: string; ready?: boolean; onReady: (value: boolean) => void }

type SectionMetric = { top: number; height: number }

type LayoutCache = {
  vw: number
  vh: number
  heroTop: number
  heroHeight: number
  heroOriginX: number
  heroOriginY: number
  heroScale: number
  manifesto: SectionMetric | null
  artists: SectionMetric | null
  gallery: SectionMetric | null
  process: SectionMetric | null
  closing: SectionMetric | null
  ritual: {
    anchorEl: HTMLElement | null
    gridTop: number
    gridHeight: number
    titleHeight: number
    detailOffsetTop: number
    left: number
    width: number
    height: number
    stickyTopPx: number
    isSticky: boolean
  } | null
}

function measureLayout(): LayoutCache {
  const vw = window.innerWidth
  const vh = window.innerHeight
  const sy = window.scrollY

  const sec = (el: HTMLElement | null): SectionMetric | null => {
    if (!el) return null
    const r = el.getBoundingClientRect()
    return { top: r.top + sy, height: Math.max(1, r.height) }
  }

  const heroEl = document.getElementById('inicio')
  const stageEl = heroEl?.querySelector<HTMLElement>('.art-stage')
  let heroTop = 0
  let heroHeight = vh
  let heroOriginX = 0
  let heroOriginY = 0
  let heroScale = Math.min(vw, vh) / 1600

  if (heroEl && stageEl) {
    const hRect = heroEl.getBoundingClientRect()
    const stRect = stageEl.getBoundingClientRect()
    heroTop = hRect.top + sy
    heroHeight = Math.max(1, hRect.height)
    const relCx = stRect.left - hRect.left + stRect.width * 0.5
    // A paralaxe do pôster não deve deslocar o centro da cena ao redimensionar.
    const visualTop = stageEl.parentElement?.getBoundingClientRect().top ?? hRect.top
    const relCy = stRect.top - visualTop + stRect.height * 0.5
    heroOriginX = (relCx - vw * 0.5) / 100
    heroOriginY = (vh * 0.5 - relCy) / 100
    heroScale = stRect.width / 1600
  }

  const processEl = document.getElementById('processo')
  const gridEl = processEl?.querySelector<HTMLElement>('.process-grid')
  const titleEl = processEl?.querySelector<HTMLElement>('.process-title')
  const detailEl = processEl?.querySelector<HTMLElement>('.process-detail') ?? null
  let ritual: LayoutCache['ritual'] = null

  if (gridEl && titleEl && detailEl) {
    const gRect = gridEl.getBoundingClientRect()
    const tRect = titleEl.getBoundingClientRect()
    const dRect = detailEl.getBoundingClientRect()
    const style = window.getComputedStyle(titleEl)
    const isSticky = style.position === 'sticky'
    const stickyTopPx = isSticky ? parseFloat(style.top) || vh * 0.15 : 0
    ritual = {
      anchorEl: detailEl,
      gridTop: gRect.top + sy,
      gridHeight: gRect.height,
      titleHeight: tRect.height,
      detailOffsetTop: dRect.top - tRect.top,
      left: dRect.left,
      width: dRect.width,
      height: dRect.height,
      stickyTopPx,
      isSticky,
    }
  }

  return {
    vw,
    vh,
    heroTop,
    heroHeight,
    heroOriginX,
    heroOriginY,
    heroScale,
    manifesto: sec(document.getElementById('manifesto')),
    artists: sec(document.getElementById('artistas')),
    gallery: sec(document.getElementById('obras')),
    process: sec(processEl),
    closing: sec(document.querySelector<HTMLElement>('footer.closing')),
    ritual,
  }
}

type PenPose = {
  scale: number
  offsetX: number
  offsetY: number
  rx: number
  ry: number
  rz: number
  explode: number
  macro: number
}

const PEN_POSES: readonly PenPose[] = [
  // 01: Silhueta diagonal clássica com monograma JJ iluminado
  { scale: 1.04, offsetX: 0.0, offsetY: 0.04, rx: 0.16, ry: 0.32, rz: 0.44, explode: 0.0, macro: 0.0 },
  // 02: Vista explodida de relojoaria — 9 subconjuntos abertos no eixo axial
  { scale: 0.72, offsetX: -0.1, offsetY: 0.05, rx: 0.24, ry: -0.34, rz: 0.26, explode: 1.0, macro: 0.0 },
  // 03: Macro na ponteira translúcida, 5 agulhas em curso, lacre cinábrio e primeiro anel recartilhado
  { scale: 2.15, offsetX: -1.15, offsetY: -0.18, rx: 0.18, ry: 0.22, rz: 0.25, explode: 0.0, macro: 1.0 },
  // 04: Equilíbrio editorial horizontal de repouso
  { scale: 0.98, offsetX: 0.0, offsetY: 0.02, rx: -0.06, ry: 0.18, rz: 0.10, explode: 0.0, macro: 0.0 },
]

const EXPLODE_OFFSETS: Record<string, number> = {
  Asm_Drop: -3.05,
  Asm_Needles: -2.15,
  Asm_Cartridge_Glass: -1.25,
  Asm_Cartridge_Core: -0.48,
  Asm_Nose: 0.22,
  Asm_Grip: 0.88,
  Asm_Regulator: 1.82,
  Asm_Barrel: 2.72,
  Asm_Motor: 3.85,
}

function samplePose(beat: number): PenPose {
  const clamped = MathUtils.clamp(beat, 0, PEN_POSES.length - 1)
  const i = Math.min(PEN_POSES.length - 2, Math.floor(clamped))
  const t = MathUtils.smoothstep(clamped - i, 0, 1)
  const a = PEN_POSES[i]
  const b = PEN_POSES[i + 1]
  return {
    scale: MathUtils.lerp(a.scale, b.scale, t),
    offsetX: MathUtils.lerp(a.offsetX, b.offsetX, t),
    offsetY: MathUtils.lerp(a.offsetY, b.offsetY, t),
    rx: MathUtils.lerp(a.rx, b.rx, t),
    ry: MathUtils.lerp(a.ry, b.ry, t),
    rz: MathUtils.lerp(a.rz, b.rz, t),
    explode: MathUtils.lerp(a.explode, b.explode, t),
    macro: MathUtils.lerp(a.macro, b.macro, t),
  }
}

function makeContactShadowTexture() {
  const canvas = document.createElement('canvas')
  canvas.width = 192
  canvas.height = 96
  const ctx = canvas.getContext('2d')!
  const grad = ctx.createRadialGradient(96, 48, 4, 96, 48, 88)
  grad.addColorStop(0, 'rgba(24, 16, 10, 0.34)')
  grad.addColorStop(0.52, 'rgba(24, 16, 10, 0.14)')
  grad.addColorStop(1, 'rgba(24, 16, 10, 0)')
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, 192, 96)
  const tex = new CanvasTexture(canvas)
  tex.needsUpdate = true
  return tex
}

function RitualMachine({
  pointer,
  layout,
}: {
  pointer: React.RefObject<{ x: number; y: number }>
  layout: React.RefObject<LayoutCache | null>
}) {
  const gltf = useRitualModel()
  const invalidate = useThree(state => state.invalidate)
  const webgl = useThree(state => state.gl)
  const rootRef = useRef<Group>(null)
  const penRef = useRef<Group>(null)
  const pivotRef = useRef<Group>(null)
  const shadowMatRef = useRef<MeshBasicMaterial>(null)
  const shadowMeshRef = useRef<Mesh>(null)
  const partsRef = useRef<Record<string, Object3D>>({})
  const lastBeatAttr = useRef('')
  const clipPlanes = useMemo(() => [
    new Plane(new Vector3(-1, 0, 0), 100),
    new Plane(new Vector3(0, -1, 0), 100),
  ], [])
  const anim = useRef({
    beat: 0,
    orbitYaw: 0,
    orbitPitch: 0,
    time: 0,
  })
  const shadowTex = useMemo(() => makeContactShadowTexture(), [])

  useLayoutEffect(() => {
    const map: Record<string, Object3D> = {}
    gltf.scene.traverse(node => {
      if (node.name.startsWith('Asm_')) {
        map[node.name] = node
      }
      if (node instanceof Mesh) {
        const mats = Array.isArray(node.material) ? node.material : [node.material]
        const nextMats = mats.map((mat: Material) => {
          if (!(mat instanceof MeshStandardMaterial)) return mat
          const cloned = mat.clone()
          cloned.clippingPlanes = clipPlanes
          if (node.name === 'Asm_Cartridge_Glass' || cloned.name.includes('cartucho')) {
            cloned.transparent = true
            cloned.opacity = 0.33
            cloned.roughness = 0.09
            cloned.metalness = 0.14
            cloned.depthWrite = false
            cloned.envMapIntensity = 2.6
          } else if (cloned.name.includes('laca')) {
            cloned.color = new Color('#9e1b10')
            cloned.emissive = new Color('#3c0703')
            cloned.emissiveIntensity = 0.38
            cloned.roughness = 0.2
            cloned.metalness = 0.45
          } else if (cloned.name.includes('inox')) {
            cloned.metalness = 0.99
            cloned.roughness = 0.15
            cloned.envMapIntensity = 2.4
          } else if (cloned.name.includes('marca')) {
            cloned.color = new Color('#d9cbb8')
            cloned.roughness = 0.26
            cloned.metalness = 0.62
          } else {
            cloned.envMapIntensity = 1.85
          }
          return cloned
        })
        node.material = Array.isArray(node.material) ? nextMats : nextMats[0]
        node.renderOrder = node.name === 'Asm_Cartridge_Glass' ? 9 : 6
      }
    })
    partsRef.current = map
    cinema.setRitualReady(true)
    invalidate()
    return () => {
      webgl.localClippingEnabled = false
      setNeedlePurr(0)
      cinema.setRitualReady(false)
    }
  }, [gltf, webgl, clipPlanes, invalidate])

  useFrame((_, delta) => {
    const root = rootRef.current
    const pen = penRef.current
    const pivot = pivotRef.current
    const m = layout.current
    if (!root || !pen || !pivot || !m?.ritual || !m.process) {
      if (root) root.visible = false
      return
    }

    // Matemática pura sem getBoundingClientRect() por frame (zero layout thrashing)
    const sy = window.scrollY
    const { vw, vh, ritual, process: proc } = m
    const natTitleTop = ritual.gridTop - sy
    const maxTitleTop = ritual.gridTop + Math.max(0, ritual.gridHeight - ritual.titleHeight) - sy
    const titleTop = ritual.isSticky
      ? MathUtils.clamp(ritual.stickyTopPx, natTitleTop, Math.max(natTitleTop, maxTitleTop))
      : natTitleTop
    const detailTop = titleTop + ritual.detailOffsetTop
    const detailBottom = detailTop + ritual.height

    if (detailBottom < -180 || detailTop > vh + 180 || ritual.width < 40) {
      if (root.visible) {
        root.visible = false
        if (webgl.localClippingEnabled) webgl.localClippingEnabled = false
        setNeedlePurr(0)
      }
      return
    }
    root.visible = true

    const procTop = proc.top - sy
    const totalScroll = Math.max(1, proc.height - vh * 0.35)
    const rawProgress = MathUtils.clamp((vh * 0.58 - procTop) / totalScroll, 0, 1)
    const scrollBeat = rawProgress * 3
    const pinned = performance.now() < cinema.processStepPinnedUntil
    const targetBeat = pinned ? cinema.processStep : scrollBeat

    const dt = Math.min(delta, 0.05)
    anim.current.beat = MathUtils.damp(anim.current.beat, targetBeat, 5.4, dt)
    anim.current.orbitYaw = MathUtils.damp(anim.current.orbitYaw, cinema.ritualOrbit.yaw, 8.5, dt)
    anim.current.orbitPitch = MathUtils.damp(anim.current.orbitPitch, cinema.ritualOrbit.pitch, 8.5, dt)

    const pose = samplePose(anim.current.beat)
    const cx = (ritual.left + ritual.width * 0.5 - vw * 0.5) / 100
    const cy = (vh * 0.5 - (detailTop + ritual.height * 0.5)) / 100
    const boxW = ritual.width / 100
    const boxH = ritual.height / 100
    const baseScale = boxW / 15.44

    // Ativa planos de recorte no fragment shader APENAS durante o modo macro da etapa 03
    const needsClip = pose.macro > 0.015
    if (webgl.localClippingEnabled !== needsClip) {
      webgl.localClippingEnabled = needsClip
    }
    if (needsClip) {
      clipPlanes[0].constant = cx + boxW * 0.58
      clipPlanes[1].constant = cy + boxH * 0.78
    }

    root.position.set(cx, cy, 8)
    pen.scale.setScalar(baseScale * pose.scale)

    const px = pointer.current.x * 0.08
    const py = pointer.current.y * 0.06
    pen.rotation.set(
      pose.rx - py + anim.current.orbitPitch,
      pose.ry + px + anim.current.orbitYaw,
      pose.rz
    )
    pen.position.set(pose.offsetX * baseScale, pose.offsetY * baseScale, 0)
    pivot.position.set(pose.macro * 5.85, 0, 0)

    const beatStr = String(Math.round(MathUtils.clamp(anim.current.beat, 0, 3)))
    if (lastBeatAttr.current !== beatStr && ritual.anchorEl) {
      lastBeatAttr.current = beatStr
      ritual.anchorEl.dataset.beat = beatStr
    }

    anim.current.time += dt
    const t = anim.current.time
    const needleStroke = pose.macro > 0.04 ? Math.sin(t * 25) * 0.28 * pose.macro : 0
    for (const [name, part] of Object.entries(partsRef.current)) {
      const explodeShift = (EXPLODE_OFFSETS[name] ?? 0) * pose.explode
      if (name === 'Asm_Needles') {
        part.position.x = explodeShift + needleStroke
      } else if (name === 'Asm_Drop') {
        part.position.x = explodeShift + needleStroke * 0.42
        const pulse = 1 + (pose.macro > 0.04 ? Math.sin(t * 25 - 0.85) * 0.09 * pose.macro : 0)
        part.scale.set(pulse, 1 / Math.sqrt(pulse), 1 / Math.sqrt(pulse))
      } else {
        part.position.x = explodeShift
      }

      if (name === 'Asm_Regulator') {
        part.rotation.x = pose.explode * 2.35
      } else if (name === 'Asm_Motor') {
        part.rotation.x = -pose.explode * 0.65
      }
    }

    if (shadowMeshRef.current && shadowMatRef.current) {
      const shadowWidth = boxW * (0.94 + pose.explode * 0.34)
      shadowMeshRef.current.position.set(0.18, -boxH * 0.34, -4)
      shadowMeshRef.current.scale.set(shadowWidth, shadowWidth * 0.22, 1)
      shadowMeshRef.current.rotation.z = pose.rz * 0.38
      shadowMatRef.current.opacity = 0.85 - pose.macro * 0.35
    }

    setNeedlePurr(pose.macro)

    const settling =
      Math.abs(anim.current.beat - targetBeat) > 0.002 ||
      Math.abs(anim.current.orbitYaw - cinema.ritualOrbit.yaw) > 0.002 ||
      Math.abs(anim.current.orbitPitch - cinema.ritualOrbit.pitch) > 0.002 ||
      pose.macro > 0.05

    if (settling) invalidate()
  })

  return (
    <group ref={rootRef} visible={false}>
      <mesh ref={shadowMeshRef} renderOrder={5}>
        <planeGeometry args={[1, 1]} />
        <meshBasicMaterial
          ref={shadowMatRef}
          map={shadowTex}
          transparent
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>
      <group ref={penRef}>
        <group ref={pivotRef}>
          <primitive object={gltf.scene} />
        </group>
      </group>
    </group>
  )
}

function Composition({ id, onReady }: Props) {
  const model = useSculpture()
  const hdr = useLoader(HDRLoader, '/assets/3d/sumi-light.hdr')
  const portraits = useLoader(TextureLoader, photos)
  const [mountRitual, setMountRitual] = useState(false)
  const layoutRef = useRef<LayoutCache | null>(null)
  const heroAnchor = useRef<Group>(null)
  const sumiGroup = useRef<Group>(null)
  const photoGroup = useRef<Group>(null)
  const layers = useRef<(MeshBasicMaterial | null)[]>([])
  const inkMaterials = useRef<MeshStandardMaterial[]>([])
  const steelMaterials = useRef<MeshStandardMaterial[]>([])
  const shaderTimeUniforms = useRef<{ value: number }[]>([])
  const keyLight = useRef<DirectionalLight>(null)
  const rimLight = useRef<DirectionalLight>(null)
  const selected = sessions.findIndex(artist => artist.session === id)
  const prevSelected = useRef(selected)
  const prevEntranceCount = useRef(cinema.heroEntranceCount)
  const lit = useRef(false)
  const invalidate = useThree(state => state.invalidate)
  const webgl = useThree(store => store.gl)
  const scene = useThree(store => store.scene)

  const pointer = useRef({ x: 0, y: 0 })
  const target = useRef({ x: 0, y: 0, angle: selected })
  const state = useRef({
    x: 0,
    y: 0,
    angle: selected,
    whip: 0,
    entrance: 0,
    paperMix: 0,
    inkOpacity: 1,
    magnet: 0,
    posX: 0,
    posY: 0,
    scale: 1,
    rx: 0,
    ry: 0,
    rz: 0,
    initialized: false,
  })
  const shimmerUntil = useRef(0)
  const idleFrame = useRef(0)

  useLayoutEffect(() => {
    layoutRef.current = measureLayout()
    hdr.mapping = CubeUVReflectionMapping
    scene.environmentIntensity = 2.2
    for (const portrait of portraits) {
      portrait.colorSpace = SRGBColorSpace
      portrait.needsUpdate = true
    }

    const inks: MeshStandardMaterial[] = []
    const steels: MeshStandardMaterial[] = []
    const timeUniforms: { value: number }[] = []

    model.scene.traverse(node => {
      if (!(node instanceof Mesh)) return
      let isFront = false
      for (let p: Object3D | null = node; p; p = p.parent) {
        if (p.name.startsWith('Frente')) {
          isFront = true
          break
        }
      }
      node.renderOrder = isFront ? 4 : 0
      const rawMat = node.material
      if (rawMat instanceof MeshStandardMaterial) {
        const mat = rawMat.clone()
        mat.transparent = true
        mat.depthWrite = true
        mat.depthTest = true
        const uTime = { value: 0 }
        timeUniforms.push(uTime)
        const isSteel = mat.name.includes('aco') || node.name.includes('Steel')
        mat.onBeforeCompile = shader => {
          shader.uniforms.uTime = uTime
          shader.vertexShader = 'varying vec3 vSumiPos;\n' + shader.vertexShader.replace(
            '#include <begin_vertex>',
            `#include <begin_vertex>
            vSumiPos = position;`
          )
          shader.fragmentShader = 'uniform float uTime;\nvarying vec3 vSumiPos;\n' + shader.fragmentShader.replace(
            '#include <roughnessmap_fragment>',
            isSteel
              ? `#include <roughnessmap_fragment>
                float glint = 0.5 + 0.5 * sin(vSumiPos.x * 2.6 + vSumiPos.z * 2.1 - uTime * 2.4);
                roughnessFactor = clamp(roughnessFactor - glint * 0.11, 0.05, 1.0);`
              : `#include <roughnessmap_fragment>
                float ripple = sin(vSumiPos.x * 3.4 + uTime * 1.35) * cos(vSumiPos.z * 3.1 - uTime * 1.1);
                roughnessFactor = clamp(roughnessFactor + ripple * 0.045, 0.06, 0.92);`
          )
        }
        mat.customProgramCacheKey = () => (isSteel ? 'jj-sumi-steel-v2' : 'jj-sumi-ink-v2')
        node.material = mat
        if (isSteel) steels.push(mat)
        else inks.push(mat)
      }
    })

    inkMaterials.current = inks
    steelMaterials.current = steels
    shaderTimeUniforms.current = timeUniforms
    shimmerUntil.current = performance.now() + 1400
    invalidate()
  }, [hdr, portraits, model, scene, invalidate])

  useLayoutEffect(() => {
    target.current.angle = selected
    if (prevSelected.current !== selected) {
      const dir = selected > prevSelected.current ? 1 : -1
      state.current.whip = dir * 1.0
      prevSelected.current = selected
      shimmerUntil.current = performance.now() + 1500
    }
    invalidate()
  }, [selected, invalidate])

  useEffect(() => {
    const refreshLayout = () => {
      const previous = layoutRef.current
      layoutRef.current = measureLayout()
      if (previous?.vw !== layoutRef.current.vw || previous?.vh !== layoutRef.current.vh) {
        state.current.initialized = false
      }
      invalidate()
    }
    const ro = new ResizeObserver(refreshLayout)
    ro.observe(document.body)
    void document.fonts.ready.then(refreshLayout)

    const unsubCinema = cinema.subscribe(() => {
      if (cinema.heroEntranceCount !== prevEntranceCount.current) {
        prevEntranceCount.current = cinema.heroEntranceCount
        state.current.entrance = 1.0
        shimmerUntil.current = performance.now() + 1800
        invalidate()
      }
    })
    const unsubWake = cinema.onWake(() => {
      shimmerUntil.current = Math.max(shimmerUntil.current, performance.now() + 700)
      invalidate()
    })
    const onScroll = () => invalidate()
    const move = (event: PointerEvent) => {
      const m = layoutRef.current
      const w = m?.vw ?? window.innerWidth
      const h = m?.vh ?? window.innerHeight
      const nx = (2 * event.clientX) / w - 1
      const ny = 1 - (2 * event.clientY) / h
      pointer.current.x = nx
      pointer.current.y = ny
      target.current.x = nx
      target.current.y = ny
      invalidate()
    }
    const leave = () => {
      pointer.current.x = pointer.current.y = 0
      target.current.x = target.current.y = 0
      invalidate()
    }
    const lost = () => { lit.current = false; onReady(false) }
    const restored = () => { refreshLayout() }
    const canvas = webgl.domElement

    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', refreshLayout, { passive: true })
    window.addEventListener('pointermove', move, { passive: true })
    document.documentElement.addEventListener('pointerleave', leave)
    canvas.addEventListener('webglcontextlost', lost)
    canvas.addEventListener('webglcontextrestored', restored)
    return () => {
      window.clearTimeout(idleFrame.current)
      ro.disconnect()
      unsubCinema()
      unsubWake()
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', refreshLayout)
      window.removeEventListener('pointermove', move)
      document.documentElement.removeEventListener('pointerleave', leave)
      canvas.removeEventListener('webglcontextlost', lost)
      canvas.removeEventListener('webglcontextrestored', restored)
    }
  }, [webgl, onReady, invalidate])

  useFrame((clockState, delta) => {
    if (!sumiGroup.current || !photoGroup.current || !heroAnchor.current) return
    const m = layoutRef.current ?? (layoutRef.current = measureLayout())
    const dt = Math.min(delta, 0.05)
    const s = state.current
    const to = target.current

    const elapsed = clockState.clock.elapsedTime
    for (const u of shaderTimeUniforms.current) u.value = elapsed

    let moving = performance.now() < shimmerUntil.current

    for (const key of ['x', 'y', 'angle'] as const) {
      s[key] = MathUtils.damp(s[key], to[key], 6.8, dt)
      if (Math.abs(s[key] - to[key]) > 0.001) moving = true
    }
    s.whip = MathUtils.damp(s.whip, 0, 5.2, dt)
    if (Math.abs(s.whip) > 0.002) moving = true

    s.entrance = MathUtils.damp(s.entrance, 0, 3.8, dt)
    if (s.entrance > 0.002) moving = true

    const sy = window.scrollY
    const { vw, vh, heroTop, heroHeight, heroOriginX: heroX, heroOriginY: heroY, heroScale } = m
    const worldW = vw / 100
    const pHero = MathUtils.clamp((sy - heroTop) / heroHeight, 0, 1.35)

    const heroScrollLift = (heroHeight / 100) * Math.min(pHero, 1.15) * 0.86
    const photoFade = 1 - MathUtils.smoothstep(pHero, 0.24, 0.78)
    heroAnchor.current.position.set(heroX, heroY + heroScrollLift, 0)
    heroAnchor.current.scale.setScalar(heroScale)
    photoGroup.current.visible = photoFade > 0.005
    photoGroup.current.position.set(
      -s.x * 0.055 - s.whip * 0.35,
      -1.13 - s.y * 0.055 - Math.min(pHero, 1) * 0.42 - s.entrance * 0.22,
      0
    )
    for (const [index, layer] of layers.current.entries()) {
      if (layer) {
        const artistAlpha = MathUtils.smoothstep(1 - Math.abs(index - s.angle), 0, 1)
        const whipDip = 1 - Math.min(0.42, Math.abs(s.whip) * 0.45)
        layer.opacity = artistAlpha * photoFade * whipDip
      }
    }

    const bandWeight = (sec: SectionMetric | null, pad = 0.25) => {
      if (!sec) return 0
      const rTop = sec.top - sy
      const rBottom = rTop + sec.height
      const enter = MathUtils.smoothstep(vh * (1 - pad * 0.3) - rTop, 0, vh * 0.55)
      const leave = 1 - MathUtils.smoothstep(vh * 0.22 - rBottom, -vh * 0.35, vh * 0.25)
      return MathUtils.clamp(enter * leave, 0, 1)
    }

    const progIn = (sec: SectionMetric | null) => {
      if (!sec) return 0
      return MathUtils.clamp((vh * 0.5 - (sec.top - sy)) / sec.height, 0, 1)
    }

    const wManifesto = bandWeight(m.manifesto, 0.2)
    const wArtists = bandWeight(m.artists, 0.2)
    const wGallery = bandWeight(m.gallery, 0.2)
    const wProcess = m.process
      ? MathUtils.clamp(
          MathUtils.smoothstep(vh * 0.96 - (m.process.top - sy), 0, vh * 0.36) *
          (1 - MathUtils.smoothstep(vh * 0.15 - (m.process.top + m.process.height - sy), -vh * 0.2, vh * 0.25)),
          0,
          1
        )
      : 0
    const wClosing = m.closing
      ? MathUtils.smoothstep(vh * 0.92 - (m.closing.top - sy), 0, vh * 0.58)
      : 0

    const pArtists = progIn(m.artists)
    const pGallery = progIn(m.gallery)

    const diveSwell = Math.sin(MathUtils.clamp(pHero, 0, 1) * Math.PI) * 0.18
    let tx = heroX - Math.min(pHero, 1) * 0.55
    let ty = heroY - Math.min(pHero, 1) * 0.18
    let tScale = heroScale * (1 + diveSwell + Math.abs(s.whip) * 0.075 + s.entrance * 0.13)
    let trx = -s.y * 0.05 + Math.min(pHero, 1) * 0.22 + s.entrance * 0.12
    let tryYaw = s.x * 0.075 - Math.min(pHero, 1) * 0.32 + s.angle * 0.105 + s.whip * 0.95 - s.entrance * 0.52
    let trz = Math.min(pHero, 1) * 0.21 + s.x * 0.012 - s.angle * 0.06 + s.whip * 0.28 - s.entrance * 0.18
    let tOpacity = 1.0
    let tPaper = 0.0

    if (wManifesto > 0.001) {
      tx = MathUtils.lerp(tx, -worldW * 0.32, wManifesto)
      ty = MathUtils.lerp(ty, -0.35, wManifesto)
      tScale = MathUtils.lerp(tScale, heroScale * 0.84, wManifesto)
      trx = MathUtils.lerp(trx, 0.44 - s.y * 0.05, wManifesto)
      tryYaw = MathUtils.lerp(tryYaw, -1.24 + s.x * 0.08, wManifesto)
      trz = MathUtils.lerp(trz, 0.58, wManifesto)
      tOpacity = MathUtils.lerp(tOpacity, 0.42, wManifesto)
      tPaper = MathUtils.lerp(tPaper, 1.0, wManifesto)
    }

    if (wArtists > 0.001) {
      const sideX = MathUtils.lerp(worldW * 0.31, -worldW * 0.31, MathUtils.smoothstep(pArtists, 0.15, 0.85))
      tx = MathUtils.lerp(tx, sideX, wArtists)
      ty = MathUtils.lerp(ty, 0.15 - (pArtists - 0.5) * 0.6, wArtists)
      tScale = MathUtils.lerp(tScale, heroScale * 0.78, wArtists)
      trx = MathUtils.lerp(trx, 0.24 - pArtists * 0.48 - s.y * 0.05, wArtists)
      tryYaw = MathUtils.lerp(tryYaw, -2.05 - pArtists * 1.15 + s.x * 0.08, wArtists)
      trz = MathUtils.lerp(trz, 0.25 - pArtists * 0.52, wArtists)
      tOpacity = MathUtils.lerp(tOpacity, 0.5, wArtists)
      tPaper = MathUtils.lerp(tPaper, 0.0, wArtists)
    }

    if (wGallery > 0.001) {
      const edgeX = Math.cos(pGallery * Math.PI) * worldW * 0.38
      tx = MathUtils.lerp(tx, edgeX, wGallery)
      ty = MathUtils.lerp(ty, 0.0, wGallery)
      tScale = MathUtils.lerp(tScale, heroScale * 1.16, wGallery)
      trx = MathUtils.lerp(trx, -0.18 + pGallery * 0.35, wGallery)
      tryYaw = MathUtils.lerp(tryYaw, -3.4 - pGallery * 1.4, wGallery)
      trz = MathUtils.lerp(trz, -0.22 + pGallery * 0.4, wGallery)
      tOpacity = MathUtils.lerp(tOpacity, 0.2, wGallery)
      tPaper = MathUtils.lerp(tPaper, 0.0, wGallery)
    }

    if (wProcess > 0.001) {
      tx = MathUtils.lerp(tx, worldW * 0.48, wProcess)
      tScale = MathUtils.lerp(tScale, heroScale * 0.72, wProcess)
      tOpacity = MathUtils.lerp(tOpacity, 0.0, wProcess)
      tPaper = MathUtils.lerp(tPaper, 0.65, wProcess)
    }

    const magActive = cinema.closingMagnet.active ? 1 : 0
    s.magnet = MathUtils.damp(s.magnet, magActive, 6.2, dt)
    if (Math.abs(s.magnet - magActive) > 0.002) moving = true

    if (wClosing > 0.001) {
      const magX = cinema.closingMagnet.x * 0.55 * s.magnet
      const magY = cinema.closingMagnet.y * 0.45 * s.magnet
      tx = MathUtils.lerp(tx, magX, wClosing)
      ty = MathUtils.lerp(ty, 0.14 + magY, wClosing)
      tScale = MathUtils.lerp(tScale, heroScale * (0.96 - s.magnet * 0.11), wClosing)
      trx = MathUtils.lerp(trx, 0.16 - s.y * 0.08, wClosing)
      tryYaw = MathUtils.lerp(tryYaw, -4.85 + s.x * 0.14 + s.magnet * 0.42, wClosing)
      trz = MathUtils.lerp(trz, 0.14 + s.magnet * 0.26, wClosing)
      tOpacity = MathUtils.lerp(tOpacity, 0.86 + s.magnet * 0.12, wClosing)
      tPaper = MathUtils.lerp(tPaper, 0.0, wClosing)
    }

    if (!s.initialized) {
      s.posX = tx + s.x * 0.075 * heroScale
      s.posY = ty + s.y * 0.1 * heroScale
      s.scale = tScale
      s.rx = trx
      s.ry = tryYaw
      s.rz = trz
      s.inkOpacity = tOpacity
      s.paperMix = tPaper
      s.initialized = true
    } else {
      const targetPosX = tx + s.x * 0.075 * heroScale
      const targetPosY = ty + s.y * 0.1 * heroScale
      s.posX = MathUtils.damp(s.posX, targetPosX, 7.2, dt)
      s.posY = MathUtils.damp(s.posY, targetPosY, 7.2, dt)
      s.scale = MathUtils.damp(s.scale, tScale, 7.2, dt)
      s.rx = MathUtils.damp(s.rx, trx, 6.8, dt)
      s.ry = MathUtils.damp(s.ry, tryYaw, 6.8, dt)
      s.rz = MathUtils.damp(s.rz, trz, 6.8, dt)
      s.inkOpacity = MathUtils.damp(s.inkOpacity, tOpacity, 7.5, dt)
      s.paperMix = MathUtils.damp(s.paperMix, tPaper, 6.5, dt)

      if (
        Math.abs(s.posX - targetPosX) > 0.0015 ||
        Math.abs(s.posY - targetPosY) > 0.0015 ||
        Math.abs(s.scale - tScale) > 0.001 ||
        Math.abs(s.ry - tryYaw) > 0.0015 ||
        Math.abs(s.inkOpacity - tOpacity) > 0.002
      ) {
        moving = true
      }
    }

    sumiGroup.current.visible = s.inkOpacity > 0.006
    sumiGroup.current.position.set(s.posX, s.posY, 0)
    sumiGroup.current.scale.setScalar(s.scale)
    const drift = 1 - MathUtils.smoothstep(pHero, 0, 0.55)
    sumiGroup.current.rotation.set(
      s.rx,
      s.ry + drift * Math.sin(elapsed * 0.66) * 0.07,
      s.rz + drift * Math.sin(elapsed * 0.52) * 0.045,
    )

    for (const mat of inkMaterials.current) {
      mat.opacity = s.inkOpacity
      mat.roughness = MathUtils.lerp(0.15, 0.36, s.paperMix)
      mat.metalness = MathUtils.lerp(0.9, 0.42, s.paperMix)
      mat.envMapIntensity = MathUtils.lerp(2.2, 0.85, s.paperMix)
    }
    for (const mat of steelMaterials.current) {
      mat.opacity = Math.min(1, s.inkOpacity * 1.08)
      mat.envMapIntensity = MathUtils.lerp(2.3, 1.35, s.paperMix)
    }

    if (keyLight.current) {
      keyLight.current.position.x = -3 + s.angle * 2.5 + s.whip * 2.2
      keyLight.current.intensity = MathUtils.lerp(1.8, 2.35, s.paperMix)
    }
    if (rimLight.current) {
      rimLight.current.intensity = 5.5 + Math.abs(s.whip) * 3.2 + s.magnet * 4.0 + s.entrance * 3.8
    }

    if (!lit.current) {
      lit.current = true
      requestAnimationFrame(() => {
        onReady(true)
        // Carrega a máquina rotativa do Ritual em segundo plano após liberar 100% da GPU para a capa
        window.setTimeout(() => setMountRitual(true), 120)
      })
    }
    // Mantém o movimento leve em repouso só enquanto a capa está visível.
    window.clearTimeout(idleFrame.current)
    if (moving) invalidate()
    else if (drift > 0) idleFrame.current = window.setTimeout(invalidate, 1000 / 24)
  })

  return (
    <>
      <primitive attach="environment" object={hdr} />
      <directionalLight ref={keyLight} position={[-3, -4, 4]} color="#ffdfbe" intensity={1.8} />
      <directionalLight position={[2, 7, 6]} color="#fff5e8" intensity={2.1} />
      <directionalLight ref={rimLight} position={[5, 1, -3]} color="#C93B2B" intensity={5.5} />

      <group ref={sumiGroup} dispose={null}>
        <primitive object={model.scene} />
      </group>

      <group ref={heroAnchor} dispose={null}>
        <group ref={photoGroup} position={[0, -1.13, 0]}>
          {portraits.map((portrait, index) => (
            <mesh key={portrait.uuid} renderOrder={2 + index * 0.1}>
              <planeGeometry args={[9.4, 13.74]} />
              <meshBasicMaterial
                ref={el => { layers.current[index] = el }}
                map={portrait}
                toneMapped={false}
                transparent
                depthWrite={false}
              />
            </mesh>
          ))}
        </group>
      </group>

      {mountRitual && (
        <Suspense fallback={null}>
          <RitualMachine pointer={pointer} layout={layoutRef} />
        </Suspense>
      )}
    </>
  )
}

export default function SumiScene(props: Props) {
  return (
    <div className="cinema-webgl" data-ready={props.ready ?? false} aria-hidden="true">
      <Canvas
        orthographic
        camera={{ position: [0, 0, 32], zoom: 100, near: 0.1, far: 90 }}
        dpr={[1, 1.65]}
        frameloop="demand"
        gl={{ alpha: true, antialias: true, powerPreference: 'high-performance' }}
      >
        <Suspense fallback={null}>
          <Composition {...props} />
        </Suspense>
      </Canvas>
    </div>
  )
}
