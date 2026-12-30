import type { Brand } from '@italia-svg/brands'
import { icons } from '@italia-svg/icons'
import brandMetadata from '../../../../packages/brands/meta.json'
import type { BrandCatalog } from './brandGeometry'
import { componentName } from './jsx'
import { normalize } from './search'

export interface AssetSummary {
  kind: 'icon' | 'brand'
  name: string
  title: string
  category: string
  tags: readonly string[]
  aliases?: readonly string[]
}

export interface Asset extends AssetSummary {
  svg: string
  component: string
  importLine: string
  brand?: Brand
}

export const assetKey = ({ kind, name }: Pick<Asset, 'kind' | 'name'>) => `${kind}:${name}`

const camel = (s: string) => s.replace(/-([a-z0-9])/g, (_, c: string) => c.toUpperCase())

const byTitle = (a: { title: string }, b: { title: string }) => a.title.localeCompare(b.title, 'it')

export const iconAssets: Asset[] = [...icons].sort(byTitle).map((icon) => ({
  ...icon,
  kind: 'icon',
  component: componentName(icon.name, 'Icon'),
  importLine: `import { ${camel(icon.name)} } from '@italia-svg/icons'`,
}))

const brandEntries: Record<string, Omit<AssetSummary, 'kind' | 'name'>> = brandMetadata
export const brandSummaries: readonly AssetSummary[] = Object.keys(brandEntries).sort().map((name) => {
  const { title, category, tags, aliases } = brandEntries[name]
  return { name, title, category, tags, aliases, kind: 'brand' }
})

const brandTitles = new Set(brandSummaries.map(({ title }) => normalize(title)))
export const collidingTitles = new Set(icons.map(({ title }) => normalize(title)).filter((title) => brandTitles.has(title)))

let brandCatalog: BrandCatalog | undefined
let brandRequest: Promise<BrandCatalog> | undefined

export const readBrandCatalog = () => brandCatalog

export function loadBrandCatalog() {
  return brandRequest ??= import('./brandGeometry')
    .then(({ brandAssets }) => brandCatalog = { official: brandAssets(true), monochrome: brandAssets(false) })
    .catch((error: unknown) => {
      brandRequest = undefined
      throw error
    })
}
