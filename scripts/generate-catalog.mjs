// Builds catalog.json and the shadcn registry in registry/ from the built packages.
// Usage: node scripts/generate-catalog.mjs [output directory]
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { rasterBrands } from '@italia-svg/brands'
import { getMacroArea, getRegion, italySvg, macroAreaSvg, regionSvg } from '@italia-svg/maps'
import { getIsland, islandSvg } from '@italia-svg/maps/islands'
import { loadProvinces, provinceSvg } from '@italia-svg/maps/provinces'
import {
  brandAssets,
  componentName,
  iconAssets,
  islandAssets,
  listCategories,
  macroAreaAssets,
  provinceAssets,
  rasterBrandAssets,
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
const darkBackedLogos = new Set(rasterBrands.filter(({ backdrop }) => backdrop === 'dark').map(({ name }) => name))

const register = (asset, svg) => {
  const name = asset.type === 'italy' ? asset.name : `${asset.type}-${asset.name}`
  const component = componentName(asset.name, asset.type)
  const suffix = { brand: 'logo', italy: 'map' }[asset.type] ?? asset.type
  const file = `${asset.name}-${suffix}.tsx`
  const { license, attribution, provider, source, geometryLicense, trademarkNotice, guidelines, minWidth } = asset
  const raster = asset.format === 'png'
  const darkBackdrop = raster && darkBackedLogos.has(asset.name)
  const content = raster
    ? `import type { ImgHTMLAttributes } from 'react'\n\nexport function ${component}(${darkBackdrop ? '{ style, ...props }' : 'props'}: ImgHTMLAttributes<HTMLImageElement>) {\n  return <img src={${JSON.stringify(asset.pngUrl)}} alt={${JSON.stringify(asset.title)}}${darkBackdrop ? ' style={{ backgroundColor: "#111827", borderRadius: "0.25rem", padding: "0.125rem", ...style }}' : ''} {...props} />\n}\n`
    : reactSnippet(svg, component)
  const summary = {
    name,
    type: 'registry:component',
    title: asset.title,
    description: `${asset.title} (${asset.category}): ${raster ? 'official PNG' : 'SVG'} React component. ${asset.license}.`,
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
          content: content.replace('\n\n', `\n\n// ${asset.license}. ${asset.attribution}\n`),
        },
      ],
      docs: `${asset.license}. ${asset.attribution}`,
      meta: {
        license, attribution,
        ...(asset.type === 'brand' && { provider, source, geometryLicense, trademarkNotice, guidelines, minWidth }),
        ...(raster && { format: asset.format, pngPath: asset.pngPath, pngUrl: asset.pngUrl }),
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
const brands = [
  ...brandAssets.map(graphic('brands')),
  ...rasterBrandAssets.map((asset) => {
    const { type, ...metadata } = asset
    return { ...metadata, ...register(asset) }
  }),
]

const mapVariants = (asset, folder, render, filename = asset.name, smallFilename = filename) => {
  const prefix = folder ? `${folder}/` : ''
  const svgPath = `packages/maps/svg/${prefix}${filename}.svg`
  const smallSvgPath = `packages/maps/svg/small/${prefix}${smallFilename}.svg`
  const { registryName, registryUrl } = register(asset, render('detailed'))
  const { registryName: smallRegistryName, registryUrl: smallRegistryUrl } = register(
    { ...asset, name: `${asset.name}-small`, title: `${asset.title} (small)` },
    render('small'),
  )
  return {
    title: asset.title,
    category: asset.category,
    tags: asset.tags,
    ...(asset.aliases && { aliases: asset.aliases }),
    license: asset.license,
    attribution: asset.attribution,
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

const provinceMaps = new Map(await Promise.all([...new Set(provinceAssets.map(({ metadata }) => metadata.regionCode))]
  .map(async (regionCode) => [regionCode, await loadProvinces(regionCode)])))
const provinces = provinceAssets.map((asset) => {
  const { istatCode, regionCode } = asset.metadata
  const province = provinceMaps.get(regionCode)?.provinces.find((entry) => entry.istatCode === istatCode)
  if (!province) throw new Error(`Missing province geometry for ${istatCode}`)
  return { ...asset.metadata, ...mapVariants(asset, 'provinces', (variant) => provinceSvg(province, { variant }), istatCode) }
})

const islands = islandAssets.map((asset) => {
  const island = getIsland(asset.metadata.id)
  return { ...asset.metadata, ...mapVariants(asset, 'islands', (variant) => islandSvg(island, { variant })) }
})

const italyAsset = { type: 'italy', name: 'italy', title: 'Italia', category: 'Mappa nazionale', tags: ['Italia'], ...regionLicense }
const italy = { id: 'italy', ...mapVariants(italyAsset, '', (variant) => italySvg({ variant }), 'italy-regions', 'italy') }

mkdirSync(out, { recursive: true })
rmSync(join(out, 'registry'), { recursive: true, force: true })
mkdirSync(join(out, 'registry'))

write('catalog.json', {
  name: 'italia-svg',
  version,
  homepage: HOMEPAGE,
  notice: `Licences differ per asset. Brand logos are trademarks of their owners: ${HOMEPAGE}/blob/main/packages/brands/NOTICE.md`,
  registry: `${RAW}/registry/index.json`,
  counts: { icons: icons.length, brands: brands.length, regions: regions.length, macroAreas: macroAreas.length, provinces: provinces.length, islands: islands.length },
  categories: listCategories(),
  icons,
  brands,
  regions,
  macroAreas,
  provinces,
  islands,
  italy,
})

write('registry/index.json', {
  $schema: 'https://ui.shadcn.com/schema/registry.json',
  name: 'italia-svg',
  homepage: HOMEPAGE,
  items: registryItems.map(({ summary }) => summary),
})

for (const { item } of registryItems) write(`registry/${item.name}.json`, item)

console.log(`Wrote catalog.json and ${registryItems.length} registry items to ${out}`)
