import { getRegion } from '@italia-svg/maps'
import { islandLicense as islandLicenseUrl, islandMetadata, islandSource } from '@italia-svg/maps/islands'
import { provinceLicense as provinceLicenseUrl, provinceMetadata, provinceSource } from '@italia-svg/maps/provinces'
import type { Asset, License } from './catalog.js'

export const provinceLicense: License = {
  license: 'CC-BY-4.0',
  attribution: `© ISTAT, ProvCM and Com, 1 January 2026 (${provinceSource}), CC BY 4.0 (${provinceLicenseUrl}). Geometry simplified and reprojected.`,
}

export const islandLicense: License = {
  license: 'CC-BY-4.0',
  attribution: `© ISTAT, Com, 1 January 2026 (${islandSource}), CC BY 4.0 (${islandLicenseUrl}). Boundaries selected, dissolved, clipped where needed, simplified and reprojected.`,
}

export const provinceAssets = provinceMetadata.map((metadata) => {
  const { id, name, slug, regionCode, capitals, abbreviation, istatCode, type, aliases } = metadata
  const region = getRegion(regionCode)!.name
  return {
    type: 'province',
    name: slug,
    title: name,
    category: region,
    tags: [type, region, istatCode, abbreviation, ...capitals],
    aliases: [...new Set([id, istatCode, abbreviation, ...capitals, ...aliases])],
    metadata,
    ...provinceLicense,
  } as const satisfies Asset & { metadata: typeof metadata }
})

export const islandAssets = islandMetadata.map((metadata) => {
  const { id, name, slug, regionCode, kind, aliases } = metadata
  const region = getRegion(regionCode)!.name
  return {
    type: 'island',
    name: slug,
    title: name,
    category: region,
    tags: [slug, kind, kind === 'island' ? 'Isola' : 'Arcipelago', region, ...aliases],
    aliases: [id, ...aliases],
    metadata,
    ...islandLicense,
  } as const satisfies Asset & { metadata: typeof metadata }
})
