import type { MapVariantOptions } from '@italia-svg/maps'

export type MapVariant = NonNullable<MapVariantOptions['variant']>
const variants = [['detailed', 'Dettagliata'], ['small', 'Silhouette piccola']] as const

export function MapVariantToggle({ value, onChange }: { value: MapVariant; onChange: (value: MapVariant) => void }) {
  return (
    <div className="map-variant">
      <span className="map-caption">Variante mappa</span>
      <div className="map-segment" role="group" aria-label="Variante mappa">
        {variants.map(([variant, label]) => (
          <button className="button" type="button" key={variant} aria-pressed={value === variant}
            onClick={() => onChange(variant)}>{label}</button>
        ))}
      </div>
    </div>
  )
}
