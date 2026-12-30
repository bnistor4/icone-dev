import { municipalityLoaders } from './municipality-data/index.js'
import { municipalityAttribution } from './municipality-source.js'

export { municipalityAttribution, municipalityLicense, municipalitySource } from './municipality-source.js'

export interface Municipality {
  readonly id: `municipality-${string}`
  /** Six-digit ISTAT PRO_COM_T */
  readonly istatCode: string
  /** Three-digit ISTAT COD_PROV */
  readonly provinceCode: string
  readonly name: string
  /** Bounding box within the province map */
  readonly viewBox: string
  /** SVG path data in the province map's coordinates */
  readonly path: string
}

export interface ProvinceMunicipalities {
  readonly provinceCode: string
  readonly viewBox: string
  readonly municipalities: readonly Municipality[]
}

export interface RegionMunicipalities {
  /** Two-digit ISTAT region code */
  readonly regionCode: string
  readonly provinces: Readonly<Record<string, ProvinceMunicipalities>>
}

/** Loads only the municipality geometry belonging to the given two-digit ISTAT region code. */
export async function loadMunicipalities(regionCode: string): Promise<RegionMunicipalities | undefined> {
  if (!Object.hasOwn(municipalityLoaders, regionCode)) return undefined
  return (await municipalityLoaders[regionCode as keyof typeof municipalityLoaders]()).regionMunicipalities
}

/** Looks up a three-digit province code within the requested region's municipality data. */
export async function loadProvinceMunicipalities(regionCode: string, provinceCode: string): Promise<ProvinceMunicipalities | undefined> {
  const region = await loadMunicipalities(regionCode)
  if (!region || !Object.hasOwn(region.provinces, provinceCode)) return undefined
  return region.provinces[provinceCode]
}

const escape = (value: string) => value.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

/** Static SVG of a single municipality, cropped to its bounding box. */
export function municipalitySvg(municipality: Municipality): string {
  const name = escape(municipality.name)
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${escape(municipality.viewBox)}" role="img" aria-label="${name}" fill="currentColor" fill-rule="evenodd" stroke="#fff" style="stroke:var(--italia-svg-map-stroke,#fff)" stroke-width="0.35" stroke-linejoin="round"><title>${name}</title><metadata>${municipalityAttribution}</metadata><path id="${escape(municipality.id)}" data-name="${name}" data-istat-code="${escape(municipality.istatCode)}" data-province-code="${escape(municipality.provinceCode)}" d="${escape(municipality.path)}"/></svg>`
}
