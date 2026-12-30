import { brands, colored, rasterBrands } from '@italia-svg/brands'
import type { Asset, RasterAsset, VectorAsset } from './assets'
import { componentName } from './jsx'

export interface BrandCatalog {
  official: Asset[]
  monochrome: Asset[]
}

export const brandAssets = (useBrandColor: boolean): VectorAsset[] =>
  brands.map((brand) => ({
    ...brand,
    kind: 'brand',
    svg: useBrandColor ? colored(brand) : brand.svg,
    component: componentName(brand.name, 'Logo'),
    importLine: `import { ${brand.name.replace(/-([a-z0-9])/g, (_, character: string) => character.toUpperCase())} } from '@italia-svg/brands'`,
    brand,
  }))

const pngUrls = import.meta.glob<string>('../../../../packages/brands/png/*.png', {
  eager: true, import: 'default', query: '?url&no-inline',
})

export const rasterAssets: RasterAsset[] = rasterBrands.map((raster) => {
  const pngUrl = pngUrls[`../../../../packages/brands/${raster.pngPath}`]
  if (!pngUrl) throw new Error(`Missing PNG brand asset: ${raster.name}`)
  return { ...raster, kind: 'brand', pngUrl, raster }
})
