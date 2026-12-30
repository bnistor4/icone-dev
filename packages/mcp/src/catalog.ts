import { brandProvenance, brands, rasterBrands, type BrandProvenance } from '@italia-svg/brands'
import { icons } from '@italia-svg/icons'
import { getRegion, macroAreas, regions, type EnrichedRegion } from '@italia-svg/maps'
import { islandAssets, provinceAssets } from './map-assets.js'
import { normalize, rankSearch } from './search.js'

export { normalize }
export { islandAssets, islandLicense, provinceAssets, provinceLicense } from './map-assets.js'

export const assetTypes = ['icon', 'brand', 'region', 'macro-area', 'province', 'island'] as const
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
  readonly aliases?: readonly string[]
  readonly format?: 'png'
}

export interface GraphicAsset extends Asset, Partial<BrandProvenance> {
  readonly type: 'icon' | 'brand'
  /** Monochrome 24x24 SVG that inherits `currentColor` */
  readonly svg: string
  readonly hex?: string
  readonly guidelines?: string
  readonly minWidth?: number
}

export interface RasterGraphicAsset extends Asset, BrandProvenance {
  readonly type: 'brand'
  readonly format: 'png'
  readonly pngPath: string
  readonly pngUrl: string
  readonly hex: string
}

export const rasterBrandAssets: readonly RasterGraphicAsset[] = rasterBrands.map(({ backdrop: _, license: provenanceLabel, pngPath, ...brand }) => {
  const provenance = brandProvenance({ source: brand.source, license: provenanceLabel })
  const path = `packages/brands/${pngPath}`
  return {
    ...brand,
    type: 'brand',
    ...provenance,
    license: provenance.geometryLicense,
    attribution: `${brand.title} logo is a trademark of its owner; no right to use it is granted and no endorsement is implied. Included solely for nominative identification. Artwork: ${provenance.source}`,
    pngPath: path,
    pngUrl: `https://raw.githubusercontent.com/bnistor4/italia-svg/main/${path}`,
  }
})

const sized = (svg: string) =>
  /^<svg[^>]*\swidth=/.test(svg) ? svg : svg.replace('<svg', '<svg width="24" height="24"')

export const iconAssets: readonly GraphicAsset[] = icons.map(({ name, title, category, tags, aliases, svg }) => ({
  type: 'icon',
  name,
  title,
  category,
  tags,
  ...(aliases && { aliases }),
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
    ...(brand.aliases && { aliases: brand.aliases }),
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

export const assets: readonly Asset[] = [...iconAssets, ...brandAssets, ...rasterBrandAssets, ...regionAssets, ...macroAreaAssets, ...provinceAssets, ...islandAssets]

export interface SearchOptions {
  query?: string
  type?: AssetType
  category?: string
  limit?: number
  offset?: number
}

/** Filter and rank assets before paginating results. */
export function searchAssets({ query = '', type, category, limit = 20, offset = 0 }: SearchOptions = {}) {
  const wanted = category === undefined ? undefined : normalize(category)
  const found = assets.filter((asset) => {
    if (type && asset.type !== type) return false
    return wanted === undefined || normalize(asset.category) === wanted
  })
  const ranked = rankSearch(query, found, (asset) => asset)
  return { total: ranked.length, results: ranked.slice(offset, offset + limit) }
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
  return findByName([...iconAssets, ...brandAssets].filter((asset) => !type || asset.type === type), key)
}

export function findRasterBrand(key: string): RasterGraphicAsset | undefined {
  return findByName(rasterBrandAssets, key)
}

function findByName<T extends Asset>(pool: readonly T[], key: string): T | undefined {
  const wanted = normalize(key)
  if (!wanted) return undefined
  const slug = key.trim().toLowerCase()
  return (
    pool.find((asset) => asset.name === slug)
      ?? pool.find((asset) => normalize(asset.title) === wanted)
      ?? pool.find((asset) => normalize(asset.name) === wanted)
      ?? pool.find((asset) => asset.aliases?.some((alias) => normalize(alias) === wanted))
  )
}

export { getRegion }
