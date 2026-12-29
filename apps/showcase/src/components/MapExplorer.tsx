import { italySvg, regions, regionSvg, type Region } from '@italia-svg/maps'
import { ItalyMap } from '@italia-svg/maps/react'
import { useState } from 'react'
import { componentName, svgToJsx } from '../lib/jsx'
import { CopyButton } from './CopyButton'
import { Svg } from './Svg'

export function MapExplorer({ matching, onFeedback }: { matching: readonly Region[]; onFeedback: (message: string) => void }) {
  const [selected, setSelected] = useState<Region | null>(null)
  const [hovered, setHovered] = useState<Region | null>(null)
  const filtered = matching.length < regions.length
  const full = italySvg()

  return (
    <div className="map-layout">
      <div className="map-canvas dots">
        <p className="map-label" aria-live="polite">
          {(hovered ?? selected)?.name ?? 'Passa sopra o seleziona una regione'}
        </p>
        <ItalyMap
          className="map"
          selected={selected?.id}
          highlighted={filtered ? matching.map((r) => r.id) : undefined}
          onSelect={setSelected}
          onHover={setHovered}
        />
      </div>
      <aside className="map-side">
        <section className="panel" aria-label="Regione selezionata">
          {selected ? (
            <>
              <Svg svg={regionSvg(selected)} className="region-shape" />
              <h3>{selected.name}</h3>
              <p className="meta">
                ISO {selected.id} · ISTAT {selected.istatCode}
              </p>
              <div className="actions">
                <CopyButton label="SVG regione" text={regionSvg(selected)} onFeedback={onFeedback} />
                <CopyButton
                  label="JSX regione"
                  text={svgToJsx(regionSvg(selected), componentName(selected.slug, 'Map'))}
                  onFeedback={onFeedback}
                />
              </div>
            </>
          ) : (
            <p className="meta">Clicca sulla mappa o sull’elenco per copiare una singola regione.</p>
          )}
          <div className="actions">
            <CopyButton label="SVG Italia" text={full} onFeedback={onFeedback} />
            <CopyButton label="JSX Italia" text={svgToJsx(full, 'ItalyRegionsMap')} onFeedback={onFeedback} />
          </div>
        </section>
        <ul className="region-list">
          {matching.map((region) => (
            <li key={region.id}>
              <button
                type="button"
                className={selected?.id === region.id ? 'is-selected' : ''}
                onClick={() => setSelected(region)}
              >
                {region.name}
              </button>
            </li>
          ))}
        </ul>
        <p className="notice">Confini: ISTAT via openpolis/geojson-italy, CC BY 4.0.</p>
      </aside>
    </div>
  )
}
