import { useLayoutEffect, useRef, type CSSProperties } from 'react'
import { assetSvg, drawableSvg, type Appearance } from '../lib/appearance'
import { assetKey, type Asset } from '../lib/assets'
import { svgToJsx } from '../lib/jsx'
import type { Effects } from '../lib/settings'
import { CopyButton } from './CopyButton'
import { Svg } from './Svg'

interface Props {
  assets: Asset[]
  appearance: Appearance
  effects: Effects
  featured?: readonly Asset[]
  selected?: string
  selection: ReadonlySet<string>
  onToggleSelection: (key: string) => void
  onOpen: (asset: Asset) => void
  onFeedback: (message: string) => void
}

export function AssetGrid({ assets, appearance, effects, featured, selected, selection, onToggleSelection, onOpen, onFeedback }: Props) {
  const ref = useRef<HTMLUListElement>(null)
  const positions = useRef(new Map<string, DOMRect>())
  const signature = assets.map((asset) => asset.name).join(' ')

  useLayoutEffect(() => {
    if (effects.r !== 'a' || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return
    const next = new Map<string, DOMRect>()
    const tiles = ref.current?.querySelectorAll<HTMLElement>('[data-asset]')
    for (const tile of tiles ?? []) {
      const name = tile.dataset.asset!
      tile.getAnimations?.().forEach((animation) => animation.cancel())
      const rect = tile.getBoundingClientRect()
      next.set(name, rect)
      const previous = positions.current.get(name)
      if (!previous) continue
      const x = previous.left - rect.left
      const y = previous.top - rect.top
      if (x || y) tile.animate?.([{ transform: `translate(${x}px, ${y}px)` }, { transform: 'none' }], {
        duration: 260,
        easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
      })
    }
    positions.current = next
  }, [effects.r, signature])

  return (
    <ul className="grid" ref={ref} onPointerLeave={({ currentTarget }) => {
      currentTarget.style.removeProperty('--field-on')
    }} onPointerMove={(event) => {
      if (event.pointerType !== 'mouse' || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return
      if (effects.g === 'd') {
        const grid = event.currentTarget
        const { left, top } = grid.getBoundingClientRect()
        grid.style.setProperty('--field-x', `${event.clientX - left}px`)
        grid.style.setProperty('--field-y', `${event.clientY - top}px`)
        grid.style.setProperty('--field-on', '1')
        return
      }
      if ((effects.g !== 'b' && effects.g !== 'c') || !(event.target instanceof Element)) return
      const tile = event.target.closest<HTMLElement>('.card')
      if (!tile) return
      const { left, top, width, height } = tile.getBoundingClientRect()
      const x = event.clientX - left
      const y = event.clientY - top
      if (effects.g === 'b') {
        tile.style.setProperty('--tile-x', `${x}px`)
        tile.style.setProperty('--tile-y', `${y}px`)
      } else {
        tile.style.setProperty('--magnet-x', `${10 * x / width - 5}px`)
        tile.style.setProperty('--magnet-y', `${10 * y / height - 5}px`)
      }
    }}>
      {assets.map((asset, index) => {
        const svg = assetSvg(asset, appearance)
        const key = assetKey(asset)
        const inZip = selection.has(key)
        return (
          <li key={key}
            className={`card ${asset.kind}${featured?.includes(asset) ? ' featured' : ''}`}
            data-asset={asset.name}
            data-selected={selected === asset.name}
            data-in-zip={inZip}
            style={{ '--tile-index': Math.min(index, 20) } as CSSProperties}>
            <button type="button" className="preview" onClick={() => onOpen(asset)} aria-label={`Anteprima ${asset.title}`}>
              <Svg svg={drawableSvg(asset, appearance)} className="glyph" />
              <span className="title">{asset.title}</span>
              <span className="chip-name" aria-hidden="true">{asset.title}</span>
            </button>
            <button className="button zip-toggle" type="button" aria-label={`Seleziona ${asset.title} per ZIP`}
              aria-pressed={inZip} onClick={() => onToggleSelection(key)}>{inZip ? '✓' : '+'}</button>
            <div className="quick-copy">
              <CopyButton label="SVG" text={svg} describe={`Copia SVG ${asset.title}`} onFeedback={onFeedback} />
              <CopyButton label="JSX" text={svgToJsx(svg, asset.component)} describe={`Copia JSX ${asset.title}`} onFeedback={onFeedback} />
            </div>
          </li>
        )
      })}
    </ul>
  )
}
