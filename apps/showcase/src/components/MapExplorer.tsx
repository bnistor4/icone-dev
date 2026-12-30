import { macroAreas, type MacroArea, type Region } from '@italia-svg/maps'
import type { IslandMetadata } from '@italia-svg/maps/islands'
import type { ProvinceMetadata } from '@italia-svg/maps/provinces'
import { ItalyMap } from '@italia-svg/maps/react'
import { useId, useState, type Dispatch, type SetStateAction } from 'react'
import { copyText } from '../lib/clipboard'
import { regionKey } from '../lib/bulkExport'
import { downloadBlob, svgBlob } from '../lib/download'
import { blankMap, downloadPaintPng, encodeMapHash, labelLimit, preparePaintPoster, titleLimit, usedColors, type MapState } from '../lib/mapShare'
import type { Theme } from '../lib/settings'
import { ColorPicker } from './ColorPicker'
import { IslandExplorer } from './IslandExplorer'
import type { MapVariant } from './MapVariantToggle'
import { NationalMapExplorer, useMapHistory } from './NationalMapExplorer'
import { fullItaly, levels } from './territoryData'

const palette = ['#1F4BFF', '#E8382C', '#FF8F2B', '#F9CE54', '#19966D', '#00A1BB', '#854FCE', '#334155']
const noColorPreview = () => {}
const mapTitles = { regions: 'Mappa delle regioni', provinces: 'Mappa delle province', municipalities: 'Mappa dei comuni' }

interface Props {
  visibleRegions: readonly Region[]
  matchingProvinces: readonly ProvinceMetadata[]
  matchingIslands: readonly IslandMetadata[]
  onDownloadRegions: () => void
  area: MacroArea | null
  onAreaChange: (area: MacroArea | null) => void
  onClearSearch: () => void
  onClearCollection?: () => void
  query: string
  selection: ReadonlySet<string>
  onToggleSelection: (key: string) => void
  painting: boolean
  theme: Theme
  state: MapState
  onPaintingChange: (painting: boolean) => void
  onStateChange: Dispatch<SetStateAction<MapState>>
  onFeedback: (message: string) => void
}

