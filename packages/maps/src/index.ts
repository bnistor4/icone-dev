import { regionData, viewBox } from './data.js'

export { viewBox }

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

export const regions: readonly Region[] = regionData

/** Looks a region up by ISO code, ISTAT code, slug or name */
export const getRegion = (key: string): Region | undefined => {
  const k = key.toLowerCase()
  return regions.find((r) => [r.id, r.istatCode, r.slug, r.name].some((v) => v.toLowerCase() === k))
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
    return `<path id="${r.id}" data-name="${escape(r.name)}"${attr} d="${r.path}"/>`
  })
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${box}" fill="${escape(fill)}" stroke="${escape(stroke)}" stroke-width="1" stroke-linejoin="round">${paths.join('')}</svg>`
}

/** Static SVG of the whole country */
export const italySvg = (options: SvgOptions = {}): string => render(viewBox, regions, options)

/** Static SVG of a single region, cropped to its bounding box */
export const regionSvg = (region: Region, options: SvgOptions = {}): string =>
  render(region.viewBox, [region], options)
