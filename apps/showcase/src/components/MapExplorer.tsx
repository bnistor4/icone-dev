import { italySvg, macroAreas, macroAreaSvg, regions, regionSvg, type MacroArea, type Region } from '@italia-svg/maps'
import { ItalyMap } from '@italia-svg/maps/react'
import { useState, type Dispatch, type SetStateAction } from 'react'
import { copyText } from '../lib/clipboard'
import { regionKey } from '../lib/bulkExport'
import { downloadBlob, svgBlob } from '../lib/download'
import { componentName, svgToJsx } from '../lib/jsx'
import { blankMap, downloadPaintPng, encodeMapHash, labelLimit, paintPoster, titleLimit, usedColors, type MapState } from '../lib/mapShare'
import { CopyButton } from './CopyButton'
import { ProvinceExplorer } from './ProvinceExplorer'
import { Svg } from './Svg'

const palette = ['#1f4bff', '#e8382c', '#ff8f2b', '#f9ce54', '#19966d', '#00a1bb', '#854fce', '#334155']
const full = italySvg()
const attribution = 'Confini © ISTAT via openpolis/geojson-italy, CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/). Geometria modificata.'
const attributedSvg = (svg: string) => svg.replace('>', `><!-- ${attribution} -->`)
const attributedJsx = (svg: string, name: string) => `// ${attribution}\n${svgToJsx(svg, name)}`

interface Props {
  matching: readonly Region[]
  query: string
  selection: ReadonlySet<string>
  onToggleSelection: (key: string) => void
  painting: boolean
  state: MapState
  onPaintingChange: (painting: boolean) => void
  onStateChange: Dispatch<SetStateAction<MapState>>
  onFeedback: (message: string) => void
}

export function MapExplorer({ matching, query, selection, onToggleSelection, painting, state, onPaintingChange, onStateChange, onFeedback }: Props) {
  const [selected, setSelected] = useState<Region | null>(null)
  const [area, setArea] = useState<MacroArea | null>(null)
  const [variant, setVariant] = useState<'detailed' | 'small'>('detailed')
  const [hovered, setHovered] = useState<Region | null>(null)
  const [showProvinces, setShowProvinces] = useState(false)
  const [previousQuery, setPreviousQuery] = useState(query)
  const [color, setColor] = useState(palette[0])
  const [eraser, setEraser] = useState(false)
  const [exportingPng, setExportingPng] = useState(false)
  const filtered = matching.length < regions.length
  const provinceRegion = !painting && showProvinces ? selected : null
  const highlighted = area ? matching.filter((region) => area.regionCodes.includes(region.istatCode)) : matching
  const options = variant === 'small' ? { variant } : undefined
  const shape = selected ? {
    title: selected.name, svg: regionSvg(selected, options), component: componentName(selected.slug, 'Map'), label: 'regione',
  } : area ? {
    title: area.name, svg: macroAreaSvg(area.id, options), component: componentName(area.id, 'Map'), label: 'macro-area',
  } : null

  if (query !== previousQuery) {
    setPreviousQuery(query)
    if (provinceRegion && !matching.some((region) => region.id === provinceRegion.id)) setShowProvinces(false)
  }

  const chooseMode = (next: boolean) => {
    setShowProvinces(false)
    onPaintingChange(next)
  }

  const chooseColor = (next: string) => {
    setColor(next)
    setEraser(false)
  }
  const chooseRegion = (region: Region) => {
    if (!painting) {
      setArea(null)
      setSelected(region)
      return
    }
    onStateChange((previous) => {
      const fills = { ...previous.fills }
      if (eraser || fills[region.id] === color) delete fills[region.id]
      else fills[region.id] = color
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
      <div className="actions map-modes" role="group" aria-label="Modalità mappa">
        <button className="button" type="button" aria-pressed={!painting} onClick={() => chooseMode(false)}>Esplora</button>
        <button className="button" type="button" aria-pressed={painting} onClick={() => chooseMode(true)}>Colora la tua mappa d’Italia</button>
        {!painting && selected && (
          <button className="button" type="button" onClick={() => {
            setHovered(null)
            setShowProvinces(!showProvinces)
          }}>{provinceRegion ? 'Torna alle regioni' : `Esplora province: ${selected.name}`}</button>
        )}
      </div>
      {provinceRegion ? <ProvinceExplorer key={provinceRegion.istatCode} region={provinceRegion} onFeedback={onFeedback} /> :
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
            highlighted={!painting && (filtered || area) ? highlighted.map((r) => r.id) : undefined}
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
              <div className="paint-palette swatches" role="group" aria-label="Tavolozza della mappa">
                {palette.map((swatch) => (
                  <button key={swatch} type="button" aria-label={`Usa ${swatch}`} aria-pressed={!eraser && color === swatch}
                    style={{ backgroundColor: swatch }} onClick={() => chooseColor(swatch)} />
                ))}
                <input type="color" aria-label="Colore mappa personalizzato" value={color}
                  onChange={(event) => chooseColor(event.target.value)} />
              </div>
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
          ) : <section className="panel" aria-label="Regione selezionata">
            <label className="map-field">
              <span>Macro-area ISTAT</span>
              <select value={area?.id ?? ''} onChange={(event) => {
                setArea(macroAreas.find(({ id }) => id === event.target.value) ?? null)
                setSelected(null)
              }}>
                <option value="">Tutta Italia</option>
                {macroAreas.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
              </select>
            </label>
            {shape ? (
              <>
                <Svg svg={shape.svg} className="region-shape" />
                <h3>{shape.title}</h3>
                {selected && <p className="meta">
                  ISO {selected.id} · ISTAT {selected.istatCode}
                </p>}
                <label className="map-field">
                  <span>Variante mappa</span>
                  <select value={variant} onChange={(event) => setVariant(event.target.value === 'small' ? 'small' : 'detailed')}>
                    <option value="detailed">Dettagliata</option>
                    <option value="small">Silhouette piccola</option>
                  </select>
                </label>
                <div className="actions" key={`${shape.component}:${variant}`}>
                  <CopyButton label={`SVG ${shape.label}`} text={attributedSvg(shape.svg)} onFeedback={onFeedback} />
                  <CopyButton
                    label={`JSX ${shape.label}`}
                    text={attributedJsx(shape.svg, shape.component)}
                    onFeedback={onFeedback}
                  />
                </div>
              </>
            ) : (
              <p className="meta">Seleziona una regione sulla mappa o nell’elenco per copiarla o esplorarne le province.</p>
            )}
            <div className="actions">
              <CopyButton label="SVG Italia" text={attributedSvg(full)} onFeedback={onFeedback} />
              <CopyButton label="JSX Italia" text={attributedJsx(full, 'ItalyRegionsMap')} onFeedback={onFeedback} />
            </div>
          </section>}
          <ul className="region-list" aria-label="Regioni italiane">
            {matching.map((region) => {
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
