import { brandProvenance } from '@italia-svg/brands'
import { regionSvg, type Region } from '@italia-svg/maps'
import brandNotice from '../../../../packages/brands/NOTICE.md?raw'
import iconLicense from '../../../../packages/icons/LICENSE?raw'
import mapNotice from '../../../../packages/maps/NOTICE.md?raw'
import { assetSvg, type Appearance } from './appearance'
import { assetKey, type Asset } from './assets'
import { buildZip } from './zip'

export const regionKey = (region: Region) => `map:${region.id}`

export async function loadRasterFiles(assets: readonly Asset[]) {
  const rasters = new Map(assets.flatMap((asset) => asset.format === 'png' ? [[asset.name, asset.pngUrl] as const] : []))
  return new Map(await Promise.all([...rasters].map(async ([name, url]) => {
    const response = await fetch(url)
    if (!response.ok) throw new Error(`Unable to fetch PNG: ${name}`)
    return [name, new Uint8Array(await response.arrayBuffer())] as const
  })))
}

export function buildAssetZip(assets: readonly Asset[], regions: readonly Region[], appearance: Appearance, rasters?: ReadonlyMap<string, Uint8Array>): Blob {
  const assetEntries = [...new Map(assets.map((asset) => [assetKey(asset), asset])).values()].map((asset) => {
    const { kind, name, title, category, tags, brand } = asset
    if (asset.format === 'png') {
      const text = rasters?.get(name)
      if (!text) throw new Error(`Missing PNG bytes: ${name}`)
      const provenance = brandProvenance(asset.raster)
      return {
        path: `brands/${name}.png`, kind, name, title, category, tags, format: asset.format,
        license: provenance.geometryLicense, ...provenance, text,
      }
    }
    const provenance = brand && brandProvenance(brand)
    return {
      path: `${kind}s/${name}.svg`, kind, name, title, category, tags,
      license: kind === 'icon' ? 'MIT' : provenance?.geometryLicense,
      ...(provenance && { ...provenance, guidelines: brand?.guidelines, minWidth: brand?.minWidth }),
      text: assetSvg(asset, appearance),
    }
  })
  const mapEntries = [...new Map(regions.map((region) => [regionKey(region), region])).values()].map((region) => ({
    path: `maps/${region.slug}.svg`, kind: 'map', name: region.slug, title: region.name,
    id: region.id, istatCode: region.istatCode, license: 'CC BY 4.0',
    source: 'https://github.com/openpolis/geojson-italy', text: regionSvg(region),
  }))
  const entries = [...assetEntries, ...mapEntries]
  const files = entries.map(({ path, text }) => ({ path, text }))
  files.push({ path: 'metadata.json', text: JSON.stringify({ appearance, items: entries.map(({ text, ...metadata }) => metadata) }, null, 2) })
  if (assetEntries.some(({ kind }) => kind === 'icon')) files.push({ path: 'LICENSE', text: iconLicense })
  if (assetEntries.some(({ kind }) => kind === 'brand')) files.push({ path: 'NOTICE.md', text: brandNotice })
  if (mapEntries.length) files.push({ path: 'NOTICE-MAPS.md', text: mapNotice })
  return buildZip(files)
}