export function MapExplorer({ visibleRegions, matchingProvinces, matchingIslands, onDownloadRegions, area, onAreaChange, onClearSearch, onClearCollection, query, selection, onToggleSelection, painting, theme, state, onPaintingChange, onStateChange, onFeedback }: Props) {
  const [variant, setVariant] = useState<MapVariant>('detailed')
  const [hovered, setHovered] = useState<Region | null>(null)
  const [browsingIslands, setBrowsingIslands] = useState(false)
  const [islandSlug, setIslandSlug] = useState<string | null>(null)
  const [color, setColor] = useState(palette[0])
  const [exportingSvg, setExportingSvg] = useState(false)
  const [exportingPng, setExportingPng] = useState(false)
  const titleId = useId()
  const history = useMapHistory()
  const { view, visit } = history
  const islandMode = browsingIslands && !onClearCollection && !painting
  const exploring = !painting && !islandMode
  const title = painting ? 'Colora la tua mappa d’Italia' : islandMode ? 'Mappa delle isole e degli arcipelaghi' : mapTitles[view.level]
  const searching = !!query.trim()
  const posterTheme = theme === 'graphite' ? 'dark' : 'light'

  const chooseMode = (next: boolean) => {
    if (next === painting && !islandMode) return
    setBrowsingIslands(false)
    onPaintingChange(next)
  }
  const chooseProvinceResult = (province: ProvinceMetadata) => {
    if (painting && area && !area.regionCodes.includes(province.regionCode)) onAreaChange(null)
    setBrowsingIslands(false)
    visit({ level: 'provinces', selected: province.id, viewport: fullItaly })
    onPaintingChange(false)
  }
  const chooseIsland = (slug: string | null) => {
    setBrowsingIslands(true)
    setIslandSlug(slug)
    if (area) onAreaChange(null)
    onPaintingChange(false)
  }
  const chooseArea = (next: MacroArea | null) => {
    if (next === area) return
    onAreaChange(next)
    visit({ ...view, selected: null })
  }
  const chooseRegion = (region: Region) => {
    onStateChange((previous) => {
      const fills = { ...previous.fills }
      const fill = color.toLowerCase()
      if (fills[region.id] === fill) delete fills[region.id]
      else fills[region.id] = fill
      return { ...previous, fills }
    })
  }
  const downloadSvg = async () => {
    setExportingSvg(true)
    try {
      const { svg } = await preparePaintPoster(state, posterTheme)
      downloadBlob(svgBlob(svg), 'mappa-italia.svg')
      onFeedback('Download SVG avviato')
    } catch {
      onFeedback('Impossibile scaricare la mappa SVG')
    } finally {
      setExportingSvg(false)
    }
  }
  const downloadPng = async () => {
    setExportingPng(true)
    try {
      await downloadPaintPng(state, posterTheme)
      onFeedback('Download PNG avviato')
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
      <div className="section-head">
        <h2 id="maps-title" tabIndex={-1}>{title}</h2><code>@italia-svg/maps</code><span className="meta">Componente React interattivo</span>
        {exploring && view.level === 'regions' && (
          <button className="button" type="button" aria-label={`Scarica ZIP mappe (${visibleRegions.length})`}
            disabled={visibleRegions.length === 0} onClick={onDownloadRegions}>Scarica ZIP ({visibleRegions.length})</button>
        )}
      </div>
      <div className="map-toolbar">
        <div className="map-segment map-modes" role="group" aria-label="Modalità mappa">
          <button className="button" type="button" aria-pressed={!painting && !islandMode} onClick={() => chooseMode(false)}>Esplora</button>
          {!onClearCollection && <button className="button" type="button" aria-pressed={islandMode}
            onClick={() => chooseIsland(islandSlug)}>Isole e arcipelaghi</button>}
          <button className="button" type="button" aria-pressed={painting} onClick={() => chooseMode(true)}>Colora la tua mappa d’Italia</button>
        </div>
        {exploring && (
          <div className="map-segment map-levels" role="group" aria-label="Livello territoriale">
            {levels.map(([level, label]) => (
              <button key={level} className="button" type="button" aria-pressed={view.level === level}
                onClick={() => { if (level !== view.level) visit({ level, selected: null, viewport: fullItaly }) }}>{label}</button>
            ))}
          </div>
        )}
        {exploring && view.level === 'regions' && (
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
      {searching && (matchingProvinces.length > 0 || !islandMode && matchingIslands.length > 0) && (
        <section aria-label="Risultati mappe" className="panel map-search-results">
          {!!matchingProvinces.length && (
            <>
              <h3>Province e città metropolitane</h3>
              <ul className="region-list" aria-label="Province trovate">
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
      {islandMode ? (
        <IslandExplorer islands={matchingIslands} selected={islandSlug} onSelect={setIslandSlug}
          variant={variant} onVariantChange={setVariant} onClearSearch={searching ? onClearSearch : undefined} onFeedback={onFeedback} />
      ) : exploring ? (
        <NationalMapExplorer history={history} visibleRegions={visibleRegions} variant={variant} onVariantChange={setVariant}
          area={area} query={query} onClearArea={() => chooseArea(null)} onClearSearch={onClearSearch}
          onClearCollection={onClearCollection} selection={selection} onToggleSelection={onToggleSelection} onFeedback={onFeedback} />
      ) :
      <div className="map-layout is-painting">
        <div className="map-canvas dots">
          {state.title.trim() && <h3 className="map-preview-title">{state.title}</h3>}
          <p className="map-label" aria-live="polite">{hovered?.name ?? 'Seleziona una regione per colorarla'}</p>
          <ItalyMap className="map" fills={state.fills} onSelect={chooseRegion} onHover={setHovered} />
        </div>
        <aside className="map-side">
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
            <ColorPicker compact color={color} presets={palette}
              defaultColor={palette[0]} onPreviewColor={noColorPreview} onCommitColor={setColor} />
            <button className="button map-reset" type="button" onClick={() => onStateChange(blankMap)}>Reimposta mappa</button>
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
              <button className="button" type="button" disabled={exportingSvg} onClick={downloadSvg}>Scarica SVG</button>
              <button className="button" type="button" disabled={exportingPng} onClick={downloadPng}>Scarica PNG</button>
              <button className="button" type="button" onClick={share}>Copia link</button>
            </div>
          </section>
          <div className="map-list-head">
            <h3>Regioni</h3>
            <span className="meta" aria-live="polite">{visibleRegions.length} {visibleRegions.length === 1 ? 'regione' : 'regioni'}</span>
          </div>
          {visibleRegions.length === 0 && (
            <div className="map-list-empty">
              <p className="meta">Nessuna regione corrisponde ai filtri.</p>
              <div className="actions">
                {query.trim() && <button className="button" type="button" onClick={onClearSearch}>Azzera ricerca</button>}
                {onClearCollection && <button className="button" type="button" onClick={onClearCollection}>Azzera raccolta</button>}
              </div>
            </div>
          )}
          <ul className="region-list" aria-label="Regioni italiane">
            {visibleRegions.map((region) => {
              const pressed = Boolean(state.fills[region.id])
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
