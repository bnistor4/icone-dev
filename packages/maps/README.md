# @italia-svg/maps

The 20 Italian regions as SVG, with ISTAT codes, regional capitals and the five ISTAT geographical divisions (*ripartizioni*). The code is [MIT](./LICENSE); ISTAT geometry and territorial data are CC BY 4.0. Keep the attribution in [NOTICE.md](./NOTICE.md) when redistributing the maps or data.

```sh
npm install @italia-svg/maps
```

The React entry point requires React 18 or newer:

```tsx
import { ItalyMap } from '@italia-svg/maps/react'

<ItalyMap selected={id} onSelect={(region) => setId(region.id)} />
```

Without React:

```ts
import { italySvg, getRegion, regionSvg } from '@italia-svg/maps'
element.innerHTML = italySvg({ fills: { 'IT-25': '#007a3d' } })
regionSvg(getRegion('toscana')!)
```

### Territorial metadata and macro-area SVGs

```ts
import { getMacroArea, getRegion, macroAreaSvg } from '@italia-svg/maps'

const lazio = getRegion('12')
lazio?.macroArea             // 'centro'
lazio?.capital.name          // 'Roma'
lazio?.capital.istatCode     // '058091' (municipality, not region)

const islands = getMacroArea('Isole')!
islands.istatCode            // '5' (geographical division)
islands.regionCodes          // ['19', '20'] (Sicilia, Sardegna)
const svg = macroAreaSvg(islands.id, { fills: { 'IT-82': '#007a3d' } })
```

- `macroAreas` lists Nord-Ovest, Nord-Est, Centro, Sud and Isole. Look up a division by slug, name or ISTAT division code with `getMacroArea` (case-insensitive).
- `regions` and `getRegion` include geometry and metadata; use `regionMetadata` for records without paths or view boxes. The exported types are `EnrichedRegion`, `RegionMetadata`, `MacroArea`, `MacroAreaId`, and `RegionalCapital`.
- Capital `latitude` and `longitude` are WGS84 decimal degrees for the main inhabited locality, not the municipality centroid, a civic building, or an SVG position. Trento is the capital of Trentino-Alto Adige/Südtirol; Bolzano is the capital of its autonomous province, not a second regional capital. The package does not model provinces.
- `macroAreaSvg` renders only the selected division's region paths and crops the view box to their bounds. Like `italySvg` and `regionSvg`, it supports fill and stroke options, preserves ISO path IDs, and includes the two-digit ISTAT region code as `data-istat-code`. The existing standalone national and regional SVG files are still available through `@italia-svg/maps/svg/*`.

Style the React map through the `italy-region`, `is-selected` and `is-dimmed` classes.
