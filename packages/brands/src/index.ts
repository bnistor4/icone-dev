import { all } from './generated.js'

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
  /** Commons file licence or official asset provenance; omitted for Simple Icons */
  readonly license?: string
  /** Monochrome SVG that inherits `currentColor` */
  readonly svg: string
}

export const brands: readonly Brand[] = all

export const getBrand = (name: string): Brand | undefined => brands.find((brand) => brand.name === name)

/** The logo filled with its official brand colour */
export const colored = (brand: Brand): string => brand.svg.replace('fill="currentColor"', `fill="${brand.hex}"`)
