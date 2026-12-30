import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { getMacroArea, italySvg, macroAreaSvg, regionGeometry, regionSvg } from '@italia-svg/maps'
import { getIsland, islandSvg } from '@italia-svg/maps/islands'
import { getProvince } from '@italia-svg/maps/provinces'
import {
  assetTypes,
  findGraphic,
  findRasterBrand,
  getRegion,
  islandLicense,
  listCategories,
  provinceLicense,
  regionLicense,
  searchAssets,
  type AssetType,
} from './catalog.js'
import { componentName, reactSnippet, svelteSnippet, vueSnippet } from './snippets.js'

type Args = Record<string, unknown>

export interface Tool {
  readonly name: string
  readonly description: string
  readonly inputSchema: {
    readonly type: 'object'
    readonly properties: Record<string, object>
    readonly required?: readonly string[]
  }
  readonly run: (args: Args) => unknown
}

const optionalString = (args: Args, key: string): string | undefined => {
  const value = args[key]
  if (value === undefined || value === null) return undefined
  if (typeof value !== 'string') throw new Error(`"${key}" must be a string`)
  return value
}

const requiredString = (args: Args, key: string): string => {
  const value = optionalString(args, key)
  if (!value) throw new Error(`"${key}" is required`)
  return value
}

const oneOf = <T extends string>(args: Args, key: string, allowed: readonly T[]): T | undefined => {
  const value = optionalString(args, key)
  if (value === undefined || (allowed as readonly string[]).includes(value)) return value as T | undefined
  throw new Error(`"${key}" must be one of: ${allowed.join(', ')}`)
}

const integer = (args: Args, key: string, min: number, max: number): number | undefined => {
  const value = args[key]
  if (value === undefined || value === null) return undefined
  if (!Number.isInteger(value) || (value as number) < min || (value as number) > max) {
    throw new Error(`"${key}" must be an integer between ${min} and ${max}`)
  }
  return value as number
}

const typeSchema = (values: readonly string[]) => ({ type: 'string', enum: values })
const variants = ['detailed', 'small'] as const
const variantSchema = { ...typeSchema(variants), default: 'detailed' }
const mapVariant = (args: Args) => oneOf(args, 'variant', variants) ?? 'detailed'
const resolve = createRequire(import.meta.url).resolve

