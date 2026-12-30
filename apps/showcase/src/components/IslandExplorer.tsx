import { getRegion, viewBox } from '@italia-svg/maps'
import { getIsland, islandLicense, islandSource, islandSvg, type IslandMetadata } from '@italia-svg/maps/islands'
import { componentName } from '../lib/jsx'
import { MapSvgActions } from './MapSvgActions'
import { MapVariantToggle, type MapVariant } from './MapVariantToggle'
import { Svg } from './Svg'

interface Props {
  islands: readonly IslandMetadata[]
  selected: string | null
  onSelect: (slug: string) => void
  variant: MapVariant
  onVariantChange: (variant: MapVariant) => void
  onClearSearch?: () => void
  onFeedback: (message: string) => void
}

export function IslandExplorer({ islands, selected, onSelect, variant, onVariantChange, onClearSearch, onFeedback }: Props) {
  const island = selected && islands.some(({ slug }) => slug === selected) ? getIsland(selected) : undefined
  const svg = island && islandSvg(island, { variant })
  return (
    <div className="map-layout">
      <div className="map-canvas dots">
        <p className="map-label" aria-live="polite">{island?.name ?? 'Seleziona un’isola o un arcipelago'}</p>
        {svg ? <Svg svg={svg} className="map-silhouette" /> : <svg className="map" viewBox={viewBox} aria-hidden="true" />}
      </div>
      <aside className="map-side">
        {island && svg && (
          <section className="panel" aria-label="Isola selezionata">
            <h3>{island.name}</h3>
            <p className="meta">{island.kind === 'island' ? 'Isola' : 'Arcipelago'} · {getRegion(island.regionCode)?.name}</p>
            <MapVariantToggle value={variant} onChange={onVariantChange} />
            <MapSvgActions key={`${island.id}:${variant}`} label="isola" svg={svg}
              component={componentName(island.slug, 'Map')} filename={`${island.slug}${variant === 'small' ? '-small' : ''}.svg`} onFeedback={onFeedback} />
          </section>
        )}
        <div className="map-list-head">
          <h3>Isole e arcipelaghi</h3>
          <span className="meta" aria-live="polite">{islands.length} {islands.length === 1 ? 'mappa' : 'mappe'}</span>
        </div>
        {!islands.length && (
          <div className="map-list-empty">
            <p className="meta">Nessuna isola o arcipelago corrisponde ai filtri.</p>
            {onClearSearch && <button className="button" type="button" onClick={onClearSearch}>Azzera ricerca</button>}
          </div>
        )}
        <ul className="region-list" aria-label="Isole e arcipelaghi italiani">
          {islands.map(({ id, slug, name }) => (
            <li key={id}>
              <button type="button" aria-pressed={selected === slug} className={selected === slug ? 'is-selected' : undefined}
                onClick={() => onSelect(slug)}>{name}</button>
            </li>
          ))}
        </ul>
        <p className="notice">Confini: <a href={islandSource}>ISTAT Com, 1 gennaio 2026</a>, <a href={islandLicense}>CC BY 4.0</a>.</p>
      </aside>
    </div>
  )
}
