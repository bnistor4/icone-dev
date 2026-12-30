import { useState } from 'react'
import type { KeyboardEvent, SVGProps } from 'react'
import { regions, viewBox, type EnrichedRegion } from './index.js'

export interface ItalyMapProps extends Omit<SVGProps<SVGSVGElement>, 'onSelect'> {
  /** ISO code of the selected region */
  selected?: string | null
  /** When set, regions whose ISO code is not listed are dimmed */
  highlighted?: readonly string[]
  /** Per-region fill keyed by ISO code */
  fills?: Readonly<Record<string, string>>
  onSelect?: (region: EnrichedRegion) => void
  onHover?: (region: EnrichedRegion | null) => void
}

/** Shares a single tab stop across the interactive paths of an SVG map. */
export function useMapRovingFocus(ids: readonly string[], selected?: string | null) {
  const [active, setActive] = useState<string | null>(null)
  const tabStop = active && ids.includes(active) ? active : selected && ids.includes(selected) ? selected : ids[0]
  const moveFocus = (event: KeyboardEvent<SVGPathElement>) => {
    const paths = event.currentTarget.ownerSVGElement?.querySelectorAll<SVGPathElement>('path[role="button"]')
    if (!paths?.length) return
    const index = Array.from(paths).indexOf(event.currentTarget)
    let next: number
    switch (event.key) {
      case 'ArrowRight':
      case 'ArrowDown': next = (index + 1) % paths.length; break
      case 'ArrowLeft':
      case 'ArrowUp': next = (index - 1 + paths.length) % paths.length; break
      case 'Home': next = 0; break
      case 'End': next = paths.length - 1; break
      default: return
    }
    event.preventDefault()
    paths[next].focus()
  }
  return { tabStop, setActive, moveFocus }
}

const regionIds = regions.map(({ id }) => id)

export function ItalyMap({ selected, highlighted, fills, onSelect, onHover, ...props }: ItalyMapProps) {
  const { tabStop, setActive, moveFocus } = useMapRovingFocus(regionIds, selected)
  const onKeyDown = (region: EnrichedRegion) => (event: KeyboardEvent) => {
    if (event.key !== 'Enter' && event.key !== ' ') return
    event.preventDefault()
    onSelect?.(region)
  }

  return (
    <svg viewBox={viewBox} role="group" aria-label="Mappa delle regioni italiane" {...props}>
      {regions.map((region) => {
        const state = [
          'italy-region',
          selected === region.id && 'is-selected',
          highlighted && !highlighted.includes(region.id) && 'is-dimmed',
        ]
        return (
          <path
            key={region.id}
            d={region.path}
            fillRule="evenodd"
            data-region={region.id}
            className={state.filter(Boolean).join(' ')}
            style={fills?.[region.id] ? { fill: fills[region.id] } : undefined}
            role="button"
            tabIndex={tabStop === region.id ? 0 : -1}
            aria-label={region.name}
            aria-pressed={selected === region.id || Boolean(fills?.[region.id])}
            onClick={() => {
              setActive(region.id)
              onSelect?.(region)
            }}
            onKeyDown={(event) => {
              moveFocus(event)
              onKeyDown(region)(event)
            }}
            onMouseEnter={() => onHover?.(region)}
            onMouseLeave={() => onHover?.(null)}
            onFocus={() => {
              setActive(region.id)
              onHover?.(region)
            }}
            onBlur={() => onHover?.(null)}
          />
        )
      })}
    </svg>
  )
}
