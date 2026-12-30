import { memo, useLayoutEffect, useMemo, useRef, type CSSProperties } from 'react'
import { assetSvg, defaultAppearance, drawableSvg, type Appearance } from '../lib/appearance'
import { assetKey, collidingTitles, type Asset } from '../lib/assets'
import { svgToJsx } from '../lib/jsx'
import { normalize } from '../lib/search'
import type { Effects } from '../lib/settings'
import { CopyButton } from './CopyButton'
import { RasterLogo } from './RasterLogo'
import { Svg } from './Svg'

interface Props {
  assets: Asset[]
  getAppearance: () => Appearance
  effects: Effects
  featured?: readonly Asset[]
  selected?: string
  selection: ReadonlySet<string>
  onToggleSelection: (key: string) => void
  onOpen: (asset: Asset) => void
  onFeedback: (message: string) => void
}

interface CardProps extends Pick<Props, 'getAppearance' | 'onToggleSelection' | 'onOpen' | 'onFeedback'> {
  asset: Asset
  index: number
  featured: boolean
  selected: boolean
  inZip: boolean
}

const AssetCard = memo(function AssetCard({ asset, index, featured, selected, inZip, getAppearance, onToggleSelection, onOpen, onFeedback }: CardProps) {
  const preview = useMemo(() => asset.format === 'png' ? undefined : drawableSvg(asset, defaultAppearance), [asset])
  const copySvg = () => asset.format === 'png' ? '' : assetSvg(asset, getAppearance())
  const kind = collidingTitles.has(normalize(asset.title)) ? (asset.kind === 'icon' ? 'Icona' : 'Brand') : ''
  const label = kind ? `${asset.title} (${kind})` : asset.title
  return (
    <li className={`card ${asset.kind}${featured ? ' featured' : ''}`}
      data-asset={asset.name} data-format={asset.format} data-selected={selected} data-in-zip={inZip}
      style={{ '--tile-index': index } as CSSProperties}>
      <button type="button" className="preview" onClick={() => onOpen(asset)} aria-label={`Anteprima ${label}`}>
        {asset.format === 'png'
          ? <RasterLogo asset={asset} />
          : <Svg svg={preview!} className="glyph" crop={asset.kind === 'brand'} />}
        <span className="title">{asset.title}</span>
        {asset.format === 'png' ? <span className="card-kind">PNG ufficiale</span> : kind && <span className="card-kind">{kind}</span>}
        <span className="chip-name" aria-hidden="true">{label}</span>
      </button>
      <button className="button zip-toggle" type="button" aria-label={`Seleziona ${label} per ZIP`}
        aria-pressed={inZip} onClick={() => onToggleSelection(assetKey(asset))}>{inZip ? '✓' : '+'}</button>
      {asset.format !== 'png' && <div className="quick-copy">
        <CopyButton label="SVG" text={copySvg} describe={`Copia SVG ${label}`} onFeedback={onFeedback} />
        <CopyButton label="JSX" text={() => svgToJsx(copySvg(), asset.component)} describe={`Copia JSX ${label}`} onFeedback={onFeedback} />
      </div>}
    </li>
  )
})

export const AssetGrid = memo(function AssetGrid({ assets, getAppearance, effects, featured, selected, selection, onToggleSelection, onOpen, onFeedback }: Props) {
  const ref = useRef<HTMLUListElement>(null)
  const positions = useRef(new Map<string, { x: number; y: number }>())

  useLayoutEffect(() => {
    const grid = ref.current
    if (!grid || effects.r !== 'a' || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      positions.current.clear()
      return
    }
    const origin = grid.getBoundingClientRect()
    const next = new Map<string, { x: number; y: number }>()
    const moves: { tile: HTMLElement; x: number; y: number }[] = []
    for (const tile of grid.querySelectorAll<HTMLElement>('[data-asset]')) {
      const name = tile.dataset.asset!
      const rect = tile.getBoundingClientRect()
      const position = { x: rect.left - origin.left, y: rect.top - origin.top }
      next.set(name, position)
      const previous = positions.current.get(name)
      if (!previous || rect.bottom < 0 || rect.top > window.innerHeight) continue
      const x = previous.x - position.x
      const y = previous.y - position.y
      if (x || y) moves.push({ tile, x, y })
    }
    positions.current = next
    const animations = moves.map(({ tile, x, y }) =>
      tile.animate?.([{ transform: `translate(${x}px, ${y}px)` }, { transform: 'none' }], {
        duration: 260,
        easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
      }))
    return () => animations.forEach((animation) => animation?.cancel())
  }, [assets, effects.r])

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
      {assets.map((asset, index) => (
        <AssetCard key={assetKey(asset)} asset={asset} index={Math.min(index, 20)} featured={featured?.includes(asset) ?? false}
          selected={selected === asset.name} inZip={selection.has(assetKey(asset))} getAppearance={getAppearance}
          onToggleSelection={onToggleSelection} onOpen={onOpen} onFeedback={onFeedback} />
      ))}
    </ul>
  )
})