export const tools: readonly Tool[] = [
  {
    name: 'search_assets',
    description:
      'Search Italian-themed icons, brand logos, regions, macro-areas, provinces, and islands. All arguments are optional; query words match names, titles, aliases, categories and tags, including province capitals.',
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Free text, e.g. "caffè", "banca" or "milano"' },
        type: typeSchema(assetTypes),
        category: { type: 'string', description: 'Exact category from list_categories' },
        limit: { type: 'integer', minimum: 1, maximum: 100, default: 20 },
        offset: { type: 'integer', minimum: 0, default: 0 },
      },
    },
    run: (args) => {
      const { total, results } = searchAssets({
        query: optionalString(args, 'query'),
        type: oneOf<AssetType>(args, 'type', assetTypes),
        category: optionalString(args, 'category'),
        limit: integer(args, 'limit', 1, 100),
        offset: integer(args, 'offset', 0, Number.MAX_SAFE_INTEGER),
      })
      return {
        total,
        results: results.map(({ type, name, title, category, tags, aliases, format }) => ({
          type, name, title, category, tags, ...(aliases && { aliases }), ...(format && { format }),
        })),
      }
    },
  },
  {
    name: 'get_svg',
    description:
      'Get an icon or brand logo as a clean 24x24 SVG plus React, Vue and Svelte components, with its licence and attribution. For maps use get_italy, get_region, get_macro_area, get_province or get_island.',
    inputSchema: {
      type: 'object',
      properties: {
        name: { type: 'string', description: 'Slug, title or alias, e.g. "moka" or "ferrari"' },
        type: typeSchema(['icon', 'brand']),
      },
      required: ['name'],
    },
    run: (args) => {
      const name = requiredString(args, 'name')
      const type = oneOf(args, 'type', ['icon', 'brand'] as const)
      const asset = findGraphic(name, type)
      if (!asset && type !== 'icon' && findRasterBrand(name)) throw new Error(`"${name}" is available as PNG only. Use get_png.`)
      if (!asset) throw new Error(`No icon or brand named "${name}". Use search_assets to find the slug.`)
      const component = componentName(asset.name, asset.type)
      return {
        ...asset,
        component,
        react: reactSnippet(asset.svg, component),
        vue: vueSnippet(asset.svg),
        svelte: svelteSnippet(asset.svg),
      }
    },
  },
  {
    name: 'get_png',
    description: 'Get an official PNG brand logo URL, source, trademark notice and attribution. Use search_assets to discover available PNG brands.',
    inputSchema: {
      type: 'object',
      properties: { name: { type: 'string', description: 'Brand slug, title or alias' } },
      required: ['name'],
    },
    run: (args) => {
      const name = requiredString(args, 'name')
      const asset = findRasterBrand(name)
      if (!asset) throw new Error(`No official PNG brand named "${name}". Use search_assets to find the slug.`)
      return asset
    },
  },
  {
    name: 'get_region',
    description:
      'Get an Italian region: SVG path data, view box, standalone SVG, ISTAT and ISO codes, macro-area, capital and attribution.',
    inputSchema: {
      type: 'object',
      properties: {
        region: { type: 'string', description: 'Name, slug, ISO 3166-2 code (IT-52) or ISTAT code (09)' },
        variant: variantSchema,
      },
      required: ['region'],
    },
    run: (args) => {
      const key = requiredString(args, 'region')
      const region = getRegion(key)
      if (!region) throw new Error(`No region "${key}". Use search_assets with type "region" to list them.`)
      const variant = mapVariant(args)
      return { ...region, ...regionGeometry(region, variant), svg: regionSvg(region, { variant }), ...regionLicense }
    },
  },
  {
    name: 'get_macro_area',
    description: 'Get an ISTAT macro-area: standalone SVG, division code, member region codes and attribution.',
    inputSchema: {
      type: 'object',
      properties: {
        macroArea: { type: 'string', description: 'Name, slug or ISTAT division code, e.g. "Isole" or "5"' },
        variant: variantSchema,
      },
      required: ['macroArea'],
    },
    run: (args) => {
      const key = requiredString(args, 'macroArea')
      const area = getMacroArea(key)
      if (!area) throw new Error(`No macro-area "${key}". Use search_assets with type "macro-area" to list them.`)
      return { ...area, svg: macroAreaSvg(area.id, { variant: mapVariant(args) }), ...regionLicense }
    },
  },
  {
    name: 'get_province',
    description: 'Get an Italian province or metropolitan city: standalone SVG, territorial metadata, capitals and attribution.',
    inputSchema: {
      type: 'object',
      properties: {
        province: { type: 'string', description: 'Name, slug, ISTAT code, abbreviation, capital or alias' },
        variant: variantSchema,
      },
      required: ['province'],
    },
    run: (args) => {
      const key = requiredString(args, 'province')
      const province = getProvince(key)
      if (!province) throw new Error(`No province "${key}". Use search_assets with type "province" to list them.`)
      const folder = mapVariant(args) === 'small' ? 'small/provinces' : 'provinces'
      const svg = readFileSync(resolve(`@italia-svg/maps/svg/${folder}/${province.istatCode}.svg`), 'utf8')
      return { ...province, svg, ...provinceLicense }
    },
  },
  {
    name: 'get_island',
    description: 'Get an Italian island or archipelago: standalone SVG, territorial metadata and attribution.',
    inputSchema: {
      type: 'object',
      properties: {
        island: { type: 'string', description: 'Name, slug or alias, e.g. "Lampedusa" or "isole-pelagie"' },
        variant: variantSchema,
      },
      required: ['island'],
    },
    run: (args) => {
      const key = requiredString(args, 'island')
      const island = getIsland(key)
      if (!island) throw new Error(`No island "${key}". Use search_assets with type "island" to list them.`)
      const { path, viewBox, small, ...metadata } = island
      const variant = mapVariant(args)
      return { ...metadata, ...(variant === 'small' ? small : { path, viewBox }), svg: islandSvg(island, { variant }), ...islandLicense }
    },
  },
  {
    name: 'get_italy',
    description: 'Get the entire map of Italy: standalone SVG with regional borders or as a small silhouette.',
    inputSchema: { type: 'object', properties: { variant: variantSchema } },
    run: (args) => ({ id: 'italy', name: 'Italia', svg: italySvg({ variant: mapVariant(args) }), ...regionLicense }),
  },
  {
    name: 'list_categories',
    description: 'List asset categories with the number of assets in each. Region categories are the ISTAT macro-areas.',
    inputSchema: { type: 'object', properties: { type: typeSchema(assetTypes) } },
    run: (args) => ({ categories: listCategories(oneOf<AssetType>(args, 'type', assetTypes)) }),
  },
]
