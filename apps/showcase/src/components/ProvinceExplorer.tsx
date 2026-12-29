import { viewBox, type Region } from '@italia-svg/maps'
import { loadProvinces, provinceLicense, provinceSource, provinceSvg, type Province, type ProvinceMap } from '@italia-svg/maps/provinces'
import { useEffect, useState } from 'react'
import { componentName, svgToJsx } from '../lib/jsx'
import { CopyButton } from './CopyButton'
import { Svg } from './Svg'

interface Props {
  region: Region
  onFeedback: (message: string) => void
}

export function ProvinceExplorer({ region, onFeedback }: Props) {
  const [map, setMap] = useState<ProvinceMap | null>(null)
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [selected, setSelected] = useState<Province | null>(null)
  const [hovered, setHovered] = useState<Province | null>(null)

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

  return (
    <div className="map-layout">
      <div className="map-canvas dots">
        <p className="map-label" aria-live="polite">
          {map ? (hovered ?? selected)?.name ?? `Seleziona una provincia: ${region.name}`
            : failed ? 'Impossibile caricare le province' : 'Caricamento province…'}
        </p>
        {map ? (
          <svg className="map" viewBox={map.viewBox} role="group" aria-label={`Province: ${region.name}`}>
            {map.provinces.map((province) => (
              <path key={province.id} d={province.path} role="button" tabIndex={0} aria-label={province.name}
                aria-pressed={selected === province} className={selected === province ? 'italy-region is-selected' : 'italy-region'}
                onClick={() => setSelected(province)}
                onKeyDown={(event) => {
                  if (event.key !== 'Enter' && event.key !== ' ') return
                  event.preventDefault()
                  setSelected(province)
                }}
                onMouseEnter={() => setHovered(province)} onMouseLeave={() => setHovered(null)}
                onFocus={() => setHovered(province)} onBlur={() => setHovered(null)} />
            ))}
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
            {map.provinces.map((province) => (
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
  )
}
