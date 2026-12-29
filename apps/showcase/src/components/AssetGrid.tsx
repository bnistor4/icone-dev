import { useLayoutEffect, useRef, type CSSProperties } from 'react'
import { assetSvg, drawableSvg, type Appearance } from '../lib/appearance'
import type { Asset } from '../lib/assets'
import type { Effects } from '../lib/settings'
import { CopyButton } from './CopyButton'
import { Svg } from './Svg'

interface Props {
  assets: Asset[]
  appearance: Appearance
  effects: Effects
  featured?: readonly Asset[]
  selected?: string
  onOpen: (asset: Asset) => void
  onFeedback: (message: string) => void
}

export function AssetGrid({ assets, appearance, effects, featured, selected, onOpen, onFeedback }: Props) {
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
        duration: 300,
        easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
      })
    }
    positions.current = next
  }, [effects.r, signature])

  return (
    <ul className="grid" ref={ref} onPointerMove={(event) => {
      if ((effects.g !== 'a' && effects.g !== 'b') || event.pointerType !== 'mouse' || !(event.target instanceof Element)) return
      const tile = event.target.closest<HTMLElement>('.card')
      if (!tile) return
      const { left, top, width, height } = tile.getBoundingClientRect()
      const x = event.clientX - left
      const y = event.clientY - top
      tile.style.setProperty('--px-x', `${x}px`)
      tile.style.setProperty('--px-y', `${y}px`)
      tile.style.setProperty('--magnet-x', `${12 * x / width - 6}px`)
      tile.style.setProperty('--magnet-y', `${12 * y / height - 6}px`)
    }}>
      {assets.map((asset, index) => (
        <li key={`${asset.kind}-${asset.name}`}
          className={`card ${asset.kind}${featured?.includes(asset) ? ' featured dots' : ''}`}
          data-asset={asset.name}
          data-selected={selected === asset.name}
          style={{ '--tile-index': Math.min(index, 20) } as CSSProperties}>
          <button type="button" className="preview" onClick={() => onOpen(asset)} aria-label={`Anteprima ${asset.title}`}>
            <Svg svg={drawableSvg(asset, appearance)} className="glyph" />
            <span className="title">{asset.title}</span>
          </button>
          <CopyButton label="Copia" text={assetSvg(asset, appearance)} describe={`Copia SVG ${asset.title}`} onFeedback={onFeedback} />
        </li>
      ))}
    </ul>
  )
}
