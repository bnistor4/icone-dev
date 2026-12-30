import { normalizeMapKey } from './map-key.js'
import { provinceLoaders } from './province-data/index.js'
import { provinceMetadata } from './province-metadata.js'
import { provinceAttribution, smallProvinceAttribution } from './province-source.js'
import { renderMapSvg, type MapVariantOptions } from './render.js'
import { smallProvinceData } from './small-province-data.js'

export { provinceMetadata }
export { provinceLicense, provinceSource } from './province-source.js'

interface ProvinceIdentity {
  readonly id: string
  /** Three-digit ISTAT COD_PROV, including for metropolitan cities */
  readonly istatCode: string
  readonly name: string
  readonly abbreviation: string
  readonly type: string
}

export interface ProvinceMetadata extends ProvinceIdentity {
  readonly regionCode: string
  readonly slug: string
  readonly capitals: readonly string[]
  readonly aliases: readonly string[]
}

export interface Province extends ProvinceIdentity {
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

/** Looks up province metadata without loading any detailed geometry. */
export function getProvince(key: string): ProvinceMetadata | undefined {
  const normalized = normalizeMapKey(key)
  if (!normalized) return undefined
  return provinceMetadata.find((p) =>
    [p.id, p.istatCode, p.slug, p.abbreviation, p.name, ...p.capitals, ...p.aliases]
      .some((value) => normalizeMapKey(value) === normalized),
  )
}

const smallByCode = new Map<string, Pick<Province, 'viewBox' | 'path'>>(Object.entries(smallProvinceData))

/** Static SVG of a single province, cropped to its bounding box. */
export function provinceSvg(province: Province, options: MapVariantOptions = {}): string {
  const small = options.variant === 'small' ? smallByCode.get(province.istatCode) : undefined
  const { viewBox, path } = small ?? province
  return renderMapSvg(
    viewBox, province.name, [{ ...province, path }], options, !!small,
    small ? smallProvinceAttribution : provinceAttribution,
  )
}
