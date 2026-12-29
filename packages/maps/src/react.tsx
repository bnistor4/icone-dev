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

export function ItalyMap({ selected, highlighted, fills, onSelect, onHover, ...props }: ItalyMapProps) {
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
            tabIndex={0}
            aria-label={region.name}
            aria-pressed={selected === region.id || Boolean(fills?.[region.id])}
            onClick={() => onSelect?.(region)}
            onKeyDown={onKeyDown(region)}
            onMouseEnter={() => onHover?.(region)}
            onMouseLeave={() => onHover?.(null)}
            onFocus={() => onHover?.(region)}
            onBlur={() => onHover?.(null)}
          />
        )
      })}
    </svg>
  )
}
