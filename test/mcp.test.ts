// @vitest-environment jsdom
import { execFileSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { brandAssets, findGraphic, handleLine, handleMessage, iconAssets, rasterBrandAssets, reactSnippet, searchAssets } from '@icone-dev/mcp'
import { italySvg } from '@icone-dev/maps'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

// jsdom replaces the global URL, so paths are built with node:path
const root = join(import.meta.dirname, '..')

const request = (method: string, params?: object) =>
  handleMessage({ jsonrpc: '2.0', id: 1, method, params }) as any

const call = (name: string, args: object = {}) => {
  const { result } = request('tools/call', { name, arguments: args })
  const text: string = result.content[0].text
  return result.isError ? { error: text } : JSON.parse(text)
}

const parse = (svg: string) => {
  const doc = new DOMParser().parseFromString(svg, 'image/svg+xml')
  expect(doc.querySelector('parsererror')).toBeNull()
  return doc.documentElement
}

describe('@icone-dev/mcp protocol', () => {
  it('negotiates the protocol version', () => {
    expect(request('initialize', { protocolVersion: '2025-06-18' }).result).toMatchObject({
      protocolVersion: '2025-06-18',
      capabilities: { tools: {} },
      serverInfo: { name: 'icone-dev' },
    })
    expect(request('initialize', { protocolVersion: '1999-01-01' }).result.protocolVersion).toBe('2025-11-25')
  })

  it('lists the tools', () => {
    expect(request('tools/list').result.tools.map((t: { name: string }) => t.name)).toEqual([
      'search_assets',
      'get_svg',
      'get_png',
      'get_region',
      'get_macro_area',
      'get_province',
      'get_island',
      'get_italy',
      'list_categories',
    ])
  })

  it('reports protocol errors and ignores notifications', () => {
    expect(request('nope').error.code).toBe(-32601)
    expect(request('tools/call', { name: 'nope' }).error.code).toBe(-32602)
    expect(JSON.parse(handleLine('{')!).error.code).toBe(-32700)
    expect(JSON.parse(handleLine('[]')!).error.code).toBe(-32600)
    expect(handleLine('{"jsonrpc":"2.0","method":"notifications/initialized"}')).toBeUndefined()
    expect(handleLine('   ')).toBeUndefined()
  })

  it('answers batches', () => {
    const batch = [
      { jsonrpc: '2.0', id: 1, method: 'ping' },
      { jsonrpc: '2.0', method: 'notifications/initialized' },
    ]
    expect(JSON.parse(handleLine(JSON.stringify(batch))!)).toEqual([{ jsonrpc: '2.0', id: 1, result: {} }])
  })

  it('declares the icone-dev-mcp executable', () => {
    const { bin } = JSON.parse(readFileSync(join(root, 'packages/mcp/package.json'), 'utf8'))
    expect(bin).toEqual({ 'icone-dev-mcp': './dist/cli.js' })
  })

  it('speaks newline-delimited JSON over stdio', () => {
    const input = [
      { jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-11-25' } },
      { jsonrpc: '2.0', method: 'notifications/initialized' },
      { jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: 'get_svg', arguments: { name: 'moka' } } },
    ]
    const output = execFileSync(process.execPath, [join(root, 'packages/mcp/dist/cli.js')], {
      input: input.map((m) => `${JSON.stringify(m)}\n`).join(''),
      encoding: 'utf8',
    })
    expect(output.trim().split('\n').map((line) => JSON.parse(line).id)).toEqual([1, 2])
  })
})

describe('@icone-dev/mcp tools', () => {
  it('prefers an icon title over a normalized brand slug while preserving explicit slug and type lookups', () => {
    expect(findGraphic('Parmigiano Reggiano')).toMatchObject({ type: 'icon', name: 'parmigiano' })
    expect(findGraphic('Parmigiano Reggiano', 'brand')).toMatchObject({ type: 'brand', name: 'parmigiano-reggiano' })
    expect(findGraphic('parmigiano-reggiano')).toMatchObject({ type: 'brand', name: 'parmigiano-reggiano' })
  })

  it('still retrieves the carnival mask by its original title', () => {
    expect(findGraphic('Maschera')).toMatchObject({ type: 'icon', name: 'carnival-mask' })
    expect(call('get_svg', { name: 'Maschera' })).toMatchObject({ type: 'icon', name: 'carnival-mask' })
  })

  it('searches without accents, by type and category, exact names first', () => {
    expect(call('search_assets', { query: 'caffe', type: 'icon' }).total).toBeGreaterThan(0)
    expect(call('search_assets', { query: 'Ferrari' }).results[0]).toMatchObject({ type: 'brand', name: 'ferrari' })
    expect(call('search_assets', { query: 'firenze', type: 'region' }).results[0].name).toBe('toscana')
    const sport = call('search_assets', { category: 'sport', type: 'brand', limit: 100 })
    expect(sport.results.every((r: { category: string }) => r.category === 'Sport')).toBe(true)
    expect(call('search_assets', { query: 'zzzz' })).toEqual({ total: 0, results: [] })
  })

  it('finds and retrieves the ’nduja icon using a straight apostrophe', () => {
    const search = (query: string) => call('search_assets', { query, type: 'icon' })
    for (const query of ["'nduja", '’nduja', 'nduja']) {
      expect(search(query).results[0]).toMatchObject({ name: 'burnia-nduja' })
    }
    expect(search("'nduja toscana")).toEqual({ total: 0, results: [] })
    expect(call('get_svg', { name: "Vasetto di 'nduja" })).toMatchObject({ name: 'burnia-nduja', type: 'icon' })
  })

  it.each([
    ['fico india', 'icon', 'fico-dindia'],
    ['fico d’India', 'icon', 'fico-dindia'],
    ['giro italia', 'icon', 'casco-ciclismo'],
    ['giro d’Italia', 'icon', 'casco-ciclismo'],
    ['A.C. Milan', 'brand', 'ac-milan'],
  ] as const)('finds %s across punctuation and elision', (query, type, name) => {
    expect(searchAssets({ query, type }).results.map((asset) => asset.name)).toContain(name)
  })

  it('ranks normalized names and aliases and expands thematic synonyms', () => {
    expect(call('search_assets', { query: 'A.C. Milan' }).results[0].name).toBe('ac-milan')
    expect(call('search_assets', { query: 'Istituto nazionale di statistica' }).results[0].name).toBe('istat')
    expect(call('search_assets', { query: 'coffee', type: 'icon', limit: 100 }).results).toContainEqual(expect.objectContaining({ name: 'moka' }))
    expect(call('search_assets', { query: 'farmacia', type: 'icon' }).results[0]).toMatchObject({
      name: 'farmacia', category: 'Sanità & Farmacia',
    })
  })

  it('pages through results', () => {
    const all = searchAssets({ limit: 3 })
    expect(call('search_assets', { limit: 1, offset: 2 }).results[0].name).toBe(all.results[2].name)
  })

  it('returns SVG, components and attribution', () => {
    const brand = call('get_svg', { name: 'Ferrari' })
    const svg = parse(brand.svg)
    expect([svg.getAttribute('width'), svg.getAttribute('height'), svg.getAttribute('viewBox')]).toEqual([
      '24',
      '24',
      '0 0 24 24',
    ])
    expect(brand.react).toContain('export function FerrariLogo(props: SVGProps<SVGSVGElement>)')
    expect(brand.react).toContain('{...props}>')
    expect(brand.vue).toMatch(/^<template>\n {2}<svg/)
    expect(brand.svelte).toContain('$props()')
    expect(brand.attribution).toContain('trademark')
    expect(call('get_svg', { name: 'moka' })).toMatchObject({ type: 'icon', license: 'MIT', component: 'MokaIcon' })
  })

  it('camel-cases hyphenated attributes for JSX', () => {
    for (const asset of [...iconAssets, ...brandAssets]) {
      expect(reactSnippet(asset.svg, 'X')).not.toMatch(/ (stroke|fill|clip|paint|vector)-[a-z]+=/)
    }
  })

  it('discovers official PNGs and directs raster-only requests to get_png', () => {
    expect(call('search_assets', { query: 'dalfilo', type: 'brand' }).results[0]).toMatchObject({ name: 'dalfilo', format: 'png' })
    const png = call('get_png', { name: 'Dalfilo' })
    expect(png).toMatchObject({
      type: 'brand', format: 'png', pngPath: 'packages/brands/png/dalfilo.png',
      license: 'Proprietary (no open license)', trademarkNotice: expect.stringContaining('Protected trademark'),
    })
    expect(png).not.toHaveProperty('svg')
    expect(png).not.toHaveProperty('svgPath')
    expect(call('get_svg', { name: 'dalfilo' })).toMatchObject({ error: expect.stringContaining('Use get_png') })
    expect(call('get_png', { name: 'ferrari' })).toMatchObject({ error: expect.stringContaining('No official PNG') })
    expect(call('get_png')).toHaveProperty('error')
  })

  it('lets React props override the map stroke without an inline style', () => {
    const svg = italySvg()
    const component = reactSnippet(svg, 'ItalyMap')
    expect(component).toMatch(/<svg[^>]* stroke="var\(--italia-svg-map-stroke, #fff\)"[^>]* \{\.\.\.props\}>/)
    expect(component).not.toContain(' style=')
  })

  it('returns a region by name or code', () => {
    const region = call('get_region', { region: 'IT-52' })
    expect(region).toMatchObject({ slug: 'toscana', license: 'CC-BY-4.0' })
    expect(call('get_region', { region: '09' }).id).toBe('IT-52')
    expect(parse(region.svg).getAttribute('viewBox')).toBe(region.viewBox)
  })

  it('returns a small region with matching geometry and unchanged metadata', () => {
    const detailed = call('get_region', { region: 'Liguria' })
    const small = call('get_region', { region: 'Liguria', variant: 'small' })
    expect(call('get_region', { region: 'Liguria', variant: 'detailed' })).toEqual(detailed)
    expect(small).toMatchObject({ id: detailed.id, capital: detailed.capital, macroArea: detailed.macroArea })
    const svg = parse(small.svg)
    expect(svg.getAttribute('viewBox')).toBe(small.viewBox)
    expect(svg.querySelector('path')?.getAttribute('d')).toBe(small.path)
    expect(small.path).not.toBe(detailed.path)
    expect(svg.hasAttribute('stroke')).toBe(false)
  })

  it('finds ISTAT macro-areas and returns either variant by slug, code or name', () => {
    expect(call('search_assets', { query: 'Sicilia', type: 'macro-area' }).results).toMatchObject([{ name: 'isole' }])
    expect(call('search_assets', { query: 'zzzz', type: 'macro-area' })).toEqual({ total: 0, results: [] })
    expect(call('list_categories', { type: 'macro-area' }).categories).toEqual([
      { type: 'macro-area', category: 'Ripartizioni ISTAT', count: 5 },
    ])
    const detailed = call('get_macro_area', { macroArea: 'Isole' })
    expect(detailed).toMatchObject({ id: 'isole', istatCode: '5', regionCodes: ['19', '20'], license: 'CC-BY-4.0' })
    expect(detailed.attribution).toContain('ISTAT')
    expect(call('get_macro_area', { macroArea: 'isole', variant: 'detailed' })).toEqual(detailed)
    expect(parse(detailed.svg).querySelectorAll('path')).toHaveLength(2)
    const small = call('get_macro_area', { macroArea: '5', variant: 'small' })
    expect(parse(small.svg).querySelectorAll('path')).toHaveLength(1)
    expect(parse(small.svg).getAttribute('viewBox')).toBe('-2 -2 104 104')
  })

  it.each([
    ['province', 'Verbania', 'verbano-cusio-ossola'],
    ['province', 'Bergamo', 'bergamo'],
    ['province', 'Lanusei', 'ogliastra'],
    ['province', 'Milano', 'milano'],
    ['province', 'MI', 'milano'],
    ['province', 'Südtirol', 'bolzano-bozen'],
    ['island', 'Lampedusa', 'isole-pelagie'],
    ['island', 'Elba', 'elba'],
    ['island', 'Capri', 'capri'],
    ['island', 'Lipari', 'isole-eolie'],
    ['island', 'Ponza', 'isole-pontine'],
  ])('finds %s by %s', (type, query, name) => {
    expect(call('search_assets', { query, type }).results[0]).toMatchObject({ type, name })
  })

  it('returns province, island and national SVGs in both variants', () => {
    const province = (variant?: string) => call('get_province', { province: 'Verbania', variant })
    const island = (variant?: string) => call('get_island', { island: 'Lampedusa', variant })
    expect(province()).toMatchObject({ istatCode: '103', capitals: ['Verbania'], license: 'CC-BY-4.0' })
    expect(island()).toMatchObject({ slug: 'isole-pelagie', kind: 'archipelago', license: 'CC-BY-4.0' })
    for (const get of [province, island]) {
      const detailed = parse(get().svg)
      const small = parse(get('small').svg)
      expect(detailed.querySelector('path')?.getAttribute('d')).not.toBe(small.querySelector('path')?.getAttribute('d'))
      expect(small.getAttribute('viewBox')).toBe('-2 -2 104 104')
    }
    expect(call('get_italy').svg).toBe(italySvg())
    expect(call('get_italy', { variant: 'small' }).svg).toBe(italySvg({ variant: 'small' }))
    expect(call('search_assets', { type: 'island', query: 'Atlantide' })).toEqual({ total: 0, results: [] })
  })

  it('counts categories', () => {
    const { categories } = call('list_categories', { type: 'region' })
    expect(categories).toHaveLength(5)
    expect(categories.reduce((sum: number, c: { count: number }) => sum + c.count, 0)).toBe(20)
  })

  it.each([
    ['get_svg', {}],
    ['get_svg', { name: 'nope' }],
    ['get_region', { region: 'nope' }],
    ['get_region', { region: 'Lazio', variant: 'tiny' }],
    ['get_macro_area', {}],
    ['get_macro_area', { macroArea: 'nope' }],
    ['get_macro_area', { macroArea: 'Centro', variant: 'tiny' }],
    ['get_province', { province: 'nope' }],
    ['get_island', { island: 'nope' }],
    ['get_italy', { variant: 'tiny' }],
    ['search_assets', { type: 'font' }],
    ['search_assets', { limit: 0 }],
    ['search_assets', { query: 3 }],
  ])('returns a readable error for %s %o', (name, args) => {
    expect(call(name, args).error).toEqual(expect.any(String))
  })
})

describe('scripts/generate-catalog.mjs', () => {
  let out: string
  const json = (...path: string[]) => JSON.parse(readFileSync(join(out, ...path), 'utf8'))

  beforeAll(() => {
    out = mkdtempSync(join(tmpdir(), 'italia-svg-'))
    execFileSync(process.execPath, [join(root, 'scripts/generate-catalog.mjs'), out])
  })
  afterAll(() => rmSync(out, { recursive: true, force: true }))

  it('catalogues every asset with a file that exists', () => {
    const catalog = json('catalog.json')
    expect(catalog.counts).toEqual({ icons: iconAssets.length, brands: brandAssets.length + rasterBrandAssets.length, regions: 20, macroAreas: 5, provinces: 110, islands: 17 })
    for (const asset of [...catalog.icons, ...catalog.brands, ...catalog.regions, ...catalog.macroAreas, ...catalog.provinces, ...catalog.islands, catalog.italy]) {
      if (asset.format === 'png') {
        expect(existsSync(join(root, asset.pngPath)), asset.pngPath).toBe(true)
      } else {
        expect(existsSync(join(root, asset.svgPath)), asset.svgPath).toBe(true)
      }
      expect(asset.license).toEqual(expect.any(String))
    }
  })

  it('writes one shadcn item per graphic and two per map', () => {
    const { items } = json('registry', 'index.json')
    const names = items.map((i: { name: string }) => i.name)
    expect(new Set(names).size).toBe(iconAssets.length + brandAssets.length + rasterBrandAssets.length + 2 * (20 + 5 + 110 + 17 + 1))
    expect(readdirSync(join(out, 'registry')).sort()).toEqual(
      [...names.map((n: string) => `${n}.json`), 'index.json'].sort(),
    )
    const item = json('registry', 'region-toscana.json')
    expect(item).toMatchObject({ type: 'registry:component', meta: { license: 'CC-BY-4.0' } })
    expect(item.files[0].content).toMatch(/^import type .*\n\n\/\/ CC-BY-4\.0\. .*ISTAT.*\nexport function ToscanaRegion/)
  })

  it('catalogues each official PNG with an image component and no SVG URL', () => {
    const records = json('catalog.json').brands.filter((asset: { format?: string }) => asset.format === 'png')
    expect(records.map(({ name }: { name: string }) => name)).toEqual(rasterBrandAssets.map(({ name }) => name))
    for (const record of records) {
      expect(record).not.toHaveProperty('svgPath')
      expect(record).not.toHaveProperty('svgUrl')
      expect(record.pngUrl.endsWith(`/${record.pngPath}`)).toBe(true)
      const item = json('registry', `${record.registryName}.json`)
      expect(item.meta).toMatchObject({ format: 'png', pngPath: record.pngPath, pngUrl: record.pngUrl, source: record.source })
      expect(item.files[0].content).toContain('<img ')
      expect(item.files[0].content).toContain(record.pngUrl)
      expect(item.files[0].content).not.toContain('<svg')
    }
  })

  it('uses a dark registry backing for light PNG artwork without overriding caller styles', () => {
    for (const name of ['dalfilo', 'glasspoint', 'pando-labs', 'sava-health', 'spacepilot', 'yk-robotics']) {
      const { content } = json('registry', `brand-${name}.json`).files[0]
      expect(content).toContain('{ style, ...props }')
      expect(content).toMatch(/style=\{\{ backgroundColor: "#111827", .*\.\.\.style \}\}/)
    }
    expect(json('registry', 'brand-cyberkord.json').files[0].content).not.toContain('backgroundColor')
  })

  it('includes minimum widths in the catalog, get_svg and registry only for wide marks', () => {
    const catalog = json('catalog.json')
    for (const [name, minWidth] of [['sisley', 132], ['arduino', undefined]] as const) {
      for (const record of [
        brandAssets.find((asset) => asset.name === name),
        catalog.brands.find((asset: { name: string }) => asset.name === name),
        call('get_svg', { type: 'brand', name }),
        json('registry', `brand-${name}.json`).meta,
      ]) {
        if (minWidth === undefined) expect(record).not.toHaveProperty('minWidth')
        else expect(record).toHaveProperty('minWidth', minWidth)
      }
    }
  })

  it('links both variants of every map to SVGs and registry components', () => {
    const { regions, macroAreas, provinces, islands, italy } = json('catalog.json')
    for (const [type, assets] of [['region', regions], ['macro-area', macroAreas], ['province', provinces], ['island', islands], ['italy', [italy]]]) {
      for (const asset of assets) {
        const name = type === 'italy' ? 'italy' : `${type}-${asset.slug ?? asset.id}`
        expect(asset.registryName).toBe(name)
        expect(asset.smallRegistryName).toBe(`${name}-small`)
        for (const [path, url, registryName, registryUrl] of [
          [asset.svgPath, asset.svgUrl, asset.registryName, asset.registryUrl],
          [asset.smallSvgPath, asset.smallSvgUrl, asset.smallRegistryName, asset.smallRegistryUrl],
        ]) {
          expect(url).toMatch(new RegExp(`/${path}$`))
          expect(registryUrl).toContain(`/registry/${registryName}.json`)
          const svg = parse(readFileSync(join(root, path), 'utf8'))
          const item = json('registry', `${registryName}.json`)
          expect(item.files[0].content).toContain(`viewBox="${svg.getAttribute('viewBox')}"`)
          expect(item.files[0].content).toContain(`d="${svg.querySelector('path')!.getAttribute('d')}"`)
          if (svg.hasAttribute('style')) {
            expect(item.files[0].content).toContain('stroke="var(--italia-svg-map-stroke, #fff)"')
            expect(item.files[0].content).not.toContain(' style=')
          }
        }
      }
    }
  })

  it('distinguishes official brand assets from freely sourced logos', () => {
    const catalog = json('catalog.json')
    for (const [name, provider, geometryLicense, source, guidelines] of [
      ['scalapay', 'Official brand asset', 'Proprietary (no open license)', 'https://cdn.prod.website-files.com/614b9948e0cc06785c60efe7/629dcbf22bc48009ef78b672_Logo_Scalapay.svg'],
      ['spreaker', 'Simple Icons', 'CC0 1.0', 'https://www.spreaker.com'],
      ['arduino', 'Simple Icons', 'CC0 1.0', 'https://www.arduino.cc', 'https://www.arduino.cc/en/trademark'],
      ['depop', 'Wikimedia Commons', 'Public domain', 'https://commons.wikimedia.org/wiki/File:Depop_logo.svg'],
    ]) {
      const registry = json('registry', `brand-${name}.json`)
      for (const record of [
        registry.meta,
        catalog.brands.find((asset: { name: string }) => asset.name === name),
        call('get_svg', { type: 'brand', name }),
      ]) {
        expect(record).toMatchObject({
          provider, source, geometryLicense, license: geometryLicense,
          trademarkNotice: 'Protected trademark of the respective owner; nominative use only.',
        })
        if (guidelines) expect(record.guidelines).toBe(guidelines)
        else expect(record).not.toHaveProperty('guidelines')
      }
      if (name === 'scalapay') {
        expect(registry.meta.attribution).toContain('Included solely for nominative identification.')
        expect(registry.docs).toContain('Proprietary (no open license).')
      } else if (name === 'spreaker') {
        expect(registry.meta.attribution).not.toContain('Included solely for nominative identification.')
      } else if (name === 'depop') {
        expect(registry.meta.attribution).toContain('https://commons.wikimedia.org/wiki/File:Depop_logo.svg')
      }
    }
  })
})
