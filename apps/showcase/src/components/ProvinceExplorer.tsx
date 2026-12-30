import { regions, viewBox, type Region } from '@italia-svg/maps'
import { loadProvinces, provinceLicense, provinceSource, provinceSvg, type ProvinceMap } from '@italia-svg/maps/provinces'
import { useMapRovingFocus } from '@italia-svg/maps/react'
import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { componentName } from '../lib/jsx'
import { ExplorerErrorBoundary } from './ExplorerErrorBoundary'
import { MapSvgActions } from './MapSvgActions'
import { MapVariantToggle, type MapVariant } from './MapVariantToggle'
import { Select } from './Select'
import { Svg } from './Svg'

interface Props {
  region: Region
  provinceCode: string | null
  municipalities: boolean
  focusBack: boolean
  onBack: () => void
  onFeedback: (message: string) => void
  onRegionChange: (region: Region) => void
  onProvinceChange: (code: string | null) => void
  onLevelChange: (municipalities: boolean) => void
}

const regionOptions = regions.map(({ istatCode, name }) => ({ value: istatCode, label: name }))
const provinceTypes = [['', 'Tutte'], ['Provincia', 'Province'], ['Città metropolitana', 'Città metropolitane']] as const
type ProvinceType = (typeof provinceTypes)[number][0]

