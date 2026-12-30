# @italia-svg/maps

Italy, its 20 regions, 110 province-level units, 7,896 municipalities, and 17 islands and archipelagos as SVG, with ISTAT codes, capitals and the five ISTAT geographical divisions (*ripartizioni*). The code is [MIT](./LICENSE); ISTAT geometry and territorial data are CC BY 4.0. Keep the attribution in [NOTICE.md](./NOTICE.md) when redistributing the maps or data.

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

Detailed exports use a white presentation stroke as a fallback for standalone renderers. Set `--italia-svg-map-stroke` on an inline map or an ancestor to theme its borders in browsers, or pass a `stroke` option explicitly. When inlining multiple maps, pass a distinct `idPrefix` (e.g. `italySvg({ idPrefix: 'preview' })`); use `data-iso` to select regions independently of their path IDs.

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
- Capital `latitude` and `longitude` are WGS84 decimal degrees for the main inhabited locality, not the municipality centroid, a civic building, or an SVG position. Trento is the capital of Trentino-Alto Adige/Südtirol; Bolzano is the capital of its autonomous province, not a second regional capital.
- `macroAreaSvg` renders only the selected division's region paths and crops the view box to their bounds. Like `italySvg` and `regionSvg`, it supports fill and stroke options, preserves ISO path IDs, and includes the two-digit ISTAT region code as `data-istat-code`. The existing standalone national and regional SVG files are still available through `@italia-svg/maps/svg/*`.

### Small-size silhouettes

Use `variant: 'small'` (typed by `MapVariantOptions`) for standalone maps at icon sizes, especially 16px. The silhouettes sit in a square view box with optical padding.

```ts
import { getRegion, italySvg, macroAreaSvg, regionSvg } from '@italia-svg/maps'

const italy = italySvg({ variant: 'small' })
const liguria = regionSvg(getRegion('liguria')!, { variant: 'small' })
const islands = macroAreaSvg('isole', { variant: 'small', fill: 'currentColor' })
```

- Italy, all 20 regions, and all five divisions have a small variant. Detailed geometry is the default (`variant: 'detailed'`) and remains the only variant for the interactive React map. Use `regionGeometry(region, variant)` for the matching path and view box. A custom region without a matching ISO code keeps its own geometry.
- Small maps depict the main landmass with rounded outlines, thicker narrow sections and compact proportions. Shapes and relative positions are intentionally exaggerated: Sud has a redrawn boot silhouette, and Isole places enlarged Sicily and Sardinia side by side. Use the detailed maps when geographical proportions or minor islands matter.
- Small national and division maps have no internal borders. They support a single `fill` and an optional `stroke`; use the detailed version for per-region `fills` or choropleths.
- Small SVGs default to `currentColor` with no stroke on light or dark backgrounds. Standalone files are available at `@italia-svg/maps/svg/small/italy.svg`, `@italia-svg/maps/svg/small/regions/<slug>.svg` and `@italia-svg/maps/svg/small/macro-areas/<id>.svg`.
- To regenerate the maps, run `npm run sync:maps` from the repository root.

## Provinces and metropolitan cities

The 1 January 2026 ISTAT ProvCM edition includes 110 province-level units after the Sardinian reform. It includes metropolitan cities and equivalent statistical units as well as provinces.

```ts
import { getProvince, loadProvinces, provinceSvg } from '@italia-svg/maps/provinces'

const metadata = getProvince('Verbania')! // Verbano-Cusio-Ossola
const map = await loadProvinces(metadata.regionCode)
const province = map?.provinces.find(({ istatCode }) => istatCode === metadata.istatCode)
if (province) console.log(provinceSvg(province, { variant: 'small' }))
```

`loadProvinces` takes a two-digit ISTAT region code and loads only that region's province geometry. It returns `undefined` for an unknown code. Use the result's `viewBox` to draw its province paths together, or use `provinceSvg` for a cropped single-province SVG. The three-digit province codes are from ISTAT's `COD_PROV` field, including for metropolitan cities.

`provinceMetadata` lists names, slugs, abbreviations, types, codes, capitals and aliases for all 110 units without loading detailed geometry. `getProvince` accepts any of those identifiers, including a capital or alias, and ignores case and accents.

Standalone files are available at `@italia-svg/maps/svg/provinces/<code>.svg` and `@italia-svg/maps/svg/small/provinces/<code>.svg`, e.g. `@italia-svg/maps/svg/provinces/058.svg` for Roma.

Style the React map through the `italy-region`, `is-selected` and `is-dimmed` classes.

## Islands and archipelagos

```ts
import { getIsland, islandSvg } from '@italia-svg/maps/islands'

const pelagie = getIsland('Lampedusa')!
const svg = islandSvg(pelagie, { variant: 'small' })
```

`islands` contains both variants and `islandMetadata` lists the same entries without geometry.
`getIsland` matches an ID, slug, name or alias, ignoring case and accents. A member with a
standalone map (e.g. Ischia) takes precedence over the archipelago when looked up by name.
For maps spanning multiple provinces (Arcipelago Toscano), `provinceCode` identifies the
main landmass and `provinceCodes` lists all included provinces.

Standalone files are available at `@italia-svg/maps/svg/islands/<slug>.svg` and `@italia-svg/maps/svg/small/islands/<slug>.svg`.

## Municipalities

Municipality boundaries cover 7,896 comuni from the generalized ISTAT Com edition of 1 January 2026, licensed CC BY 4.0. Geometry is simplified and loaded only when requested, one region at a time.

```ts
import { loadProvinceMunicipalities, municipalitySvg } from '@italia-svg/maps/municipalities'

const province = await loadProvinceMunicipalities('12', '058')
const roma = province?.municipalities.find(({ istatCode }) => istatCode === '058091')
if (roma) console.log(municipalitySvg(roma))
```

`loadMunicipalities(regionCode)` gives you all province groups for a two-digit ISTAT region code; `loadProvinceMunicipalities(regionCode, provinceCode)` selects one group from that same regional module. Both return `undefined` for unknown codes or a province outside the given region. Province codes are three-digit `COD_PROV` values and municipality codes are six-digit `PRO_COM_T` values.

Use the province group's `viewBox` to draw its municipality paths together. For a single municipality, `municipalitySvg` crops the SVG to its own view box and includes the ISTAT attribution. Individual municipality SVG files are not shipped.
