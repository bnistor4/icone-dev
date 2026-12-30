import { viewBox } from '@italia-svg/maps'
import { memo, useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { boundedViewport, italyBox, regionTerritories, svgTransform, territoryShape, zoomViewport, type Level, type ProvinceLayer, type RegionLayer, type Territory, type Viewport } from './territoryData'

const center = [italyBox[2] / 2, italyBox[3] / 2] as const
const labels = { regions: 'Mappa delle regioni italiane', provinces: 'Mappa delle province italiane', municipalities: 'Mappa dei comuni italiani' }
type Point = readonly [number, number]
type LayerProps = { selected?: string; tabStop?: string; dimmed: boolean }

const ProvincePaths = memo(function ProvincePaths({ layer, region, level, selected, tabStop, dimmed }: LayerProps & {
  layer: ProvinceLayer; region: string; level: Level
}) {
  const { province, municipalities, transform } = layer
  if (level === 'municipalities' && transform && municipalities.length) {
    return <g transform={svgTransform(transform)}>
      {municipalities.map(({ id, name, path }) => (
        <path key={id} d={path} className={id === selected ? 'italy-region is-selected' : 'italy-region'}
          vectorEffect="non-scaling-stroke" data-level={level} data-id={id} data-name={name}
          data-region-code={region} data-province-code={province.istatCode} role="button" aria-label={name}
          aria-pressed={id === selected} tabIndex={Number(id === tabStop) - 1} />
      ))}
    </g>
  }
  const interactive = level === 'provinces'
  return <path d={province.path} vectorEffect="non-scaling-stroke"
    className={`italy-region${dimmed ? ' is-dimmed' : ''}${selected === province.id ? ' is-selected' : ''}${interactive ? '' : ' map-context'}`}
    data-level={interactive ? level : undefined} data-id={interactive ? province.id : undefined} data-name={province.name}
    data-region-code={region} data-province-code={province.istatCode} role={interactive ? 'button' : undefined}
    aria-label={interactive ? province.name : undefined} aria-pressed={interactive ? selected === province.id : undefined}
    tabIndex={interactive ? Number(tabStop === province.id) - 1 : undefined} />
})

const RegionPaths = memo(function RegionPaths({ layer, region, level, selected, tabStop, dimmed, selectedProvince, tabProvince }: LayerProps & {
  layer?: RegionLayer; region: Territory['region']; level: Level; selectedProvince?: string; tabProvince?: string
}) {
  if (layer?.provinces.length) return (
    <g transform={svgTransform(layer.transform)}>
      {layer.provinces.map((entry) => (
        <ProvincePaths key={entry.province.id} layer={entry} region={region.istatCode} level={level}
          dimmed={level === 'provinces' && dimmed} selected={entry.province.istatCode === selectedProvince ? selected : undefined}
          tabStop={entry.province.istatCode === tabProvince ? tabStop : undefined} />
      ))}
    </g>
  )
  const interactive = level === 'regions'
  return <path d={region.path} vectorEffect="non-scaling-stroke" data-name={region.name}
    className={`italy-region${dimmed ? ' is-dimmed' : ''}${selected === region.id ? ' is-selected' : ''}${interactive ? '' : ' map-context'}`}
    data-level={interactive ? level : undefined} data-id={interactive ? region.id : undefined} data-region={region.id}
    data-region-code={region.istatCode} role={interactive ? 'button' : undefined} aria-label={interactive ? region.name : undefined}
    aria-pressed={interactive ? selected === region.id : undefined} tabIndex={interactive ? Number(tabStop === region.id) - 1 : undefined} />
})

interface Props {
  level: Level
  viewport: Viewport
  selected?: Territory
  territories: ReadonlyMap<string, Territory>
  layers: Readonly<Record<string, RegionLayer>>
  highlighted: ReadonlySet<string>
  caption: string
  loading: boolean
  canBack: boolean
  canForward: boolean
  canReset: boolean
  onBack: () => void
  onForward: () => void
  onReset: () => void
  onSelect: (territory: Territory) => void
  onViewport: (viewport: Viewport) => void
  onFocusViewport: (viewport: Viewport) => void
}

function mapPoint(svg: SVGSVGElement, x: number, y: number): Point {
  const rect = svg.getBoundingClientRect()
  const scale = Math.min(rect.width / italyBox[2], rect.height / italyBox[3])
  if (!scale) return center
  return [(x - rect.left - (rect.width - italyBox[2] * scale) / 2) / scale,
    (y - rect.top - (rect.height - italyBox[3] * scale) / 2) / scale]
}

function pointerTarget(target: EventTarget) {
  return target instanceof SVGElement ? target.closest<SVGPathElement>('path[data-id]') : null
}

function pointerMeasure(points: Iterable<Point>) {
  const [a, b] = points
  return b ? { point: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] as Point, distance: Math.hypot(a[0] - b[0], a[1] - b[1]) }
    : { point: a, distance: 0 }
}

