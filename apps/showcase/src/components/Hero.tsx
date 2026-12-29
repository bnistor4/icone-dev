import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { brandAssets, iconAssets, type Asset } from '../lib/assets'
import { fxSlots, variants, type Effects } from '../lib/settings'
import { Svg } from './Svg'

const picks = ['moka', 'pizza', 'colosseum', 'scooter']
export const heroAssets = picks.map((name, index) => iconAssets.find((asset) => asset.name === name) ?? iconAssets[index])
const palette = ['var(--px-blue)', 'var(--px-blue)', 'var(--px-obsidian)', 'var(--px-red)', 'var(--px-orange)', 'var(--px-orange)']
const marqueeAssets = [...heroAssets, ...iconAssets.filter((asset) => !heroAssets.includes(asset)).slice(0, 16)]
const assetCount = iconAssets.length + brandAssets(false).length

export function Hero({ effects, onOpen }: { effects: Effects; onOpen: (asset: Asset) => void }) {
  const [paused, setPaused] = useState(false)
  const bandRef = useRef<HTMLDivElement>(null)
  const heroEffect = fxSlots[4][2][variants.indexOf(effects.h)]

  useEffect(() => {
    if (paused || effects.m !== 'a' || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return
    let y = window.scrollY
    let timeout: ReturnType<typeof setTimeout>
    const changeSpeed = (rate: number) => {
      bandRef.current?.querySelector('.marquee-track')?.getAnimations?.().forEach((animation) => animation.updatePlaybackRate(rate))
    }
    const onScroll = () => {
      changeSpeed(1 + Math.min(Math.abs(window.scrollY - y) / 40, 3))
      y = window.scrollY
      clearTimeout(timeout)
      timeout = setTimeout(() => changeSpeed(1), 160)
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      window.removeEventListener('scroll', onScroll)
      clearTimeout(timeout)
      changeSpeed(1)
    }
  }, [effects.m, paused])
  return (
    <>
      <section className="hero crosshair-box" aria-labelledby="hero-title">
        <div className="hero-copy">
          <div className="eyebrow">
            <span className="eyebrow-swatches" aria-hidden="true">
              {palette.map((color) => <i key={color} style={{ background: color }} />)}
            </span>
            Pixel Blueprint Studio
          </div>
          <h1 id="hero-title">Italia <em>SVG</em>,<br /> su griglia di precisione.</h1>
          <p>Icone, brand e mappe italiane. Personalizza colore e spessore in tempo reale, poi copia in SVG, React JSX, Vue o CSS.</p>
          <div className="actions">
            <a href="#catalog" className="button primary" onClick={(event) => {
              event.preventDefault()
              document.querySelector<HTMLElement>('#catalog')?.focus({ preventScroll: true })
              document.getElementById('catalog')?.scrollIntoView()
            }}>Esplora catalogo ↓</a>
            <button type="button" className="button" onClick={() => onOpen(heroAssets[0])}>Apri Inspector</button>
          </div>
          <div className="hero-metrics">
            <div><strong>{assetCount} asset</strong><span>Icone e brand</span></div>
            <div><strong>24×24</strong><span>Griglia pixel-fit</span></div>
            <div><strong>4 formati</strong><span>SVG · JSX · Vue · CSS</span></div>
          </div>
        </div>
        <div className="hero-stage dots" data-paused={paused}
          onPointerMove={(event) => {
            if (paused || effects.h !== 'c' || event.pointerType !== 'mouse') return
            const stage = event.currentTarget
            const { left, top, width, height } = stage.getBoundingClientRect()
            stage.style.setProperty('--tilt-x', `${4 - 8 * (event.clientY - top) / height}deg`)
            stage.style.setProperty('--tilt-y', `${8 * (event.clientX - left) / width - 4}deg`)
          }}
          onPointerLeave={({ currentTarget }) => {
            currentTarget.style.removeProperty('--tilt-x')
            currentTarget.style.removeProperty('--tilt-y')
          }}>
          <div className="hero-stage-toolbar">
            <span className="chip">Hero: {heroEffect}</span>
            <button className="chip" type="button" aria-pressed={paused} onClick={() => setPaused(!paused)}>❚❚ Pausa</button>
          </div>
          <div className="pixel-matrix" aria-hidden="true">
            {Array.from({ length: 160 }, (_, index) => {
              const band = Math.floor(index / 16) + Math.floor((index % 16) * 0.68) - 6
              return <i key={index} style={{
                background: palette[band],
                '--cell-opacity': [.22, .58, .78, .55, .42, .18][band],
                '--cell-phase': `${(index % 16) * -88}ms`,
              } as CSSProperties} />
            })}
          </div>
          <div className="hero-tiles">
            {heroAssets.map((asset, index) => (
              <button key={asset.name} type="button" aria-label={`Apri Inspector: ${asset.title}`}
                onClick={() => onOpen(asset)} style={{ '--tile-phase': `${index * 230}ms` } as CSSProperties}>
                <Svg svg={asset.svg} className="glyph" />
                {index < 2 && <small>{asset.name}</small>}
              </button>
            ))}
          </div>
        </div>
      </section>
      <svg className="pixel-step-divider" viewBox="0 0 1440 28" preserveAspectRatio="none" aria-hidden="true">
        <rect width="1440" height="28" fill="#07080F" />
        <path fill="#1F4BFF" d="M0 0h1440v18h-48v-6h-32v6h-64v-6h-48v6h-96v-6h-32v6h-112v-6h-64v6h-80v-6h-48v6h-128v-6h-32v6h-144v-6h-48v6h-112v-6h-64v6h-96v-6h-48v6h-96v-6H48v6H0z" />
        <path fill="#E8382C" d="M0 0h1440v12h-80v-4h-48v4h-112v-4h-64v4h-128v-4h-48v4h-144v-4h-80v4h-112v-4h-48v4h-144v-4h-64v4h-128v-4H128v4H0z" />
        <path fill="#FF8F2B" d="M0 0h1440v6h-112v-3h-64v3h-160v-3h-96v3h-192v-3h-80v3h-176v-3h-96v3h-160v-3h-80v3H0z" />
      </svg>
      <div className="marquee" ref={bandRef} aria-hidden="true" data-paused={paused}>
        {(effects.m === 'b' ? [false, true] : [false]).map((reverse) => (
          <div className={`marquee-track${reverse ? ' reverse' : ''}`} key={String(reverse)}>
            {[...marqueeAssets, ...marqueeAssets].map((asset, index) => (
              <span className="marquee-item" key={index}><Svg svg={asset.svg} className="glyph" />{asset.name}</span>
            ))}
          </div>
        ))}
      </div>
    </>
  )
}
