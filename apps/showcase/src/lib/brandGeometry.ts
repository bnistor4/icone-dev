import { brands, colored } from '@italia-svg/brands'
import type { Asset } from './assets'
import { componentName } from './jsx'

export interface BrandCatalog {
  official: Asset[]
  monochrome: Asset[]
}

export const brandAssets = (useBrandColor: boolean): Asset[] =>
  brands.map((brand) => ({
    ...brand,
    kind: 'brand',
    svg: useBrandColor ? colored(brand) : brand.svg,
    component: componentName(brand.name, 'Logo'),
    importLine: `import { ${brand.name.replace(/-([a-z0-9])/g, (_, character: string) => character.toUpperCase())} } from '@italia-svg/brands'`,
    brand,
  }))
