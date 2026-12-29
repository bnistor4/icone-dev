import { brands, colored, type Brand } from '@italia-svg/brands'
import { icons } from '@italia-svg/icons'
import { componentName } from './jsx'
import { normalize } from './search'

export interface Asset {
  kind: 'icon' | 'brand'
  name: string
  title: string
  category: string
  tags: readonly string[]
  aliases?: readonly string[]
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

export const brandAssets = (useBrandColor: boolean): Asset[] =>
  brands.map((brand) => ({
    ...brand,
    kind: 'brand',
    svg: useBrandColor ? colored(brand) : brand.svg,
    component: componentName(brand.name, 'Logo'),
    importLine: `import { ${camel(brand.name)} } from '@italia-svg/brands'`,
    brand,
  }))

const brandTitles = new Set(brands.map(({ title }) => normalize(title)))
export const collidingTitles = new Set(icons.map(({ title }) => normalize(title)).filter((title) => brandTitles.has(title)))