export default function ProvinceExplorer({
  region, provinceCode, municipalities, focusBack, onBack, onFeedback, onRegionChange, onProvinceChange, onLevelChange,
}: Props) {
  const [loaded, setLoaded] = useState<{ region: Region; map: ProvinceMap | undefined }>()
  const [attempt, setAttempt] = useState(0)
  const [variant, setVariant] = useState<MapVariant>('detailed')
  const [hoveredCode, setHoveredCode] = useState<string | null>(null)
  const [filter, setFilter] = useState<ProvinceType>('')
  const back = useRef<HTMLButtonElement>(null)
  const municipalityTrigger = useRef<HTMLButtonElement>(null)
  const returningFromMunicipalities = useRef(false)
  const regionLabelId = useId()
  const provinceLabelId = useId()
  const current = loaded?.region === region ? loaded : undefined
  const map = current?.map
  const failed = current !== undefined && !map
  const provinces = map?.provinces ?? []
  const selected = provinces.find((province) => province.istatCode === provinceCode)
  const visible = filter ? provinces.filter((province) => province.type === filter) : provinces
  const municipalityProvince = selected ?? visible[0] ?? provinces[0]
  const hovered = provinces.find((province) => province.istatCode === hoveredCode)
  const canFilter = provinceTypes.slice(1).every(([type]) => provinces.some((province) => province.type === type))
  const svg = selected && provinceSvg(selected, { variant })
  const { tabStop, setActive, moveFocus } = useMapRovingFocus(municipalities ? [] : visible.map(({ id }) => id), selected?.id)

  useLayoutEffect(() => {
    if (focusBack) back.current?.focus({ preventScroll: true })
  }, [focusBack, municipalities])

  useLayoutEffect(() => {
    if (municipalities || !returningFromMunicipalities.current) return
    returningFromMunicipalities.current = false
    const trigger = municipalityTrigger.current ?? back.current
    trigger?.focus({ preventScroll: true })
  }, [municipalities])

  useEffect(() => {
    let active = true
    const finish = (result: ProvinceMap | undefined) => {
      if (active) setLoaded({ region, map: result })
    }
    void loadProvinces(region.istatCode).then(finish, () => finish(undefined))
    return () => { active = false }
  }, [region, attempt])

  useEffect(() => {
    if (!municipalities || selected || !municipalityProvince) return
    if (filter && municipalityProvince.type !== filter) setFilter('')
    onProvinceChange(municipalityProvince.istatCode)
  }, [municipalities, selected, municipalityProvince, filter, onProvinceChange])

  const backToProvinces = () => {
    returningFromMunicipalities.current = true
    if (municipalityProvince) selectMunicipalityProvince(municipalityProvince.istatCode)
    onLevelChange(false)
  }

  const selectMunicipalityProvince = (code: string) => {
    if (filter && provinces.find(({ istatCode }) => istatCode === code)?.type !== filter) setFilter('')
    onProvinceChange(code)
  }

  return (
    <>
    <div className="map-province-head">
      <button className="button" type="button" ref={back} onClick={municipalities ? backToProvinces : onBack}>
        <span aria-hidden="true">←</span> {municipalities ? 'Torna alle province' : 'Torna alle regioni'}
      </button>
      {(!municipalities || !municipalityProvince) && <div>
        <h3>{region.name}</h3>
        {map && <span className="meta" aria-live="polite">{visible.length} {visible.length === 1 ? 'provincia' : 'province'}</span>}
      </div>}
      <div className="map-territory-select">
        <span className="map-caption" id={regionLabelId}>Regione</span>
        <Select labelId={regionLabelId} value={region.istatCode} options={regionOptions} onChange={(code) => {
          const next = regions.find(({ istatCode }) => istatCode === code)
          if (!next || next === region) return
          setLoaded(undefined)
          setHoveredCode(null)
          setFilter('')
          onRegionChange(next)
        }} />
      </div>
      {municipalities && <div className="map-territory-select">
        <span className="map-caption" id={provinceLabelId}>Provincia</span>
        <Select labelId={provinceLabelId} value={municipalityProvince?.istatCode ?? ''}
          options={provinces.map(({ istatCode, name }) => ({ value: istatCode, label: name }))}
          onChange={selectMunicipalityProvince} />
      </div>}
      {!municipalities && canFilter && <div className="map-pills" role="group" aria-label="Tipo di provincia">
        {provinceTypes.map(([type, label]) => (
          <button className="button" type="button" key={type} aria-pressed={filter === type} onClick={() => {
            setFilter(type)
            setHoveredCode(null)
            if (type && selected?.type !== type) onProvinceChange(null)
          }}>{label}</button>
        ))}
      </div>}
    </div>
    {municipalities && municipalityProvince ? (
      <ExplorerErrorBoundary key={municipalityProvince.istatCode} load={() => import('./MunicipalityExplorer')}
        explorerProps={{ region, province: municipalityProvince, onFeedback, onBack: backToProvinces }}
        title={municipalityProvince.name} backLabel="Torna alle province"
        loadingLabel="Caricamento comuni…" viewBox={municipalityProvince.viewBox} showHeader={false} />
    ) : <div className="map-layout">
      <div className="map-canvas dots">
        <p className="map-label" aria-live="polite">
          {map ? (hovered ?? selected)?.name ?? (provinces.length ? `Seleziona una provincia: ${region.name}` : 'Nessuna provincia disponibile')
            : failed ? 'Impossibile caricare le province' : 'Caricamento province…'}
        </p>
        {map && provinces.length > 0 ? (
          <svg className="map" viewBox={map.viewBox} role="group" aria-label={`Province: ${region.name}`}>
            {provinces.map((province) => visible.includes(province) ? (
              <path key={province.id} d={province.path} role="button" tabIndex={tabStop === province.id ? 0 : -1} aria-label={province.name}
                aria-pressed={selected === province} className={selected === province ? 'italy-region is-selected' : 'italy-region'}
                onClick={() => {
                  setActive(province.id)
                  onProvinceChange(province.istatCode)
                }}
                onKeyDown={(event) => {
                  moveFocus(event)
                  if (event.key !== 'Enter' && event.key !== ' ') return
                  event.preventDefault()
                  onProvinceChange(province.istatCode)
                }}
                onMouseEnter={() => setHoveredCode(province.istatCode)} onMouseLeave={() => setHoveredCode(null)}
                onFocus={() => {
                  setActive(province.id)
                  setHoveredCode(province.istatCode)
                }} onBlur={() => setHoveredCode(null)} />
            ) : <path key={province.id} d={province.path} className="italy-region is-dimmed province-context" aria-hidden="true" />)}
          </svg>
        ) : <svg className="map" viewBox={viewBox} aria-hidden="true" />}
      </div>
      <aside className="map-side">
        <section className="panel" aria-label="Provincia selezionata">
          {selected && svg ? (
            <>
              <Svg key={selected.id} svg={svg} className="region-shape" />
              <h3>{selected.name}</h3>
              <p className="meta">{selected.type} · {selected.abbreviation} · ISTAT {selected.istatCode}</p>
              <MapVariantToggle value={variant} onChange={setVariant} />
              <MapSvgActions key={`${selected.id}:${variant}`} label="provincia" svg={svg}
                component={componentName(selected.id, 'Map')} filename={`${selected.id}${variant === 'small' ? '-small' : ''}.svg`} onFeedback={onFeedback} />
              <div className="actions">
                <button type="button" className="button primary map-drill" ref={municipalityTrigger}
                  aria-label={`Esplora comuni: ${selected.name}`} onClick={() => {
                    setHoveredCode(null)
                    onLevelChange(true)
                  }}>Esplora comuni <span aria-hidden="true">→</span></button>
              </div>
            </>
          ) : failed ? (
            <button type="button" className="button" onClick={() => {
              setLoaded(undefined)
              setAttempt((n) => n + 1)
            }}>Riprova</button>
          ) : !municipalities && (!map || provinces.length > 0) ? (
            <p className="meta">Seleziona una provincia sulla mappa o nell’elenco per copiare il suo SVG.</p>
          ) : null}
        </section>
        {visible.length > 0 && (
          <ul className="region-list" aria-label={`Elenco province: ${region.name}`}>
            {visible.map((province) => (
              <li key={province.id}>
                <button type="button" className={selected === province ? 'is-selected' : undefined}
                  aria-pressed={selected === province} onClick={() => onProvinceChange(province.istatCode)}>{province.name}</button>
              </li>
            ))}
          </ul>
        )}
        <p className="notice">Confini: <a href={provinceSource}>ISTAT ProvCM, 1 gennaio 2026</a>, <a href={provinceLicense}>CC BY 4.0</a>.</p>
      </aside>
    </div>}
    </>
  )
}
