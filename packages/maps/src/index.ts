import { regionData, viewBox } from './data.js'
import { renderMapSvg as render, type MapVariantOptions } from './render.js'
import { smallItalyData, smallMacroAreaData, smallRegionData } from './small-data.js'
import { macroAreaData, territoryByRegionCode, type MacroAreaId, type RegionalCapital } from './territory.js'

export { viewBox }
export type { SvgOptions, MapVariantOptions } from './render.js'
export type { MacroAreaId, RegionalCapital } from './territory.js'

export interface Region {
  /** ISO 3166-2 code, e.g. `IT-25` */
  readonly id: string
  /** ISTAT region code, e.g. `03` */
  readonly istatCode: string
  readonly name: string
  readonly slug: string
  /** Bounding box of this region within the national map */
  readonly viewBox: string
  /** SVG path data in the national map's coordinates */
  readonly path: string
}

export interface RegionMetadata extends Omit<Region, 'path' | 'viewBox'> {
  readonly macroArea: MacroAreaId
  readonly capital: RegionalCapital
}

export interface EnrichedRegion extends Region, RegionMetadata {}

export const regions: readonly EnrichedRegion[] = regionData.map((region) => ({
  ...region,
  ...territoryByRegionCode[region.istatCode],
}))

/** Regional catalogue without SVG geometry */
export const regionMetadata: readonly RegionMetadata[] = regions.map(
  ({ id, istatCode, name, slug, macroArea, capital }) => ({ id, istatCode, name, slug, macroArea, capital }),
)

/** Looks a region up by ISO code, ISTAT code, slug or name */
export const getRegion = (key: string): EnrichedRegion | undefined => {
  const k = key.toLowerCase()
  return regions.find((r) => [r.id, r.istatCode, r.slug, r.name].some((v) => v.toLowerCase() === k))
}

export interface MacroArea {
  readonly id: MacroAreaId
  /** One-digit ISTAT geographical division code */
  readonly istatCode: string
  readonly name: string
  /** Member ISTAT region codes in ascending order */
  readonly regionCodes: readonly string[]
}

export const macroAreas: readonly MacroArea[] = macroAreaData.map((area) => ({
  ...area,
  regionCodes: regions.filter((region) => region.macroArea === area.id).map((region) => region.istatCode),
}))

/** Looks a macro-area up by slug, ISTAT code or name */
export const getMacroArea = (key: string): MacroArea | undefined => {
  const k = key.toLowerCase()
  return macroAreas.find((area) => [area.id, area.istatCode, area.name].some((v) => v.toLowerCase() === k))
}

type Geometry = Pick<Region, 'viewBox' | 'path'>

const smallRegionsById = new Map<string, Geometry>(Object.entries(smallRegionData))

/** Returns the view box and path for a region's requested variant */
export const regionGeometry = (region: Region, variant?: MapVariantOptions['variant']): Geometry => {
  const geometry = variant === 'small' ? smallRegionsById.get(region.id) : undefined
  return geometry ?? { viewBox: region.viewBox, path: region.path }
}

/** Static SVG of the whole country */
export const italySvg = (options: MapVariantOptions = {}): string => {
  if (options.variant === 'small') {
    const { viewBox, path } = smallItalyData
    const { fill, stroke, idPrefix } = options
    return render(viewBox, 'Italia', [{ id: 'italy', name: 'Italia', path }], { fill, stroke, idPrefix }, true)
  }
  return render(viewBox, 'Mappa delle regioni italiane', regions, options)
}

/** Static SVG of a single region, cropped to its bounding box */
export const regionSvg = (region: Region, options: MapVariantOptions = {}): string => {
  const { viewBox, path } = regionGeometry(region, options.variant)
  return render(viewBox, region.name, [{ ...region, path }], options, options.variant === 'small' && smallRegionsById.has(region.id))
}

/** Static SVG of a macro-area, cropped to the bounds of its member regions */
export const macroAreaSvg = (id: MacroAreaId, options: MapVariantOptions = {}): string => {
  const area = macroAreas.find((area) => area.id === id)!
  if (options.variant === 'small') {
    const { viewBox, path } = smallMacroAreaData[id]
    const { fill, stroke, idPrefix } = options
    return render(viewBox, area.name, [{ ...area, path }], { fill, stroke, idPrefix }, true)
  }

  const members = regions.filter((region) => region.macroArea === id)
  const boxes = members.map((region) => region.viewBox.split(' ').map(Number))
  const left = Math.min(...boxes.map(([x]) => x))
  const top = Math.min(...boxes.map(([, y]) => y))
  const right = Math.max(...boxes.map(([x, , width]) => x + width))
  const bottom = Math.max(...boxes.map(([, y, , height]) => y + height))
  const box = [left, top, right - left, bottom - top].map((n) => Math.round(n * 10) / 10).join(' ')
  return render(box, area.name, members, options)
}
