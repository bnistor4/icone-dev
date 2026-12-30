import { italySvg, macroAreaSvg, regionSvg, type MacroArea, type Region } from '@italia-svg/maps'
import { municipalityAttribution, municipalitySvg } from '@italia-svg/maps/municipalities'
import { provinceSvg } from '@italia-svg/maps/provinces'
import { useCallback, useMemo, useState } from 'react'
import { regionKey } from '../lib/bulkExport'
import { downloadBlob, svgBlob } from '../lib/download'
import { componentName, svgToJsx } from '../lib/jsx'
import { matches, normalize } from '../lib/search'
import { CopyButton } from './CopyButton'
import { ItalyMapStage } from './ItalyMapStage'
import { MapVariantToggle, type MapVariant } from './MapVariantToggle'
import { Svg } from './Svg'
import { frameTerritory, fullItaly, initialView, layerTerritories, regionTerritories, territoryShape, useTerritoryLayers, type MapView, type Territory, type Viewport } from './territoryData'

const attribution = 'Confini © ISTAT via openpolis/geojson-italy, CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/). Geometria modificata.'
const attributedSvg = (svg: string) => svg.replace('>', `><!-- ${attribution} -->`)
const nationalSvgs = { detailed: italySvg(), small: italySvg({ variant: 'small' }) }
const layerTitles = { regions: 'Regioni', provinces: 'Province', municipalities: 'Comuni' }
const territoryLabels = { regions: 'regione', provinces: 'provincia', municipalities: 'comune' }
const allRegionIds = new Set(regionTerritories.map(({ region }) => region.id))
const municipalityLimit = 120

export function useMapHistory() {
  const [history, setHistory] = useState({ entries: [initialView], index: 0 })
  const view = history.entries[history.index]
  const visit = useCallback((update: MapView | ((previous: MapView) => MapView)) => setHistory((current) => {
    const { entries, index } = current
    const previous = entries[index]
    const next = typeof update === 'function' ? update(previous) : update
    if (next.level === previous.level && next.selected === previous.selected &&
      next.viewport.x === previous.viewport.x && next.viewport.y === previous.viewport.y && next.viewport.zoom === previous.viewport.zoom) {
      return current
    }
    return { entries: [...entries.slice(0, index + 1), next], index: index + 1 }
  }), [])
  const replaceViewport = useCallback((viewport: Viewport) => setHistory(({ entries, index }) => ({
    entries: entries.map((entry, i) => i === index ? { ...entry, viewport } : entry), index,
  })), [])
  const travel = (step: number) => setHistory(({ entries, index }) => ({
    entries, index: Math.max(0, Math.min(index + step, entries.length - 1)),
  }))
  return { view, visit, replaceViewport, canBack: history.index > 0, canForward: history.index < history.entries.length - 1, travel }
}

interface Props {
  history: ReturnType<typeof useMapHistory>
  visibleRegions: readonly Region[]
  variant: MapVariant
  onVariantChange: (variant: MapVariant) => void
  area: MacroArea | null
  query: string
  onClearArea: () => void
  onClearSearch: () => void
  onClearCollection?: () => void
  selection: ReadonlySet<string>
  onToggleSelection: (key: string) => void
  onFeedback: (message: string) => void
}

function detailFor(selected: Territory | undefined, area: MacroArea | null, variant: MapVariant) {
  const options = { variant }
  if (!selected) return area ? {
    name: area.name, svg: macroAreaSvg(area.id, options), label: 'macro-area',
    metadata: `ISTAT ${area.istatCode}`, component: componentName(area.id, 'Map'), file: area.id, credit: attribution,
  } : null
  const label = territoryLabels[selected.level]
  switch (selected.level) {
    case 'regions': return {
      name: selected.region.name, svg: regionSvg(selected.region, options), label,
      metadata: `ISO ${selected.region.id} · ISTAT ${selected.region.istatCode}`,
      component: componentName(selected.region.slug, 'Map'), file: selected.region.slug, credit: attribution,
    }
    case 'provinces': return {
      name: selected.province.name, svg: provinceSvg(selected.province, options), label,
      metadata: `${selected.province.type} · ${selected.province.abbreviation} · ISTAT ${selected.province.istatCode} · ${selected.region.name}`,
      component: componentName(selected.province.id, 'Map'), file: `${selected.province.id}${variant === 'small' ? '-small' : ''}`,
    }
    case 'municipalities': return {
      name: selected.municipality.name, svg: municipalitySvg(selected.municipality), label,
      metadata: `${selected.province.name} (${selected.province.abbreviation}) · ISTAT ${selected.municipality.istatCode} · ${selected.region.name}`,
      component: componentName(selected.municipality.id, 'Map'), file: selected.municipality.id,
    }
  }
}

