// Builds catalog.json and the shadcn registry in registry/ from the built packages.
// Usage: node scripts/generate-catalog.mjs [output directory]
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { getMacroArea, getRegion, macroAreaSvg, regionSvg } from '@italia-svg/maps'
import {
  brandAssets,
  componentName,
  iconAssets,
  listCategories,
  macroAreaAssets,
  reactSnippet,
  regionAssets,
  regionLicense,
} from '../packages/mcp/dist/index.js'

const HOMEPAGE = 'https://github.com/bnistor4/italia-svg'
const RAW = 'https://raw.githubusercontent.com/bnistor4/italia-svg/main'

const root = fileURLToPath(new URL('..', import.meta.url))
const out = resolve(process.argv[2] ?? root)
const { version } = JSON.parse(readFileSync(join(root, 'packages/mcp/package.json'), 'utf8'))

const write = (path, data) => writeFileSync(join(out, path), `${JSON.stringify(data, null, 2)}\n`)

const registryItems = []

const register = (asset, svg) => {
  const name = `${asset.type}-${asset.name}`
  const component = componentName(asset.name, asset.type)
  const file = `${asset.name}-${{ icon: 'icon', brand: 'logo', region: 'region', 'macro-area': 'macro-area' }[asset.type]}.tsx`
  const { license, attribution, provider, source, geometryLicense, trademarkNotice, guidelines, minWidth } = asset
  const summary = {
    name,
    type: 'registry:component',
    title: asset.title,
    description: `${asset.title} (${asset.category}): SVG React component. ${asset.license}.`,
    categories: [asset.type, asset.category],
  }
  registryItems.push({
    summary: { ...summary, files: [{ path: `registry/italia-svg/${file}`, type: 'registry:component' }] },
    item: {
      $schema: 'https://ui.shadcn.com/schema/registry-item.json',
      ...summary,
      files: [
        {
          path: `registry/italia-svg/${file}`,
          type: 'registry:component',
          // Below the import because the shadcn CLI drops comments above it
          content: reactSnippet(svg, component).replace('\n\n', `\n\n// ${asset.license}. ${asset.attribution}\n`),
        },
      ],
      docs: `${asset.license}. ${asset.attribution}`,
      meta: {
        license, attribution,
        ...(asset.type === 'brand' && { provider, source, geometryLicense, trademarkNotice, guidelines, minWidth }),
      },
    },
  })
  return { registryName: name, registryUrl: `${RAW}/registry/${name}.json` }
}

const graphic = (folder) => (asset) => {
  const { type, svg, ...metadata } = asset
  const svgPath = `packages/${folder}/svg/${asset.name}.svg`
  return { ...metadata, svgPath, svgUrl: `${RAW}/${svgPath}`, ...register(asset, svg) }
}

const icons = iconAssets.map(graphic('icons'))
const brands = brandAssets.map(graphic('brands'))

const mapVariants = (asset, folder, render) => {
  const svgPath = `packages/maps/svg/${folder}/${asset.name}.svg`
  const smallSvgPath = `packages/maps/svg/small/${folder}/${asset.name}.svg`
  const { registryName, registryUrl } = register(asset, render('detailed'))
  const { registryName: smallRegistryName, registryUrl: smallRegistryUrl } = register(
    { ...asset, name: `${asset.name}-small`, title: `${asset.title} (small)` },
    render('small'),
  )
  return {
    title: asset.title,
    category: asset.category,
    tags: asset.tags,
    ...regionLicense,
    svgPath,
    svgUrl: `${RAW}/${svgPath}`,
    registryName,
    registryUrl,
    smallSvgPath,
    smallSvgUrl: `${RAW}/${smallSvgPath}`,
    smallRegistryName,
    smallRegistryUrl,
  }
}

const regions = regionAssets.map((asset) => {
  const region = getRegion(asset.name)
  return { ...region, ...mapVariants(asset, 'regions', (variant) => regionSvg(region, { variant })) }
})

const macroAreas = macroAreaAssets.map((asset) => {
  const area = getMacroArea(asset.name)
  return { ...area, ...mapVariants(asset, 'macro-areas', (variant) => macroAreaSvg(area.id, { variant })) }
})

mkdirSync(out, { recursive: true })
rmSync(join(out, 'registry'), { recursive: true, force: true })
mkdirSync(join(out, 'registry'))

write('catalog.json', {
  name: 'italia-svg',
  version,
  homepage: HOMEPAGE,
  notice: `Licences differ per asset. Brand logos are trademarks of their owners: ${HOMEPAGE}/blob/main/packages/brands/NOTICE.md`,
  registry: `${RAW}/registry/index.json`,
  counts: { icons: icons.length, brands: brands.length, regions: regions.length, macroAreas: macroAreas.length },
  categories: listCategories(),
  icons,
  brands,
  regions,
  macroAreas,
})

write('registry/index.json', {
  $schema: 'https://ui.shadcn.com/schema/registry.json',
  name: 'italia-svg',
  homepage: HOMEPAGE,
  items: registryItems.map(({ summary }) => summary),
})

for (const { item } of registryItems) write(`registry/${item.name}.json`, item)

console.log(`Wrote catalog.json and ${registryItems.length} registry items to ${out}`)
