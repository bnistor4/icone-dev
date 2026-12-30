import { italySvg, macroAreas, macroAreaSvg, regions, regionSvg, viewBox, type MacroArea, type Region } from '@italia-svg/maps'
import { ItalyMap } from '@italia-svg/maps/react'
import { useCallback, useLayoutEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react'
import { copyText } from '../lib/clipboard'
import { regionKey } from '../lib/bulkExport'
import { downloadBlob, svgBlob } from '../lib/download'
import { componentName, svgToJsx } from '../lib/jsx'
import { blankMap, downloadPaintPng, encodeMapHash, labelLimit, paintPoster, titleLimit, usedColors, type MapState } from '../lib/mapShare'
import { ColorPicker } from './ColorPicker'
import { CopyButton } from './CopyButton'
import { ExplorerErrorBoundary } from './ExplorerErrorBoundary'
import { Svg } from './Svg'

const palette = ['#1F4BFF', '#E8382C', '#FF8F2B', '#F9CE54', '#19966D', '#00A1BB', '#854FCE', '#334155']
const variants = [['detailed', 'Dettagliata'], ['small', 'Silhouette piccola']] as const
const levels = [['regions', 'Regioni'], ['provinces', 'Province'], ['municipalities', 'Comuni']] as const
type Level = (typeof levels)[number][0]
const noColorPreview = () => {}
const full = italySvg()
const attribution = 'Confini © ISTAT via openpolis/geojson-italy, CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/). Geometria modificata.'
const attributedSvg = (svg: string) => svg.replace('>', `><!-- ${attribution} -->`)
const attributedJsx = (svg: string, name: string) => `// ${attribution}\n${svgToJsx(svg, name)}`

interface Props {
  matching: readonly Region[]
  visibleRegions: readonly Region[]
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

export function MapExplorer({ matching, visibleRegions, area, onAreaChange, onClearSearch, onClearCollection, query, selection, onToggleSelection, painting, state, onPaintingChange, onStateChange, onFeedback }: Props) {
  const [selected, setSelected] = useState<Region | null>(null)
  const [variant, setVariant] = useState<'detailed' | 'small'>('detailed')
  const [hovered, setHovered] = useState<Region | null>(null)
  const [level, setLevel] = useState<Level>('regions')
  const [lastRegion, setLastRegion] = useState<Region>(regions[0])
  const [provinceCode, setProvinceCode] = useState<string | null>(null)
  const [focusBack, setFocusBack] = useState(false)
  const [previousQuery, setPreviousQuery] = useState(query)
  const [color, setColor] = useState(palette[0])
  const [eraser, setEraser] = useState(false)
  const [exportingPng, setExportingPng] = useState(false)
  const provinceTrigger = useRef<HTMLButtonElement>(null)
  const regionsLevel = useRef<HTMLButtonElement>(null)
  const returningFromProvinces = useRef(false)
  const filtered = visibleRegions.length < regions.length
  const territory = selected ?? (visibleRegions.length === 0 || visibleRegions.some(({ id }) => id === lastRegion.id)
    ? lastRegion : visibleRegions[0] ?? regions[0])
  const drilling = !painting && level !== 'regions'
  if (query !== previousQuery) {
    setPreviousQuery(query)
    if (drilling && !matching.some((region) => region.id === (selected ?? lastRegion).id)) setLevel('regions')
  }

  useLayoutEffect(() => {
    if (drilling || !returningFromProvinces.current) return
    returningFromProvinces.current = false
    const trigger = provinceTrigger.current ?? regionsLevel.current
    trigger?.focus({ preventScroll: true })
  }, [drilling])

  const chooseLevel = (next: Level, fromDrill = false) => {
    if (next !== 'regions' && territory.id !== lastRegion.id) {
      setLastRegion(territory)
      setProvinceCode(null)
    }
    setLevel(next)
    setFocusBack(fromDrill)
    setHovered(null)
  }

  const chooseMode = (next: boolean) => {
    if (next === painting) return
    chooseLevel('regions')
    onPaintingChange(next)
  }

  const backToRegions = () => {
    returningFromProvinces.current = true
    chooseLevel('regions')
  }

  const selectTerritory = (region: Region) => {
    if (region.id !== lastRegion.id) setProvinceCode(null)
    setFocusBack(false)
    setLastRegion(region)
    setSelected(region)
  }

  const selectProvince = useCallback((code: string | null) => {
    setProvinceCode(code)
    setFocusBack(false)
  }, [])

  const options = variant === 'small' ? { variant } : undefined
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
          <button className="button" type="button" aria-pressed={!painting} onClick={() => chooseMode(false)}>Esplora</button>
          <button className="button" type="button" aria-pressed={painting} onClick={() => chooseMode(true)}>Colora la tua mappa d’Italia</button>
        </div>
        {!painting && (
          <div className="map-segment map-levels" role="group" aria-label="Livello territoriale">
            {levels.map(([value, label]) => (
              <button key={value} ref={value === 'regions' ? regionsLevel : undefined} className="button"
                type="button" aria-pressed={level === value} onClick={() => chooseLevel(value)}>{label}</button>
            ))}
          </div>
        )}
        {!painting && !drilling && (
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
      {drilling ? (
        <ExplorerErrorBoundary load={() => import('./ProvinceExplorer')}
          explorerProps={{
            region: territory, provinceCode: territory.id === lastRegion.id ? provinceCode : null,
            municipalities: level === 'municipalities', focusBack, onFeedback, onBack: backToRegions,
            onRegionChange: selectTerritory,
            onProvinceChange: selectProvince,
            onLevelChange: (municipalities: boolean) => chooseLevel(municipalities ? 'municipalities' : 'provinces', municipalities),
          }}
          title={territory.name} backLabel="Torna alle regioni" loadingLabel="Caricamento province…" viewBox={viewBox} />
      ) :
      <div className={painting ? 'map-layout is-painting' : 'map-layout'}>
        <div className="map-canvas dots">
          {painting && state.title.trim() && <h3 className="map-preview-title">{state.title}</h3>}
          <p className="map-label" aria-live="polite">
            {(hovered ?? (painting ? null : selected ?? area))?.name
              ?? (painting ? 'Seleziona una regione per colorarla' : 'Passa sopra o seleziona una regione')}
          </p>
          <ItalyMap
            className="map"
            selected={painting ? undefined : selected?.id}
            highlighted={!painting && (filtered || area) ? visibleRegions.map((r) => r.id) : undefined}
            fills={painting ? state.fills : undefined}
            onSelect={chooseRegion}
            onHover={setHovered}
          />
        </div>
        <aside className="map-side">
          {painting ? (
            <section className="panel map-studio" aria-label="Personalizza la mappa">
              <label className="map-field">
                <span>Titolo della mappa</span>
                <input value={state.title} maxLength={titleLimit} placeholder="Le mie regioni visitate"
                  onChange={(event) => {
                    const title = event.target.value
                    onStateChange((previous) => ({ ...previous, title }))
                  }} />
              </label>
              <ColorPicker color={eraser ? '' : color} presets={palette} onPreviewColor={noColorPreview} onCommitColor={chooseColor} />
              <div className="actions">
                <button className="button" type="button" aria-pressed={eraser} onClick={() => setEraser(!eraser)}>Gomma</button>
                <button className="button" type="button" onClick={() => onStateChange(blankMap)}>Reimposta mappa</button>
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
                <div className="map-variant">
                  <span className="map-caption">Variante mappa</span>
                  <div className="map-segment" role="group" aria-label="Variante mappa">
                    {variants.map(([value, label]) => (
                      <button className="button" type="button" key={value} aria-pressed={variant === value}
                        onClick={() => setVariant(value)}>{label}</button>
                    ))}
                  </div>
                </div>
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
              <p className="meta">Seleziona una regione sulla mappa o nell’elenco per copiarla o esplorarne le province.</p>
            )}
            <div className="actions map-export">
              <span className="map-caption">Mappa nazionale</span>
              <CopyButton label="SVG Italia" text={attributedSvg(full)} onFeedback={onFeedback} />
              <CopyButton label="JSX Italia" text={attributedJsx(full, 'ItalyRegionsMap')} onFeedback={onFeedback} />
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