export function ItalyMapStage({ level, viewport, selected, territories, layers, highlighted, caption, loading,
  canBack, canForward, canReset, onBack, onForward, onReset, onSelect, onViewport, onFocusViewport }: Props) {
  const svg = useRef<SVGSVGElement>(null)
  const [draft, setDraft] = useState<Viewport | null>(null)
  const [hovered, setHovered] = useState<{ name: string; level: Level } | null>(null)
  const [active, setActive] = useState('')
  const pointers = useRef(new Map<number, Point>())
  const origin = useRef<(ReturnType<typeof pointerMeasure> & { view: Viewport }) | null>(null)
  const pointerView = useRef<Viewport | null>(null)
  const dragged = useRef(false)
  const wheel = useRef<{ timer: ReturnType<typeof setTimeout>; view: Viewport } | null>(null)
  const current = draft ?? viewport
  const selectedId = selected && territoryShape(selected).id
  const firstTabStop = level === 'regions' ? regionTerritories[0].region.id
    : regionTerritories.map(({ region }) => {
      const provinces = layers[region.istatCode]?.provinces
      return level === 'provinces' ? provinces?.[0]?.province.id
        : provinces?.find((entry) => entry.transform && entry.municipalities.length)?.municipalities[0].id
    }).find(Boolean)
  const tabStop = territories.has(active) ? active : selectedId ?? firstTabStop
  const tabTerritory = tabStop ? territories.get(tabStop) : undefined

  useEffect(() => {
    const element = svg.current!
    const scroll = (event: WheelEvent) => {
      if (pointers.current.size) return
      const point = mapPoint(element, event.clientX, event.clientY)
      const multiplier = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? 300 : 1
      const previous = wheel.current?.view ?? viewport
      const next = zoomViewport(previous, Math.exp(-event.deltaY * multiplier * .002), point)
      if (next.zoom === previous.zoom) return
      event.preventDefault()
      if (wheel.current) clearTimeout(wheel.current.timer)
      setDraft(next)
      wheel.current = { view: next, timer: setTimeout(() => {
        wheel.current = null
        setDraft(null)
        onViewport(next)
      }, 160) }
    }
    element.addEventListener('wheel', scroll, { passive: false })
    return () => {
      element.removeEventListener('wheel', scroll)
      if (wheel.current) {
        clearTimeout(wheel.current.timer)
        wheel.current = null
        setDraft(null)
      }
    }
  }, [level, viewport, onViewport])

  const start = (event: PointerEvent<SVGSVGElement>) => {
    if (event.pointerType === 'mouse' && event.button !== 0 || pointers.current.size === 2) return
    if (!pointers.current.size) {
      dragged.current = false
      pointerView.current = wheel.current?.view ?? viewport
      if (wheel.current) {
        clearTimeout(wheel.current.timer)
        wheel.current = null
      }
    }
    pointers.current.set(event.pointerId, [event.clientX, event.clientY])
    origin.current = { ...pointerMeasure(pointers.current.values()), view: pointerView.current ?? viewport }
    if (pointers.current.size === 2) {
      dragged.current = true
      for (const id of pointers.current.keys()) event.currentTarget.setPointerCapture?.(id)
    }
  }

  const move = (event: PointerEvent<SVGSVGElement>) => {
    const start = origin.current
    const element = event.currentTarget
    if (!start || !pointers.current.has(event.pointerId)) return
    pointers.current.set(event.pointerId, [event.clientX, event.clientY])
    const { point, distance } = pointerMeasure(pointers.current.values())
    if (!dragged.current) {
      if (Math.hypot(point[0] - start.point[0], point[1] - start.point[1]) < 4) return
      dragged.current = true
      element.setPointerCapture?.(event.pointerId)
      setHovered(null)
    }
    const from = mapPoint(element, ...start.point)
    const to = mapPoint(element, ...point)
    const next = start.distance && distance ? zoomViewport(start.view, distance / start.distance, from, to)
      : boundedViewport(start.view.x + (from[0] - to[0]) / start.view.zoom, start.view.y + (from[1] - to[1]) / start.view.zoom, start.view.zoom)
    pointerView.current = next
    setDraft(next)
  }

  const finish = (event: PointerEvent<SVGSVGElement>) => {
    if (!pointers.current.delete(event.pointerId)) return
    const next = pointerView.current ?? viewport
    if (pointers.current.size) {
      origin.current = { ...pointerMeasure(pointers.current.values()), view: next }
      return
    }
    origin.current = null
    pointerView.current = null
    setDraft(null)
    onViewport(next)
  }

  const activate = (target: SVGPathElement) => {
    const id = target.dataset.id!
    const territory = territories.get(id)
    if (!territory) return
    setActive(id)
    onSelect(territory)
  }
  const keyDown = (event: KeyboardEvent<SVGSVGElement>) => {
    const target = pointerTarget(event.target)
    if (!target) return
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      activate(target)
      return
    }
    const offsets: Record<string, number> = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 }
    if (!(event.key in offsets) && event.key !== 'Home' && event.key !== 'End') return
    const paths = Array.from(event.currentTarget.querySelectorAll<SVGPathElement>('path[role="button"]'))
    const index = event.key === 'Home' ? 0 : event.key === 'End' ? paths.length - 1
      : (paths.indexOf(target) + offsets[event.key] + paths.length) % paths.length
    event.preventDefault()
    const next = paths[index]
    if (!next) return
    if (next === next.ownerDocument.activeElement) revealFocusedTerritory(next)
    else next.focus({ preventScroll: true })
  }
  const stopWheel = () => {
    if (wheel.current) clearTimeout(wheel.current.timer)
    wheel.current = null
    setDraft(null)
  }
  const revealFocusedTerritory = (target: EventTarget) => {
    const id = pointerTarget(target)?.dataset.id
    if (!id) return
    setActive(id)
    const territory = territories.get(id)
    if (!territory || current.zoom === 1 || pointers.current.size) return
    const [x, y, width, height] = territory.box
    const viewWidth = italyBox[2] / current.zoom
    const viewHeight = italyBox[3] / current.zoom
    const panX = x < current.x || x + width > current.x + viewWidth
    const panY = y < current.y || y + height > current.y + viewHeight
    if (!panX && !panY) return
    const revealed = boundedViewport(panX ? x + (width - viewWidth) / 2 : current.x,
      panY ? y + (height - viewHeight) / 2 : current.y, current.zoom)
    if (revealed.x === current.x && revealed.y === current.y) return
    stopWheel()
    onFocusViewport(revealed)
  }
  const zoom = (factor: number, point: readonly number[] = center) => {
    stopWheel()
    onViewport(zoomViewport(current, factor, point))
  }

  return <div className="map-canvas dots">
    <p className="map-label" aria-live="polite">{(hovered?.level === level && hovered.name) || (selected ? territoryShape(selected).name : caption)}</p>
    <div className="map-stage">
      <svg ref={svg} viewBox={viewBox} className="map" role="group" aria-label={labels[level]}
        onPointerDown={start} onPointerMove={move} onPointerUp={finish} onPointerCancel={finish} onLostPointerCapture={finish}
        onPointerOver={(event) => {
          if (event.pointerType === 'touch') return
          const name = pointerTarget(event.target)?.dataset.name
          setHovered((!pointers.current.size || !dragged.current) && name ? { level, name } : null)
        }}
        onPointerLeave={(event) => {
          setHovered(null)
          if (!dragged.current) finish(event)
        }}
        onFocus={(event) => revealFocusedTerritory(event.target)}
        onKeyDown={keyDown}
        onClick={(event) => {
          const target = pointerTarget(event.target)
          if (!dragged.current && event.detail <= 1 && target) activate(target)
        }}
        onDoubleClick={(event) => zoom(1.6, mapPoint(event.currentTarget, event.clientX, event.clientY))}>
        <g className="map-viewport" data-interacting={Boolean(draft)} fillRule="evenodd"
          transform={`translate(${-current.x * current.zoom} ${-current.y * current.zoom}) scale(${current.zoom})`}>
          {regionTerritories.map(({ region }) => (
            <RegionPaths key={region.id} region={region} level={level} layer={layers[region.istatCode]}
              dimmed={!highlighted.has(region.id)} selected={selected?.region.id === region.id ? selectedId : undefined}
              selectedProvince={selected?.region.id === region.id && selected.level !== 'regions' ? selected.province.istatCode : undefined}
              tabStop={tabTerritory?.region.id === region.id ? tabStop : undefined}
              tabProvince={tabTerritory?.region.id === region.id && tabTerritory.level !== 'regions'
                ? tabTerritory.province.istatCode : undefined} />
          ))}
        </g>
      </svg>
      {loading && <span className="map-loading map-caption" role="status">Caricamento confini…</span>}
      <div className="map-navigation" role="group" aria-label="Navigazione mappa">
        <button className="button" type="button" aria-label="Indietro" title="Indietro" disabled={!canBack} onClick={() => { stopWheel(); onBack() }}>←</button>
        <button className="button" type="button" aria-label="Avanti" title="Avanti" disabled={!canForward} onClick={() => { stopWheel(); onForward() }}>→</button>
        <span className="map-zoom-controls">
          <button className="button" type="button" aria-label="Zoom out" title="Riduci zoom" disabled={current.zoom <= 1} onClick={() => zoom(1 / 1.5)}>−</button>
          <span className="map-caption map-zoom-value" aria-label="Zoom attuale">{Math.round(current.zoom * 100)}%</span>
          <button className="button" type="button" aria-label="Zoom in" title="Aumenta zoom" disabled={current.zoom >= 24} onClick={() => zoom(1.5)}>+</button>
        </span>
        <button className="button" type="button" aria-label="Ripristina" title="Ripristina vista" disabled={!canReset && current.zoom === 1}
          onClick={() => { stopWheel(); onReset() }}>↻</button>
      </div>
    </div>
  </div>
}
