import { all, allRaster } from './generated.js'

export * from './generated.js'

export interface Brand {
  readonly name: string
  readonly title: string
  readonly category: string
  readonly tags: readonly string[]
  readonly aliases?: readonly string[]
  /** Official brand colour, `#RRGGBB` */
  readonly hex: string
  /** Where the logo geometry was taken from */
  readonly source: string
  /** Brand owner's usage guidelines, when published */
  readonly guidelines?: string
  /** Recommended minimum artwork width in CSS pixels */
  readonly minWidth?: number
  /** Commons file licence or official asset provenance; omitted for Simple Icons */
  readonly license?: string
  /** Monochrome SVG that inherits `currentColor` */
  readonly svg: string
}

export const brands: readonly Brand[] = all

export const getBrand = (name: string): Brand | undefined => brands.find((brand) => brand.name === name)

export interface RasterBrand extends Omit<Brand, 'svg' | 'license'> {
  readonly format: 'png'
  readonly license: 'Official brand asset'
  readonly pngPath: `png/${string}.png`
  readonly backdrop?: 'dark'
}

export const rasterBrands: readonly RasterBrand[] = allRaster

export const getRasterBrand = (name: string): RasterBrand | undefined => rasterBrands.find((brand) => brand.name === name)

export function brandProvenance({ source, license }: Pick<Brand, 'source' | 'license'>) {
  const fromCommons = source.includes('commons.wikimedia.org')
  const official = license === 'Official brand asset'
  return {
    provider: fromCommons ? 'Wikimedia Commons' : official ? 'Official brand asset' : 'Simple Icons',
    source,
    geometryLicense: fromCommons
      ? (license === 'Public domain' || license === 'CC0' ? license : 'Not specified')
      : official ? 'Proprietary (no open license)' : 'CC0 1.0',
    trademarkNotice: 'Protected trademark of the respective owner; nominative use only.',
  } as const
}

export type BrandProvenance = ReturnType<typeof brandProvenance>

/** The logo filled with its official brand colour */
export const colored = (brand: Brand): string => brand.svg.replace('fill="currentColor"', `fill="${brand.hex}"`)
