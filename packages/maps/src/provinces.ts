import { provinceLoaders } from './province-data/index.js'
import { provinceAttribution } from './province-source.js'

export { provinceLicense, provinceSource } from './province-source.js'

export interface Province {
  readonly id: string
  /** Three-digit ISTAT COD_PROV, including for metropolitan cities */
  readonly istatCode: string
  readonly name: string
  readonly abbreviation: string
  readonly type: string
  readonly viewBox: string
  readonly path: string
}

export interface ProvinceMap {
  /** Two-digit ISTAT region code */
  readonly regionCode: string
  readonly viewBox: string
  readonly provinces: readonly Province[]
}

/** Loads only the geometry belonging to the given two-digit ISTAT region code. */
export async function loadProvinces(regionCode: string): Promise<ProvinceMap | undefined> {
  if (!Object.hasOwn(provinceLoaders, regionCode)) return undefined
  return (await provinceLoaders[regionCode as keyof typeof provinceLoaders]()).provinceMap
}

const escape = (value: string) => value.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

/** Static SVG of a single province, cropped to its bounding box. */
export function provinceSvg(province: Province): string {
  const name = escape(province.name)
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${escape(province.viewBox)}" role="img" aria-label="${name}" fill="currentColor" fill-rule="evenodd" stroke="#fff" style="stroke:var(--italia-svg-map-stroke,#fff)" stroke-width="0.35" stroke-linejoin="round"><title>${name}</title><metadata>${provinceAttribution}</metadata><path id="${escape(province.id)}" data-name="${name}" data-istat-code="${escape(province.istatCode)}" d="${escape(province.path)}"/></svg>`
}
