import { useEffect } from 'react'
import Lenis from 'lenis'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { cinema } from '../lib/cinema'
import { modulateRoomByVelocity } from '../lib/sound'

gsap.registerPlugin(ScrollTrigger)

export function useMotion(enabled: boolean) {
  useEffect(() => {
    if (!enabled) return
    const media = gsap.matchMedia()
    media.add('(min-width: 900px) and (pointer: fine) and (prefers-reduced-motion: no-preference)', () => {
      let resetTimer = 0
      const lenis = new Lenis({
        lerp: 0.115, autoToggle: true,
        smoothWheel: true, syncTouch: false,
      })
      lenis.on('scroll', (instance: Lenis) => {
        ScrollTrigger.update()
        const norm = Math.max(-1, Math.min(1, instance.velocity / 32))
        cinema.setScrollVelocity(norm)
        modulateRoomByVelocity(norm)
        const col = document.querySelector<HTMLElement>('.collection')
        col?.style.setProperty('--scroll-v', norm.toFixed(3))
        window.clearTimeout(resetTimer)
        resetTimer = window.setTimeout(() => {
          cinema.setScrollVelocity(0)
          modulateRoomByVelocity(0)
          document.querySelector<HTMLElement>('.collection')?.style.setProperty('--scroll-v', '0')
        }, 120)
      })
      const navigate = (event: MouseEvent) => {
        if (event.defaultPrevented || event.button || event.ctrlKey || event.shiftKey || event.metaKey || event.altKey) return
        const link = event.target instanceof Element ? event.target.closest<HTMLAnchorElement>('a[href^="#"]') : null
        if (!link?.hash) return
        const target = document.getElementById(link.hash.slice(1))
        if (!target) return
        event.preventDefault()
        // Cancel any earlier momentum and sync with native scroll/focus changes.
        lenis.reset()
        if (location.hash !== link.hash) history.pushState(null, '', link.hash)
        lenis.scrollTo(target, {
          duration: 1.05,
          onComplete: () => {
            target.tabIndex = -1
            target.focus({preventScroll:true})
          },
        })
      }
      document.addEventListener('click', navigate)
      const update = (value: number) => lenis.raf(value*1000)
      gsap.ticker.add(update)
      return () => {
        window.clearTimeout(resetTimer)
        document.querySelector<HTMLElement>('.collection')?.style.setProperty('--scroll-v', '0')
        document.removeEventListener('click', navigate)
        gsap.ticker.remove(update)
        lenis.destroy()
      }
    })
    media.add('(prefers-reduced-motion: no-preference)', () => {
      gsap.fromTo('.manifesto', { '--shade': 1 }, {
        '--shade': 0, ease: 'none',
        scrollTrigger: { trigger: '.manifesto', start: 'top bottom', end: 'top 88%', scrub: true },
      })
      gsap.to('.visual', {
        yPercent: 12, ease: 'none',
        scrollTrigger: { trigger: '.hero', start: 'top top', end: 'bottom top', scrub: true },
      })
      gsap.fromTo('.pen', {rotate: -4}, {rotate: 4, ease: 'none',
        scrollTrigger: { trigger: '.process-grid', start: 'top bottom', end: 'bottom top', scrub: true },
      })
      gsap.utils.toArray<HTMLElement>('[data-reveal]').forEach(el => {
        gsap.from(el, {
          y: 26, opacity: 0, duration: 0.85, ease: 'power2.out',
          scrollTrigger: { trigger: el, start: 'top 96%', once: true },
        })
      })
      // Revelação fotográfica estilo câmara escura + paralaxe interna nos retratos dos artistas
      gsap.utils.toArray<HTMLElement>('[data-artist-reveal]').forEach(el => {
        gsap.fromTo(el,
          { clipPath: 'inset(9% 0% 9% 0%)', opacity: 0.25 },
          {
            clipPath: 'inset(0% 0% 0% 0%)', opacity: 1, duration: 1.05, ease: 'power3.out',
            clearProps: 'clipPath,opacity',
            scrollTrigger: { trigger: el, start: 'top 94%', once: true },
          }
        )
        gsap.fromTo(el,
          { '--scroll-shift': '-16px' },
          {
            '--scroll-shift': '16px', ease: 'none',
            scrollTrigger: { trigger: el, start: 'top bottom', end: 'bottom top', scrub: true },
          }
        )
      })
      // Contraponto vertical suave da coluna central da galeria
      gsap.fromTo('.gallery',
        { '--lane-drift': '18px' },
        {
          '--lane-drift': '-22px', ease: 'none',
          scrollTrigger: { trigger: '.gallery', start: 'top bottom', end: 'bottom top', scrub: true },
        }
      )
      // Traçado arquitetônico ao vivo na gravura do Portal
      gsap.fromTo('.portal-ray',
        { strokeDasharray: 460, strokeDashoffset: 320 },
        {
          strokeDashoffset: 0, ease: 'none',
          scrollTrigger: { trigger: '.future', start: 'top 95%', end: 'center 58%', scrub: true },
        }
      )
      gsap.fromTo('.portal-arch',
        { y: 12, opacity: 0.55 },
        {
          y: 0, opacity: 1, ease: 'power2.out',
          scrollTrigger: { trigger: '.future', start: 'top 88%', end: 'center 55%', scrub: true },
        }
      )
      gsap.utils.toArray<HTMLElement>('.seal-type').forEach(el => {
        gsap.fromTo(el, { rotate: -20 }, { rotate: 38, ease: 'none',
          scrollTrigger: { trigger: el, start:'top bottom', end:'bottom top', scrub: true },
        })
      })
    })
    void document.fonts.ready.then(() => ScrollTrigger.refresh())
    return () => media.revert()
  }, [enabled])
}
