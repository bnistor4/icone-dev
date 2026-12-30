import { viewBox, type Region } from '@italia-svg/maps'
import { loadProvinces, provinceLicense, provinceSource, provinceSvg, type Province, type ProvinceMap } from '@italia-svg/maps/provinces'
import { useMapRovingFocus } from '@italia-svg/maps/react'
import { lazy, Suspense, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { componentName, svgToJsx } from '../lib/jsx'
import { CopyButton } from './CopyButton'
import { Svg } from './Svg'

interface Props {
  region: Region
  onBack: () => void
  onFeedback: (message: string) => void
}

const provinceTypes = [['', 'Tutte'], ['Provincia', 'Province'], ['Città metropolitana', 'Città metropolitane']] as const
type ProvinceType = (typeof provinceTypes)[number][0]
const MunicipalityExplorer = lazy(() => import('./MunicipalityExplorer'))

export default function ProvinceExplorer({ region, onBack, onFeedback }: Props) {
  const [map, setMap] = useState<ProvinceMap | null>(null)
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [selected, setSelected] = useState<Province | null>(null)
  const [hovered, setHovered] = useState<Province | null>(null)
  const [filter, setFilter] = useState<ProvinceType>('')
  const [showMunicipalities, setShowMunicipalities] = useState(false)
  const back = useRef<HTMLButtonElement>(null)
  const municipalityTrigger = useRef<HTMLButtonElement>(null)
  const returningFromMunicipalities = useRef(false)
  const provinces = map?.provinces ?? []
  const visible = filter ? provinces.filter((province) => province.type === filter) : provinces
  const canFilter = provinceTypes.slice(1).every(([type]) => provinces.some((province) => province.type === type))
  const { tabStop, setActive, moveFocus } = useMapRovingFocus(visible.map(({ id }) => id), selected?.id)

  useEffect(() => {
    back.current?.focus()
  }, [])

  useLayoutEffect(() => {
    if (showMunicipalities || !returningFromMunicipalities.current) return
    returningFromMunicipalities.current = false
    municipalityTrigger.current?.focus()
  }, [showMunicipalities])

  useEffect(() => {
    let active = true
    void loadProvinces(region.istatCode).then((result) => {
      if (!active) return
      if (result) setMap(result)
      else setFailed(true)
    }, () => {
      if (active) setFailed(true)
    })
    return () => { active = false }
  }, [region.istatCode, attempt])

  const backToProvinces = () => {
    returningFromMunicipalities.current = true
    setShowMunicipalities(false)
  }

  if (showMunicipalities && selected) {
    return (
      <Suspense fallback={
        <>
          <div className="map-province-head">
            <button className="button" type="button" onClick={backToProvinces}>
              <span aria-hidden="true">←</span> Torna alle province
            </button>
            <h3>{selected.name}</h3>
          </div>
          <div className="map-layout">
            <div className="map-canvas dots">
              <p className="map-label" role="status">Caricamento comuni…</p>
              <svg className="map" viewBox={selected.viewBox} aria-hidden="true" />
            </div>
          </div>
        </>
      }>
        <MunicipalityExplorer region={region} province={selected} onFeedback={onFeedback} onBack={backToProvinces} />
      </Suspense>
    )
  }

  return (
    <>
    <div className="map-province-head">
      <button className="button" type="button" ref={back} onClick={onBack}>
        <span aria-hidden="true">←</span> Torna alle regioni
      </button>
      <div>
        <h3>{region.name}</h3>
        {map && <span className="meta" aria-live="polite">{visible.length} {visible.length === 1 ? 'provincia' : 'province'}</span>}
      </div>
      {canFilter && <div className="map-pills" role="group" aria-label="Tipo di provincia">
        {provinceTypes.map(([type, label]) => (
          <button className="button" type="button" key={type} aria-pressed={filter === type} onClick={() => {
            setFilter(type)
            setHovered(null)
            if (type && selected?.type !== type) setSelected(null)
          }}>{label}</button>
        ))}
      </div>}
    </div>
    <div className="map-layout">
      <div className="map-canvas dots">
        <p className="map-label" aria-live="polite">
          {map ? (hovered ?? selected)?.name ?? `Seleziona una provincia: ${region.name}`
            : failed ? 'Impossibile caricare le province' : 'Caricamento province…'}
        </p>
        {map ? (
          <svg className="map" viewBox={map.viewBox} role="group" aria-label={`Province: ${region.name}`}>
            {provinces.map((province) => visible.includes(province) ? (
              <path key={province.id} d={province.path} role="button" tabIndex={tabStop === province.id ? 0 : -1} aria-label={province.name}
                aria-pressed={selected === province} className={selected === province ? 'italy-region is-selected' : 'italy-region'}
                onClick={() => {
                  setActive(province.id)
                  setSelected(province)
                }}
                onKeyDown={(event) => {
                  moveFocus(event)
                  if (event.key !== 'Enter' && event.key !== ' ') return
                  event.preventDefault()
                  setSelected(province)
                }}
                onMouseEnter={() => setHovered(province)} onMouseLeave={() => setHovered(null)}
                onFocus={() => {
                  setActive(province.id)
                  setHovered(province)
                }} onBlur={() => setHovered(null)} />
            ) : <path key={province.id} d={province.path} className="italy-region is-dimmed province-context" aria-hidden="true" />)}
          </svg>
        ) : <svg className="map" viewBox={viewBox} aria-hidden="true" />}
      </div>
      <aside className="map-side">
        <section className="panel" aria-label="Provincia selezionata">
          {selected ? (
            <>
              <Svg key={selected.id} svg={provinceSvg(selected)} className="region-shape" />
              <h3>{selected.name}</h3>
              <p className="meta">{selected.type} · {selected.abbreviation} · ISTAT {selected.istatCode}</p>
              <div className="actions">
                <CopyButton key={`${selected.id}-svg`} label="SVG provincia" text={() => provinceSvg(selected)} onFeedback={onFeedback} />
                <CopyButton key={`${selected.id}-jsx`} label="JSX provincia"
                  text={() => svgToJsx(provinceSvg(selected), componentName(selected.id, 'Map'))} onFeedback={onFeedback} />
              </div>
              <div className="actions">
                <button type="button" className="button primary map-drill" ref={municipalityTrigger}
                  aria-label={`Esplora comuni: ${selected.name}`} onClick={() => {
                    setHovered(null)
                    setShowMunicipalities(true)
                  }}>Esplora comuni <span aria-hidden="true">→</span></button>
              </div>
            </>
          ) : failed ? (
            <button type="button" className="button" onClick={() => {
              setFailed(false)
              setAttempt((n) => n + 1)
            }}>Riprova</button>
          ) : (
            <p className="meta">Seleziona una provincia sulla mappa o nell’elenco per copiare il suo SVG.</p>
          )}
        </section>
        {map && (
          <ul className="region-list" aria-label={`Elenco province: ${region.name}`}>
            {visible.map((province) => (
              <li key={province.id}>
                <button type="button" className={selected === province ? 'is-selected' : undefined}
                  aria-pressed={selected === province} onClick={() => setSelected(province)}>{province.name}</button>
              </li>
            ))}
          </ul>
        )}
        <p className="notice">Confini: <a href={provinceSource}>ISTAT ProvCM, 1 gennaio 2026</a>, <a href={provinceLicense}>CC BY 4.0</a>.</p>
      </aside>
    </div>
    </>
  )
}
