import { brandProvenance, brands, type BrandProvenance } from '@italia-svg/brands'
import { icons } from '@italia-svg/icons'
import { getRegion, macroAreas, regions, type EnrichedRegion } from '@italia-svg/maps'

export const assetTypes = ['icon', 'brand', 'region', 'macro-area'] as const
export type AssetType = (typeof assetTypes)[number]

export interface License {
  readonly license: string
  readonly attribution: string
}

export interface Asset extends License {
  readonly type: AssetType
  readonly name: string
  readonly title: string
  readonly category: string
  readonly tags: readonly string[]
}

export interface GraphicAsset extends Asset, Partial<BrandProvenance> {
  readonly type: 'icon' | 'brand'
  /** Monochrome 24x24 SVG that inherits `currentColor` */
  readonly svg: string
  readonly hex?: string
  readonly guidelines?: string
  readonly minWidth?: number
}

const sized = (svg: string) =>
  /^<svg[^>]*\swidth=/.test(svg) ? svg : svg.replace('<svg', '<svg width="24" height="24"')

export const iconAssets: readonly GraphicAsset[] = icons.map(({ name, title, category, tags, svg }) => ({
  type: 'icon',
  name,
  title,
  category,
  tags,
  svg: sized(svg),
  license: 'MIT',
  attribution: '© Italia SVG contributors, MIT License',
}))

export const brandAssets: readonly GraphicAsset[] = brands.map((brand) => {
  const provenance = brandProvenance(brand)
  return {
    type: 'brand',
    name: brand.name,
    title: brand.title,
    category: brand.category,
    tags: brand.tags,
    svg: sized(brand.svg),
    hex: brand.hex,
    ...provenance,
    guidelines: brand.guidelines,
    ...(brand.minWidth !== undefined && { minWidth: brand.minWidth }),
    license: provenance.geometryLicense,
    attribution: `${brand.title} logo is a trademark of its owner; no right to use it is granted and no endorsement is implied.${provenance.provider === 'Official brand asset' ? ' Included solely for nominative identification.' : ''} Geometry: ${provenance.source}`,
  }
})

export const regionLicense: License = {
  license: 'CC-BY-4.0',
  attribution:
    '© ISTAT, via openpolis/geojson-italy, CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/). Modified: simplified, small islands removed, reprojected; Sant’Antioco separated at the causeway in detailed maps.',
}

const macroAreaName = (region: EnrichedRegion) => macroAreas.find((area) => area.id === region.macroArea)!.name

export const regionAssets: readonly Asset[] = regions.map((region) => ({
  type: 'region',
  name: region.slug,
  title: region.name,
  category: macroAreaName(region),
  tags: [region.id, region.istatCode, region.capital.name],
  ...regionLicense,
}))

export const macroAreaAssets: readonly Asset[] = macroAreas.map((area) => ({
  type: 'macro-area',
  name: area.id,
  title: area.name,
  category: 'Ripartizioni ISTAT',
  tags: [area.istatCode, ...regions.filter((region) => region.macroArea === area.id).map((region) => region.name)],
  ...regionLicense,
}))

export const assets: readonly Asset[] = [...iconAssets, ...brandAssets, ...regionAssets, ...macroAreaAssets]

export const normalize = (value: string) =>
  value.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')

export interface SearchOptions {
  query?: string
  type?: AssetType
  category?: string
  limit?: number
  offset?: number
}

/** Assets where every word of the query appears, exact and prefix name matches first */
export function searchAssets({ query = '', type, category, limit = 20, offset = 0 }: SearchOptions = {}) {
  const needle = normalize(query).trim()
  const words = needle.split(/\s+/)
  const wanted = category === undefined ? undefined : normalize(category)

  const rank = (asset: Asset) => {
    const names = [asset.name, asset.title].map(normalize)
    if (names.includes(needle)) return 0
    return names.some((name) => name.startsWith(needle)) ? 1 : 2
  }

  const found = assets.filter((asset) => {
    if (type && asset.type !== type) return false
    if (wanted !== undefined && normalize(asset.category) !== wanted) return false
    const haystack = normalize([asset.name, asset.title, asset.category, ...asset.tags].join(' '))
    return words.every((word) => haystack.includes(word))
  })
  if (needle) found.sort((a, b) => rank(a) - rank(b))

  return { total: found.length, results: found.slice(offset, offset + limit) }
}

export function listCategories(type?: AssetType) {
  const counts = new Map<string, { type: AssetType; category: string; count: number }>()
  for (const asset of assets) {
    if (type && asset.type !== type) continue
    const key = `${asset.type}:${asset.category}`
    const entry = counts.get(key) ?? { type: asset.type, category: asset.category, count: 0 }
    entry.count++
    counts.set(key, entry)
  }
  return [...counts.values()]
}

/** Icons and brand logos by slug or title */
export function findGraphic(key: string, type?: 'icon' | 'brand'): GraphicAsset | undefined {
  const wanted = normalize(key).trim()
  const pool = [...iconAssets, ...brandAssets].filter((asset) => !type || asset.type === type)
  return (
    pool.find((asset) => asset.name === wanted) ?? pool.find((asset) => normalize(asset.title) === wanted)
  )
}

export { getRegion }
