import { useState } from 'react'
import { brandSummaries, iconAssets, type Asset } from '../lib/assets'
import { Svg } from './Svg'

const picks = ['moka', 'pizza', 'colosseum', 'scooter']
export const heroAssets = picks.map((name, index) => iconAssets.find((asset) => asset.name === name) ?? iconAssets[index])
const marqueeAssets = [...heroAssets, ...iconAssets.filter((asset) => !heroAssets.includes(asset)).slice(0, 16)]
const assetCount = iconAssets.length + brandSummaries.length

export function Hero({ onOpen }: { onOpen: (asset: Asset) => void }) {
  const [paused, setPaused] = useState(false)
  return (
    <section className="hero" aria-labelledby="hero-title">
      <div>
        <h1 id="hero-title">Italia SVG</h1>
        <p>Personalizza e copia i tuoi asset in SVG, React JSX, Vue o CSS.</p>
        <div className="actions">
          <a href="#catalog" className="button primary" onClick={(event) => {
            event.preventDefault()
            document.querySelector<HTMLElement>('#catalog')?.focus({ preventScroll: true })
            document.getElementById('catalog')?.scrollIntoView()
          }}>Esplora catalogo ↓</a>
          <button type="button" className="button" onClick={() => onOpen(heroAssets[0])}>Apri Inspector</button>
          <span className="meta">{assetCount} asset</span>
        </div>
      </div>
      <div className="hero-marquee" data-paused={paused}>
        <div className="marquee-window">
          <div className="marquee-track" onFocus={(event) => {
            if (event.target.matches(':focus-visible')) event.target.scrollIntoView?.({ block: 'nearest', inline: 'nearest' })
          }}>
            {[false, true].flatMap((duplicate) => marqueeAssets.map((asset) => (
              <button key={`${asset.name}-${duplicate}`} className="button marquee-item" type="button"
                aria-label={duplicate ? undefined : `Apri Inspector: ${asset.title}`}
                aria-hidden={duplicate || undefined} tabIndex={duplicate ? -1 : undefined}
                onMouseDown={duplicate ? (event) => event.preventDefault() : undefined} onClick={() => onOpen(asset)}>
                <Svg svg={asset.svg} className="glyph" />
              </button>
            )))}
          </div>
        </div>
        <button className="button" type="button" aria-pressed={paused} onClick={() => setPaused((value) => !value)}>❚❚ Pausa</button>
      </div>
    </section>
  )
}
