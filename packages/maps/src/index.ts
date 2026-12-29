import { regionData, viewBox } from './data.js'
import { macroAreaData, territoryByRegionCode, type MacroAreaId, type RegionalCapital } from './territory.js'

export { viewBox }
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

export interface SvgOptions {
  fill?: string
  stroke?: string
  /** Per-region fill, e.g. for choropleth maps */
  fills?: Readonly<Record<string, string>>
}

const escape = (value: string) =>
  value.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

const render = (box: string, list: readonly Region[], { fill = 'currentColor', stroke = '#fff', fills }: SvgOptions) => {
  const paths = list.map((r) => {
    const own = fills?.[r.id]
    const attr = own ? ` fill="${escape(own)}"` : ''
    return `<path id="${escape(r.id)}" data-name="${escape(r.name)}" data-istat-code="${escape(r.istatCode)}"${attr} d="${escape(r.path)}"/>`
  })
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${escape(box)}" fill="${escape(fill)}" stroke="${escape(stroke)}" stroke-width="1" stroke-linejoin="round">${paths.join('')}</svg>`
}

/** Static SVG of the whole country */
export const italySvg = (options: SvgOptions = {}): string => render(viewBox, regions, options)

/** Static SVG of a single region, cropped to its bounding box */
export const regionSvg = (region: Region, options: SvgOptions = {}): string =>
  render(region.viewBox, [region], options)

/** Static SVG of a macro-area, cropped to the bounds of its member regions */
export const macroAreaSvg = (id: MacroAreaId, options: SvgOptions = {}): string => {
  const members = regions.filter((region) => region.macroArea === id)
  const boxes = members.map((region) => region.viewBox.split(' ').map(Number))
  const left = Math.min(...boxes.map(([x]) => x))
  const top = Math.min(...boxes.map(([, y]) => y))
  const right = Math.max(...boxes.map(([x, , width]) => x + width))
  const bottom = Math.max(...boxes.map(([, y, , height]) => y + height))
  const box = [left, top, right - left, bottom - top].map((n) => Math.round(n * 10) / 10).join(' ')
  return render(box, members, options)
}
