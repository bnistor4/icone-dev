import { getRegion, italySvg, macroAreas, macroAreaSvg, regions, regionSvg, viewBox, type MacroArea, type Region } from '@italia-svg/maps'
import type { IslandMetadata } from '@italia-svg/maps/islands'
import type { ProvinceMetadata } from '@italia-svg/maps/provinces'
import { ItalyMap } from '@italia-svg/maps/react'
import { useCallback, useId, useLayoutEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react'
import { copyText } from '../lib/clipboard'
import { regionKey } from '../lib/bulkExport'
import { downloadBlob, svgBlob } from '../lib/download'
import { componentName, svgToJsx } from '../lib/jsx'
import { blankMap, downloadPaintPng, encodeMapHash, labelLimit, paintPoster, titleLimit, usedColors, type MapState } from '../lib/mapShare'
import { ColorPicker } from './ColorPicker'
import { CopyButton } from './CopyButton'
import { ExplorerErrorBoundary } from './ExplorerErrorBoundary'
import { IslandExplorer } from './IslandExplorer'
import { MapVariantToggle, type MapVariant } from './MapVariantToggle'
import { Svg } from './Svg'

const palette = ['#1F4BFF', '#E8382C', '#FF8F2B', '#F9CE54', '#19966D', '#00A1BB', '#854FCE', '#334155']
const levels = [['regions', 'Regioni'], ['provinces', 'Province'], ['municipalities', 'Comuni']] as const
type Level = (typeof levels)[number][0]
const noColorPreview = () => {}
const full = italySvg()
const smallItaly = italySvg({ variant: 'small' })
const attribution = 'Confini © ISTAT via openpolis/geojson-italy, CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/). Geometria modificata.'
const attributedSvg = (svg: string) => svg.replace('>', `><!-- ${attribution} -->`)
const attributedJsx = (svg: string, name: string) => `// ${attribution}\n${svgToJsx(svg, name)}`

interface Props {
  matching: readonly Region[]
  visibleRegions: readonly Region[]
  matchingProvinces: readonly ProvinceMetadata[]
  matchingIslands: readonly IslandMetadata[]
  area: MacroArea | null
  onAreaChange: (area: MacroArea | null) => void
  onClearSearch: () => void
  onClearCollection?: () => void
  query: string
  selection: ReadonlySet<string>
  onToggleSelection: (key: string) => void
  painting: boolean
  state: MapState
  onPaintingChange: (painting: boolean) => void
  onStateChange: Dispatch<SetStateAction<MapState>>
  onFeedback: (message: string) => void
}

export function MapExplorer({ matching, visibleRegions, matchingProvinces, matchingIslands, area, onAreaChange, onClearSearch, onClearCollection, query, selection, onToggleSelection, painting, state, onPaintingChange, onStateChange, onFeedback }: Props) {
  const [selected, setSelected] = useState<Region | null>(null)
  const [variant, setVariant] = useState<MapVariant>('detailed')
  const [hovered, setHovered] = useState<Region | null>(null)
  const [level, setLevel] = useState<Level>('regions')
  const [lastRegion, setLastRegion] = useState<Region>(regions[0])
  const [provinceCode, setProvinceCode] = useState<string | null>(null)
  const [focusBack, setFocusBack] = useState(false)
  const [searchedProvinceCode, setSearchedProvinceCode] = useState<string | null>(null)
  const [browsingIslands, setBrowsingIslands] = useState(false)
  const [islandSlug, setIslandSlug] = useState<string | null>(null)
  const [previousQuery, setPreviousQuery] = useState(query)
  const [color, setColor] = useState(palette[0])
  const [eraser, setEraser] = useState(false)
  const [exportingPng, setExportingPng] = useState(false)
  const titleId = useId()
  const provinceTrigger = useRef<HTMLButtonElement>(null)
  const provinceResults = useRef<HTMLUListElement>(null)
  const regionsLevel = useRef<HTMLButtonElement>(null)
  const returningFromProvinces = useRef<{ code: string | null } | null>(null)
  const filtered = visibleRegions.length < regions.length
  const islandMode = browsingIslands && !onClearCollection && !painting
  const searching = !!query.trim()
  const drilling = !painting && level !== 'regions'
  const territory = drilling ? lastRegion : selected ?? (visibleRegions.length === 0 || visibleRegions.some(({ id }) => id === lastRegion.id)
    ? lastRegion : visibleRegions[0] ?? regions[0])
  if (query !== previousQuery) {
    setPreviousQuery(query)
    if (drilling && !(searchedProvinceCode
      ? matchingProvinces.some(({ istatCode }) => istatCode === searchedProvinceCode)
      : matching.some(({ id }) => id === territory.id))) {
      setLevel('regions')
      setSearchedProvinceCode(null)
    }
  }

  useLayoutEffect(() => {
    const back = returningFromProvinces.current
    if (drilling || !back) return
    returningFromProvinces.current = null
    const result = back.code && provinceResults.current?.querySelector<HTMLButtonElement>(`[data-province-code="${back.code}"]`)
    const trigger = result || provinceTrigger.current || regionsLevel.current
    trigger?.focus({ preventScroll: true })
  }, [drilling])

  const chooseLevel = (next: Level, fromDrill = false) => {
    if (next !== 'regions' && territory.id !== lastRegion.id) {
      setLastRegion(territory)
      setProvinceCode(null)
    }
    if (next === 'regions') setSearchedProvinceCode(null)
    setLevel(next)
    setFocusBack(fromDrill)
    setHovered(null)
  }

  const chooseMode = (next: boolean) => {
    if (next === painting && !islandMode) return
    setBrowsingIslands(false)
    chooseLevel('regions')
    onPaintingChange(next)
  }

  const backToRegions = () => {
    returningFromProvinces.current = { code: searchedProvinceCode }
    chooseLevel('regions')
  }

  const chooseProvinceResult = (province: ProvinceMetadata) => {
    const region = getRegion(province.regionCode)!
    if (painting && area && !area.regionCodes.includes(province.regionCode)) onAreaChange(null)
    setBrowsingIslands(false)
    setSelected(null)
    setLastRegion(region)
    setProvinceCode(province.istatCode)
    setSearchedProvinceCode(province.istatCode)
    setLevel('provinces')
    setFocusBack(true)
    setHovered(null)
    onPaintingChange(false)
  }

  const chooseIsland = (slug: string | null) => {
    chooseLevel('regions')
    setBrowsingIslands(true)
    setIslandSlug(slug)
    if (area) onAreaChange(null)
    onPaintingChange(false)
  }

  const selectTerritory = (region: Region) => {
    if (region.id !== lastRegion.id) {
      setProvinceCode(null)
      setSearchedProvinceCode(null)
    }
    setFocusBack(false)
    setLastRegion(region)
    setSelected(region)
  }

  const selectProvince = useCallback((code: string | null) => {
    setProvinceCode(code)
    setSearchedProvinceCode((current) => current ? code : null)
    setFocusBack(false)
  }, [])

  const options = variant === 'small' ? { variant } : undefined
  const nationalSvg = variant === 'small' ? smallItaly : full
  const showSmallItaly = variant === 'small' && !painting && !selected && !area && !filtered
  const shape = selected ? {
    title: selected.name, svg: regionSvg(selected, options), component: componentName(selected.slug, 'Map'), label: 'regione',
  } : area ? {
    title: area.name, svg: macroAreaSvg(area.id, options), component: componentName(area.id, 'Map'), label: 'macro-area',
  } : null

  const chooseColor = (next: string) => {
    setColor(next || palette[0])
    setEraser(false)
  }
  const chooseArea = (next: MacroArea | null) => {
    if (next === area) return
    onAreaChange(next)
    setSelected(null)
    setHovered(null)
  }
  const chooseRegion = (region: Region) => {
    if (!painting) {
      if (selected?.id === region.id) setSelected(null)
      else selectTerritory(region)
      return
    }
    onStateChange((previous) => {
      const fills = { ...previous.fills }
      const fill = color.toLowerCase()
      if (eraser || fills[region.id] === fill) delete fills[region.id]
      else fills[region.id] = fill
      return { ...previous, fills }
    })
  }
  const downloadSvg = () => {
    try {
      downloadBlob(svgBlob(paintPoster(state).svg), 'mappa-italia.svg')
    } catch {
      onFeedback('Impossibile scaricare la mappa SVG')
    }
  }
  const downloadPng = async () => {
    setExportingPng(true)
    try {
      await downloadPaintPng(state)
    } catch {
      onFeedback('Impossibile scaricare la mappa PNG')
    } finally {
      setExportingPng(false)
    }
  }
  const share = async () => {
    const url = new URL(location.href)
    url.hash = encodeMapHash(state)
    try {
      await copyText(url.href)
      onFeedback('Link della mappa copiato')
    } catch {
      onFeedback('Impossibile copiare il link della mappa')
    }
  }

  return (
    <>
      <div className="map-toolbar">
        <div className="map-segment map-modes" role="group" aria-label="Modalità mappa">
          <button className="button" type="button" aria-pressed={!painting && !islandMode} onClick={() => chooseMode(false)}>Esplora</button>
          {!onClearCollection && <button className="button" type="button" aria-pressed={islandMode}
            onClick={() => chooseIsland(islandSlug)}>Isole e arcipelaghi</button>}
          <button className="button" type="button" aria-pressed={painting} onClick={() => chooseMode(true)}>Colora la tua mappa d’Italia</button>
        </div>
        {!painting && !islandMode && (
          <div className="map-segment map-levels" role="group" aria-label="Livello territoriale">
            {levels.map(([value, label]) => (
              <button key={value} ref={value === 'regions' ? regionsLevel : undefined} className="button"
                type="button" aria-pressed={level === value} onClick={() => chooseLevel(value)}>{label}</button>
            ))}
          </div>
        )}
        {!painting && !drilling && !islandMode && (
          <div className="map-filters">
            <span className="map-caption">Macro-area ISTAT</span>
            <div className="map-pills" role="group" aria-label="Macro-area ISTAT">
              <button className="button" type="button" aria-pressed={!area} onClick={() => chooseArea(null)}>Tutta Italia</button>
              {macroAreas.map((entry) => (
                <button className="button" type="button" key={entry.id} aria-pressed={area === entry}
                  onClick={() => chooseArea(entry)}>{entry.name}</button>
              ))}
            </div>
          </div>
        )}
      </div>
      {!drilling && searching && (matchingProvinces.length > 0 || !islandMode && matchingIslands.length > 0) && (
        <section aria-label="Risultati mappe" className="panel">
          {!!matchingProvinces.length && (
            <>
              <h3>Province e città metropolitane</h3>
              <ul className="region-list" aria-label="Province trovate" ref={provinceResults}>
                {matchingProvinces.map((province) => (
                  <li key={province.id}>
                    <button type="button" data-province-code={province.istatCode}
                      onClick={() => chooseProvinceResult(province)}>{province.name} · {province.abbreviation}</button>
                  </li>
                ))}
              </ul>
            </>
          )}
          {!islandMode && !!matchingIslands.length && (
            <>
              <h3>Isole e arcipelaghi</h3>
              <ul className="region-list" aria-label="Isole e arcipelaghi trovati">
                {matchingIslands.map(({ id, slug, name }) => (
                  <li key={id}><button type="button" onClick={() => chooseIsland(slug)}>{name}</button></li>
                ))}
              </ul>
            </>
          )}
        </section>
      )}
      {drilling ? (
        <ExplorerErrorBoundary load={() => import('./ProvinceExplorer')}
          explorerProps={{
            region: territory, provinceCode,
            municipalities: level === 'municipalities', focusBack, onFeedback, onBack: backToRegions,
            onRegionChange: selectTerritory,
            onProvinceChange: selectProvince,
            onLevelChange: (municipalities: boolean) => chooseLevel(municipalities ? 'municipalities' : 'provinces', municipalities),
          }}
          title={territory.name} backLabel="Torna alle regioni" loadingLabel="Caricamento province…" viewBox={viewBox} />
      ) : islandMode ? (
        <IslandExplorer islands={matchingIslands} selected={islandSlug} onSelect={setIslandSlug}
          variant={variant} onVariantChange={setVariant} onClearSearch={searching ? onClearSearch : undefined} onFeedback={onFeedback} />
      ) :
      <div className={painting ? 'map-layout is-painting' : 'map-layout'}>
        <div className="map-canvas dots">
          {painting && state.title.trim() && <h3 className="map-preview-title">{state.title}</h3>}
          <p className="map-label" aria-live="polite">
            {(hovered ?? (painting ? null : selected ?? area))?.name
              ?? (painting ? 'Seleziona una regione per colorarla' : showSmallItaly ? 'Italia · Silhouette piccola' : 'Passa sopra o seleziona una regione')}
          </p>
          {showSmallItaly ? <Svg svg={smallItaly} className="map-silhouette" /> : <ItalyMap
            className="map"
            selected={painting ? undefined : selected?.id}
            highlighted={!painting && (filtered || area) ? visibleRegions.map((r) => r.id) : undefined}
            fills={painting ? state.fills : undefined}
            onSelect={chooseRegion}
            onHover={setHovered}
          />}
        </div>
        <aside className="map-side">
          {painting ? (
            <section className="panel map-studio" aria-label="Personalizza la mappa">
              <div className="map-field map-title-field">
                <label htmlFor={titleId}>Titolo della mappa</label>
                <p id={`${titleId}-hint`}>Facoltativo. Compare sopra la mappa e nei file SVG e PNG.</p>
                <input id={titleId} aria-describedby={`${titleId}-hint`} value={state.title} maxLength={titleLimit} placeholder="Es. Le mie regioni visitate"
                  onChange={(event) => {
                    const title = event.target.value
                    onStateChange((previous) => ({ ...previous, title }))
                  }} />
              </div>
              <div className="map-paint-tools">
                <ColorPicker color={eraser ? '' : color} presets={palette} customLabel="Personalizza"
                  defaultColor={palette[0]} onPreviewColor={noColorPreview} onCommitColor={chooseColor} />
                <div className="actions map-paint-actions">
                  <button className="button" type="button" aria-pressed={eraser} onClick={() => setEraser(!eraser)}>
                    <svg viewBox="0 0 16 16" aria-hidden="true"><path d="m6 13-3.5-3.5a1.4 1.4 0 0 1 0-2l4.8-4.8a1.4 1.4 0 0 1 2 0l4 4a1.4 1.4 0 0 1 0 2L9 13m-3 0h8M5 5.5l5.5 5.5" /></svg>
                    Gomma
                  </button>
                  <button className="button map-reset" type="button" onClick={() => onStateChange(blankMap)}>
                    <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2.5 7a5.5 5.5 0 1 1 1.2 4.5M2.5 3.5V7H6" /></svg>
                    Reimposta mappa
                  </button>
                </div>
              </div>
              <fieldset className="map-legend">
                <legend>Legenda</legend>
                {usedColors(state.fills).length === 0 && <p className="meta">Colora una regione per aggiungere una voce.</p>}
                {usedColors(state.fills).map((entry) => (
                  <label key={entry} className="map-field legend-line">
                    <span aria-hidden="true" style={{ backgroundColor: entry }} />
                    <input aria-label={`Etichetta ${entry}`} placeholder={entry} maxLength={labelLimit} value={state.legend[entry] ?? ''}
                      onChange={(event) => {
                        const label = event.target.value
                        onStateChange((previous) => ({ ...previous, legend: { ...previous.legend, [entry]: label } }))
                      }} />
                  </label>
                ))}
              </fieldset>
              <div className="actions">
                <button className="button" type="button" onClick={downloadSvg}>Scarica SVG</button>
                <button className="button" type="button" disabled={exportingPng} onClick={downloadPng}>Scarica PNG</button>
                <button className="button primary" type="button" onClick={share}>Copia link</button>
              </div>
            </section>
          ) : <section className="panel map-details" aria-label="Regione selezionata">
            {shape ? (
              <div className="map-detail-card">
                <div className="map-detail-head">
                  <Svg svg={shape.svg} className="region-shape" />
                  <div>
                    <div className="map-caption">{selected ? 'Regione' : 'Macro-area'}</div>
                    <h3>{shape.title}</h3>
                    <p className="meta">{selected ? `ISO ${selected.id} · ISTAT ${selected.istatCode}` : `ISTAT ${area?.istatCode}`}</p>
                    {selected && <button className="button map-clear" type="button" onClick={() => setSelected(null)}>Deseleziona regione</button>}
                  </div>
                </div>
                <MapVariantToggle value={variant} onChange={setVariant} />
                <div className="actions map-shape-actions" key={`${shape.component}:${variant}`}>
                  <CopyButton label={`SVG ${shape.label}`} text={attributedSvg(shape.svg)} onFeedback={onFeedback} />
                  <CopyButton
                    label={`JSX ${shape.label}`}
                    text={attributedJsx(shape.svg, shape.component)}
                    onFeedback={onFeedback}
                  />
                </div>
                {selected && (
                  <button className="button primary map-drill" type="button" ref={provinceTrigger}
                    aria-label={`Esplora province: ${selected.name}`} onClick={() => chooseLevel('provinces', true)}>
                    Esplora province <span aria-hidden="true">→</span>
                  </button>
                )}
              </div>
            ) : (
              <>
                <p className="meta">Seleziona una regione sulla mappa o nell’elenco per copiarla o esplorarne le province.</p>
                <MapVariantToggle value={variant} onChange={setVariant} />
              </>
            )}
            <div className="actions map-export" key={variant}>
              <span className="map-caption">Mappa nazionale</span>
              <CopyButton label="SVG Italia" text={attributedSvg(nationalSvg)} onFeedback={onFeedback} />
              <CopyButton label="JSX Italia" text={attributedJsx(nationalSvg, variant === 'small' ? 'ItalyMap' : 'ItalyRegionsMap')} onFeedback={onFeedback} />
            </div>
          </section>}
          <div className="map-list-head">
            <h3>Regioni</h3>
            <span className="meta" aria-live="polite">{visibleRegions.length} {visibleRegions.length === 1 ? 'regione' : 'regioni'}</span>
          </div>
          {visibleRegions.length === 0 && (
            <div className="map-list-empty">
              <p className="meta">Nessuna regione corrisponde ai filtri.</p>
              <div className="actions">
                {query.trim() && <button className="button" type="button" onClick={onClearSearch}>Azzera ricerca</button>}
                {!painting && area && <button className="button" type="button" onClick={() => chooseArea(null)}>Azzera macro-area</button>}
                {onClearCollection && <button className="button" type="button" onClick={onClearCollection}>Azzera raccolta</button>}
              </div>
            </div>
          )}
          <ul className="region-list" aria-label="Regioni italiane">
            {visibleRegions.map((region) => {
              const pressed = painting ? Boolean(state.fills[region.id]) : selected?.id === region.id
              const key = regionKey(region)
              const inZip = selection.has(key)
              return (
                <li key={region.id}>
                  <button type="button" className={pressed ? 'is-selected' : ''} aria-pressed={pressed} onClick={() => chooseRegion(region)}>
                    {region.name}
                  </button>
                  <button className="button zip-toggle" type="button" aria-label={`Seleziona ${region.name} per ZIP`}
                    aria-pressed={inZip} onClick={() => onToggleSelection(key)}>{inZip ? '✓' : '+'}</button>
                </li>
              )
            })}
          </ul>
          <p className="notice">Confini: ISTAT via openpolis/geojson-italy, CC BY 4.0.</p>
        </aside>
      </div>}
    </>
  )
}