export function NationalMapExplorer({ history, visibleRegions, variant, onVariantChange, area, query,
  onClearArea, onClearSearch, onClearCollection, selection, onToggleSelection, onFeedback }: Props) {
  const { view, visit, replaceViewport, canBack, canForward, travel } = history
  const { level } = view
  const [filters, setFilters] = useState({ provinces: '', municipalities: '' })
  const { layers, failed, loading, retry } = useTerritoryLayers(level)
  const entries = useMemo(() => level === 'regions' ? regionTerritories
    : Object.values(layers).flatMap((layer) => layerTerritories(layer, level)).sort((a, b) => {
      const first = territoryShape(a)
      const second = territoryShape(b)
      return first.name.localeCompare(second.name, 'it') || first.id.localeCompare(second.id)
    }), [level, layers])
  const territories = useMemo(() => new Map(entries.map((entry) => [territoryShape(entry).id, entry])), [entries])
  const highlighted = useMemo(() => level === 'regions' ? new Set(visibleRegions.map(({ id }) => id)) : allRegionIds, [visibleRegions, level])
  const filter = level === 'regions' ? '' : filters[level]
  const results = useMemo(() => {
    if (level === 'regions') return entries.filter(({ region }) => highlighted.has(region.id))
    const needle = normalize(filter)
    if (!needle) return entries
    const rank = ({ name }: ReturnType<typeof territoryShape>) => {
      const title = normalize(name)
      return title === needle ? 0 : title.startsWith(needle) ? 1 : 2
    }
    return entries.filter((entry) => entry.level !== 'regions' &&
      matches(needle, [territoryShape(entry).name, territoryShape(entry).istatCode, entry.province.abbreviation, entry.region.name]))
      .sort((a, b) => rank(territoryShape(a)) - rank(territoryShape(b)))
  }, [entries, highlighted, filter, level])
  const selected = view.selected ? territories.get(view.selected) : undefined
  const detail = useMemo(() => detailFor(selected, level === 'regions' ? area : null, variant), [selected, area, level, variant])
  const select = (entry: Territory, frame: boolean) => {
    const id = territoryShape(entry).id
    visit({
      ...view, selected: view.selected === id ? null : id,
      viewport: frame && view.selected !== id ? frameTerritory(entry.box) : view.viewport,
    })
  }
  const setViewport = useCallback((viewport: Viewport) => visit((previous) => ({ ...previous, viewport })), [visit])
  const clear = () => visit({ ...view, selected: null })
  const nationalSvg = nationalSvgs[variant]
  const itemLabel = territoryLabels[level]
  const detailSvg = detail && (detail.credit ? attributedSvg(detail.svg) : detail.svg)

  return <div className="map-layout national-map">
    <ItalyMapStage level={level} viewport={view.viewport} selected={selected} territories={territories}
      highlighted={highlighted} layers={layers} loading={loading}
      caption={level === 'regions' && area ? area.name : `Italia · ${layerTitles[level]}`}
      canBack={canBack} canForward={canForward} canReset={view.viewport.zoom !== 1 || view.selected !== null}
      onBack={() => travel(-1)} onForward={() => travel(1)} onReset={() => visit({ ...view, viewport: fullItaly, selected: null })}
      onSelect={(entry) => select(entry, false)} onViewport={setViewport} onFocusViewport={replaceViewport} />
    <aside className="map-side">
      <section className="panel map-details" aria-label={level === 'municipalities' ? 'Comune selezionato' : `${itemLabel[0].toUpperCase()}${itemLabel.slice(1)} selezionata`}>
        {detail && detailSvg ? <div className="map-detail-card">
          <div className="map-detail-head">
            <Svg svg={detail.svg} className="region-shape" />
            <div>
              <div className="map-caption">{detail.label}</div>
              <h3>{detail.name}</h3>
              <p className="meta">{detail.metadata}</p>
              {selected && <button className="button map-clear" type="button" onClick={clear}>Deseleziona {detail.label}</button>}
            </div>
          </div>
          {level !== 'municipalities' && <MapVariantToggle value={variant} onChange={onVariantChange} />}
          <div className="actions map-shape-actions" key={`${detail.file}:${variant}`}>
            <CopyButton label={`SVG ${detail.label}`} text={detailSvg} onFeedback={onFeedback} />
            <CopyButton label={`JSX ${detail.label}`} text={() => `${detail.credit ? `// ${detail.credit}\n` : ''}${svgToJsx(detail.svg, detail.component)}`}
              onFeedback={onFeedback} />
            <button className="button" type="button" onClick={() => {
              try {
                downloadBlob(svgBlob(detailSvg), `${detail.file}.svg`)
              } catch {
                onFeedback(level === 'municipalities' ? 'Impossibile scaricare il comune' : 'Impossibile scaricare la mappa SVG')
              }
            }}>Scarica SVG</button>
          </div>
        </div> : <>
          <p className="meta">Seleziona {level === 'municipalities' ? 'un' : 'una'} {itemLabel} sulla mappa o nell’elenco per vederne il dettaglio.</p>
          {level === 'regions' && <MapVariantToggle value={variant} onChange={onVariantChange} />}
        </>}
        {level === 'regions' && <>
          {variant === 'small' && !detail && <Svg svg={nationalSvg} className="map-export-preview" />}
          <div className="actions map-export" key={variant}>
            <span className="map-caption">Mappa nazionale</span>
            <CopyButton label="SVG Italia" text={attributedSvg(nationalSvg)} onFeedback={onFeedback} />
            <CopyButton label="JSX Italia" text={() => `// ${attribution}\n${svgToJsx(nationalSvg, variant === 'small' ? 'ItalyMap' : 'ItalyRegionsMap')}`} onFeedback={onFeedback} />
          </div>
        </>}
      </section>
      {failed.length > 0 && <div className="map-list-empty" role="alert">
        <p className="meta">Impossibile caricare alcuni confini.</p>
        <button className="button" type="button" onClick={retry}>Riprova</button>
      </div>}
      <div className="map-list-head">
        <h3>{layerTitles[level]}</h3>
        <span className="meta" aria-live="polite">{results.length} {results.length === 1 ? itemLabel : layerTitles[level].toLowerCase()}</span>
      </div>
      {level !== 'regions' && <div className="map-list-filter search-wrap">
        <input className="search" type="search" aria-label={`Cerca ${layerTitles[level].toLowerCase()}`} placeholder="Cerca per nome o codice"
          value={filter} onChange={(event) => setFilters({ ...filters, [level]: event.target.value })} />
        {filter && <button className="button" type="button" aria-label="Azzera filtro elenco"
          onClick={() => setFilters({ ...filters, [level]: '' })}>×</button>}
      </div>}
      {!results.length && !loading && <div className="map-list-empty">
        <p className="meta">{level === 'regions' ? 'Nessuna regione corrisponde ai filtri.' : 'Nessun territorio corrisponde ai filtri.'}</p>
        {level === 'regions' && <div className="actions">
          {query.trim() && <button className="button" type="button" onClick={onClearSearch}>Azzera ricerca</button>}
          {area && <button className="button" type="button" onClick={onClearArea}>Azzera macro-area</button>}
          {onClearCollection && <button className="button" type="button" onClick={onClearCollection}>Azzera raccolta</button>}
        </div>}
      </div>}
      <ul className={level === 'regions' ? 'region-list' : 'territory-list'} aria-label={`${layerTitles[level]} italian${level === 'municipalities' ? 'i' : 'e'}`}>
        {(level === 'municipalities' ? results.slice(0, municipalityLimit) : results).map((entry) => {
          const shape = territoryShape(entry)
          const pressed = view.selected === shape.id
          const key = entry.level === 'regions' ? regionKey(entry.region) : null
          const inZip = key && selection.has(key)
          return <li key={shape.id}>
            <button type="button" className={level === 'regions' ? (pressed ? 'is-selected' : '') : 'button territory-item'}
              aria-pressed={pressed} onClick={() => select(entry, level !== 'regions')}>
              <span>{shape.name}</span>
              {entry.level !== 'regions' && <span className="meta">{entry.level === 'municipalities'
                ? `${entry.province.name} (${entry.province.abbreviation}) · ${entry.region.name}`
                : `${entry.province.abbreviation} · ${entry.region.name}`}</span>}
            </button>
            {key && <button className="button zip-toggle" type="button" aria-label={`Seleziona ${shape.name} per ZIP`}
              aria-pressed={Boolean(inZip)} onClick={() => onToggleSelection(key)}>{inZip ? '✓' : '+'}</button>}
          </li>
        })}
      </ul>
      {level === 'municipalities' && results.length > municipalityLimit && <p className="notice">Primi {municipalityLimit} risultati. Affina la ricerca per vedere gli altri.</p>}
      <p className="notice">{level === 'municipalities' ? municipalityAttribution : level === 'provinces'
        ? 'Confini: ISTAT, 1 gennaio 2026, CC BY 4.0.' : 'Confini: ISTAT via openpolis/geojson-italy, CC BY 4.0.'}</p>
    </aside>
  </div>
}
