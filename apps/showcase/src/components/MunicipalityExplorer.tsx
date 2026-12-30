import type { Region } from '@italia-svg/maps'
import { loadProvinceMunicipalities, municipalityLicense, municipalitySource, municipalitySvg, type Municipality, type ProvinceMunicipalities } from '@italia-svg/maps/municipalities'
import type { Province } from '@italia-svg/maps/provinces'
import { useMapRovingFocus } from '@italia-svg/maps/react'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { downloadBlob, svgBlob } from '../lib/download'
import { componentName, svgToJsx } from '../lib/jsx'
import { normalize } from '../lib/search'
import { CopyButton } from './CopyButton'
import { Svg } from './Svg'

interface Props {
  region: Region
  province: Province
  onBack: () => void
  onFeedback: (message: string) => void
}

const matchesMunicipality = (municipality: Municipality, needle: string) =>
  normalize(municipality.name).includes(needle) || municipality.istatCode.includes(needle)

export default function MunicipalityExplorer({ region, province, onBack, onFeedback }: Props) {
  const [map, setMap] = useState<ProvinceMunicipalities | null>(null)
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [query, setQuery] = useState('')
  const [selected, setSelected] = useState<Municipality | null>(null)
  const [hovered, setHovered] = useState<Municipality | null>(null)
  const back = useRef<HTMLButtonElement>(null)
  const municipalities = map?.municipalities ?? []
  const needle = normalize(query)
  const visible = needle ? municipalities.filter((municipality) => matchesMunicipality(municipality, needle)) : municipalities
  const visibleIds = visible.map(({ id }) => id)
  const visibleSet = new Set(visibleIds)
  const { tabStop, setActive, moveFocus } = useMapRovingFocus(visibleIds, selected?.id)
  const svg = selected ? municipalitySvg(selected) : ''

  useLayoutEffect(() => { back.current?.focus() }, [])

  useEffect(() => {
    let active = true
    void loadProvinceMunicipalities(region.istatCode, province.istatCode).then((result) => {
      if (!active) return
      if (result) setMap(result)
      else setFailed(true)
    }, () => {
      if (active) setFailed(true)
    })
    return () => { active = false }
  }, [region.istatCode, province.istatCode, attempt])

  return (
    <>
      <div className="map-province-head">
        <button className="button" type="button" ref={back} onClick={onBack}>
          <span aria-hidden="true">←</span> Torna alle province
        </button>
        <div>
          <h3>{province.name}</h3>
          <div className="meta">{region.name}<span aria-live="polite">{map && (
            ' · ' + (visible.length === municipalities.length
              ? `${municipalities.length} comuni`
              : `${visible.length} di ${municipalities.length} comuni`)
          )}</span></div>
        </div>
        <div className="search-wrap municipality-search">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" />
          </svg>
          <input type="search" className="search" placeholder="Cerca comune…" aria-label="Cerca comune" value={query}
            onChange={(event) => {
              const next = event.target.value
              setQuery(next)
              setHovered(null)
              if (selected && !matchesMunicipality(selected, normalize(next))) setSelected(null)
            }} />
        </div>
      </div>
      <div className="map-layout municipality-layout">
        <div className="map-canvas dots">
          <p className="map-label" aria-live="polite">
            {map ? (hovered ?? selected)?.name ?? `Seleziona un comune: ${province.name}`
              : failed ? 'Impossibile caricare i comuni' : 'Caricamento comuni…'}
          </p>
          {map ? (
            <svg className="map" viewBox={map.viewBox} role="group" aria-label={`Comuni: ${province.name}`}>
              {municipalities.map((municipality) => visibleSet.has(municipality.id) ? (
                <path key={municipality.id} d={municipality.path} role="button" tabIndex={tabStop === municipality.id ? 0 : -1}
                  aria-label={municipality.name} aria-pressed={selected === municipality}
                  className={selected === municipality ? 'italy-region is-selected' : 'italy-region'}
                  onClick={() => {
                    setActive(municipality.id)
                    setSelected(municipality)
                  }}
                  onKeyDown={(event) => {
                    moveFocus(event)
                    if (event.key !== 'Enter' && event.key !== ' ') return
                    event.preventDefault()
                    setSelected(municipality)
                  }}
                  onMouseEnter={() => setHovered(municipality)} onMouseLeave={() => setHovered(null)}
                  onFocus={() => {
                    setActive(municipality.id)
                    setHovered(municipality)
                  }} onBlur={() => setHovered(null)} />
              ) : <path key={municipality.id} d={municipality.path} className="italy-region is-dimmed province-context" aria-hidden="true" />)}
            </svg>
          ) : <svg className="map" viewBox={province.viewBox} aria-hidden="true" />}
        </div>
        <aside className="map-side">
          <section className="panel" aria-label="Comune selezionato">
            {selected ? (
              <>
                <div className="map-detail-head">
                  <Svg key={selected.id} svg={svg} className="region-shape" />
                  <div>
                    <h3>{selected.name}</h3>
                    <p className="meta">{province.name} ({province.abbreviation}) · ISTAT {selected.istatCode}</p>
                  </div>
                </div>
                <div className="actions" key={selected.id}>
                  <CopyButton label="SVG comune" text={svg} onFeedback={onFeedback} />
                  <CopyButton label="JSX comune" text={() => svgToJsx(svg, componentName(selected.id, 'Map'))} onFeedback={onFeedback} />
                  <button type="button" className="button" onClick={() => {
                    try {
                      downloadBlob(svgBlob(svg), `${selected.id}.svg`)
                    } catch {
                      onFeedback('Impossibile scaricare il comune')
                    }
                  }}>Scarica SVG</button>
                </div>
              </>
            ) : failed ? (
              <button type="button" className="button" onClick={() => {
                setFailed(false)
                setAttempt((n) => n + 1)
              }}>Riprova</button>
            ) : (
              <p className="meta">{map && !visible.length
                ? 'Nessun comune corrisponde alla ricerca.'
                : 'Seleziona un comune sulla mappa o nell’elenco per esportarlo.'}</p>
            )}
          </section>
          {!!visible.length && (
            <ul className="region-list municipality-list" aria-label={`Elenco comuni: ${province.name}`}>
              {visible.map((municipality) => (
                <li key={municipality.id}>
                  <button type="button" className={selected === municipality ? 'is-selected' : undefined}
                    aria-pressed={selected === municipality} onClick={() => setSelected(municipality)}>{municipality.name}</button>
                </li>
              ))}
            </ul>
          )}
          <p className="notice">Confini: <a href={municipalitySource}>ISTAT Com, 1 gennaio 2026</a>, <a href={municipalityLicense}>CC BY 4.0</a>.</p>
        </aside>
      </div>
    </>
  )
}
