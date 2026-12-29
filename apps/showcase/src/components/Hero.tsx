import { useState } from 'react'
import { brandAssets, iconAssets, type Asset } from '../lib/assets'
import { Svg } from './Svg'

const picks = ['moka', 'pizza', 'colosseum', 'scooter']
export const heroAssets = picks.map((name, index) => iconAssets.find((asset) => asset.name === name) ?? iconAssets[index])
const marqueeAssets = [...heroAssets, ...iconAssets.filter((asset) => !heroAssets.includes(asset)).slice(0, 16)]
const assetCount = iconAssets.length + brandAssets(false).length

export function Hero({ onOpen }: { onOpen: (asset: Asset) => void }) {
  const [paused, setPaused] = useState(false)
  const [promo, setPromo] = useState(true)
  return (
    <>
      {promo && <div className="promo">
        <span>Open source · Icone, brand e mappe italiane</span>
        <button className="button" type="button" aria-label="Chiudi annuncio" onClick={() => setPromo(false)}>×</button>
      </div>}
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
        <div className="hero-tiles">
          {heroAssets.map((asset) => (
            <button key={asset.name} className="button" type="button" aria-label={`Apri Inspector: ${asset.title}`}
              onClick={() => onOpen(asset)}>
              <Svg svg={asset.svg} className="glyph" />
            </button>
          ))}
        </div>
      </section>
      <div className="marquee" data-paused={paused}>
        <div className="marquee-window" aria-hidden="true">
          <div className="marquee-track">
            {[...marqueeAssets, ...marqueeAssets].map((asset, index) => (
              <span className="marquee-item" key={index}><Svg svg={asset.svg} className="glyph" />{asset.name}</span>
            ))}
          </div>
        </div>
        <button className="button" type="button" aria-pressed={paused} onClick={() => setPaused(!paused)}>❚❚ Pausa</button>
      </div>
    </>
  )
}
