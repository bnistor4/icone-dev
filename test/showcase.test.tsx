// @vitest-environment jsdom
import { brands, rasterBrands } from '@icone-dev/brands'
import { icons } from '@icone-dev/icons'
import { getRegion, italySvg, macroAreaSvg, regions, regionSvg } from '@icone-dev/maps'
import * as municipalityMaps from '@icone-dev/maps/municipalities'
import * as provinceMaps from '@icone-dev/maps/provinces'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { crc32 } from 'node:zlib'
import { createElement, isValidElement, type FC, type ReactNode, type SVGProps } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import ts from 'typescript'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi, onTestFinished } from 'vitest'
import { App } from '../apps/showcase/src/App'
import { AssetGrid } from '../apps/showcase/src/components/AssetGrid'
import { Inspector } from '../apps/showcase/src/components/Inspector'
import { defaultAppearance } from '../apps/showcase/src/lib/appearance'
import { decodeAssetHash, encodeAssetHash } from '../apps/showcase/src/lib/assetShare'
import { brandSummaries, iconAssets, loadBrandCatalog } from '../apps/showcase/src/lib/assets'
import { brandAssets, rasterAssets } from '../apps/showcase/src/lib/brandGeometry'
import { buildAssetZip, loadRasterFiles } from '../apps/showcase/src/lib/bulkExport'
import { componentName, svgToJsx } from '../apps/showcase/src/lib/jsx'
import { createKits, kitSprite } from '../apps/showcase/src/lib/kits'
import { blankMap, decodeMapHash, encodeMapHash, paintPoster } from '../apps/showcase/src/lib/mapShare'
import { matches, rankSearch } from '../apps/showcase/src/lib/search'
import { defaultEffects } from '../apps/showcase/src/lib/settings'
import { assetVertical, assetVerticals, verticals } from '../apps/showcase/src/lib/verticals'
import { buildZip } from '../apps/showcase/src/lib/zip'

const flags = vi.hoisted(() => ({ effectsButton: true }))
vi.mock('../apps/showcase/src/lib/settings', async (importOriginal) => ({
  ...await importOriginal<typeof import('../apps/showcase/src/lib/settings')>(),
  get showEffectsButton() { return flags.effectsButton },
}))

afterEach(cleanup)
beforeAll(async () => { await loadBrandCatalog() })
afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})
beforeEach(() => {
  flags.effectsButton = true
  localStorage.clear()
  history.replaceState(null, '', '#all')
  document.documentElement.dataset.theme = 'light'
  delete document.documentElement.dataset.boot
})

describe('showcase boot', () => {
  const html = new DOMParser().parseFromString(readFileSync('apps/showcase/index.html', 'utf8'), 'text/html')
  const boot = new Function('document', 'localStorage', 'window', 'HTMLScriptElement', html.querySelector('#showcase-boot')!.textContent!)
  const moduleScriptElement = {
    prototype: { noModule: false },
    [Symbol.hasInstance]: (target: unknown) => target instanceof HTMLScriptElement,
  }

  it('starts loading in the stored theme and becomes ready when the showcase mounts', () => {
    localStorage.setItem('theme', 'graphite')
    const startupWindow = new EventTarget()
    boot(document, localStorage, startupWindow, moduleScriptElement)
    expect(document.documentElement.dataset).toMatchObject({ boot: 'loading', theme: 'graphite' })
    render(<App />)
    expect(document.documentElement.dataset.boot).toBe('ready')
    startupWindow.dispatchEvent(new Event('error'))
    expect(document.documentElement.dataset.boot).toBe('ready')
  })

  it('keeps a static fallback without JavaScript', () => {
    expect(html.documentElement.dataset.boot).toBeUndefined()
    expect(html.querySelector('#root > main > h1')?.textContent).toBe('icone.dev: loghi, icone e mappe SVG italiane open source')
    expect(html.querySelector('#root + .boot-loader')?.getAttribute('role')).toBe('status')
  })

  it('restores the fallback if the entry module fails to load, even when local storage is unavailable', () => {
    const blockedStorage = { getItem: () => { throw new Error('Storage blocked') } }
    boot(html, blockedStorage, new EventTarget(), moduleScriptElement)
    expect(html.documentElement.dataset.boot).toBe('loading')
    expect(html.documentElement.dataset.theme).toBe('porcelain')
    html.querySelector('script[type="module"]')!.dispatchEvent(new Event('error'))
    expect(html.documentElement.dataset.boot).toBeUndefined()
  })

  it('keeps the fallback available in a browser without module script support', () => {
    boot(document, localStorage, new EventTarget(), { prototype: {} })
    expect(document.documentElement.dataset.boot).toBeUndefined()
  })

  it.each(['error', 'unhandledrejection'])('restores the fallback after a window %s during startup', (type) => {
    const startupWindow = new EventTarget()
    boot(document, localStorage, startupWindow, moduleScriptElement)
    expect(document.documentElement.dataset.boot).toBe('loading')
    startupWindow.dispatchEvent(new Event(type))
    expect(document.documentElement.dataset.boot).toBeUndefined()
  })
})

const compile = (jsx: string, name: string) => {
  const { outputText, diagnostics } = ts.transpileModule(jsx, {
    reportDiagnostics: true,
    compilerOptions: { jsx: ts.JsxEmit.React, module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
  })
  expect(diagnostics).toEqual([])
  return new Function('React', `${outputText.replace('export function', 'function')}; return ${name}`)({
    createElement,
  }) as (props: object) => ReactNode
}

function blobBuffer(blob: Blob) {
  return new Promise<ArrayBuffer>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result as ArrayBuffer)
    reader.onerror = () => reject(reader.error)
    reader.readAsArrayBuffer(blob)
  })
}

async function zipFiles(blob: Blob, raw = new Map<string, Uint8Array>()) {
  expect(blob.type).toBe('application/zip')
  const buffer = await blobBuffer(blob)
  const view = new DataView(buffer)
  const u16 = (offset: number) => view.getUint16(offset, true)
  const u32 = (offset: number) => view.getUint32(offset, true)
  const bytes = (start: number, length: number) => new Uint8Array(buffer, start, length)
  const decoder = new TextDecoder()
  const end = view.byteLength - 22
  expect(u32(end)).toBe(0x06054b50)
  const files = new Map<string, string>()
  let central = u32(end + 16)
  expect(central + u32(end + 12)).toBe(end)
  for (let i = 0; i < u16(end + 10); i++) {
    expect(u32(central)).toBe(0x02014b50)
    expect(u16(central + 8) & 0x800).toBe(0x800)
    expect(u16(central + 10)).toBe(0)
    const nameLength = u16(central + 28)
    const path = decoder.decode(bytes(central + 46, nameLength))
    const local = u32(central + 42)
    expect(u32(local)).toBe(0x04034b50)
    expect(u16(local + 8)).toBe(0)
    expect(decoder.decode(bytes(local + 30, u16(local + 26)))).toBe(path)
    const data = bytes(local + 30 + u16(local + 26) + u16(local + 28), u32(local + 18))
    expect(crc32(data)).toBe(u32(central + 16))
    expect(crc32(data)).toBe(u32(local + 14))
    raw.set(path, data)
    files.set(path, decoder.decode(data))
    central += 46 + nameLength + u16(central + 30) + u16(central + 32)
  }
  expect(central).toBe(end)
  return files
}

const moka = { kind: 'icon', name: 'moka' } as const

describe('asset exports', () => {
  it('stores unmodified PNG bytes and trademark metadata beside vectors in ZIPs', async () => {
    const asset = rasterAssets.find(({ name }) => name === 'dalfilo')!
    const bytes = Uint8Array.from(readFileSync(join('packages', 'brands', asset.raster.pngPath)))
    const fetchStub = vi.fn<typeof fetch>().mockResolvedValueOnce(new Response(bytes)).mockResolvedValueOnce(new Response(null, { status: 404 }))
    vi.stubGlobal('fetch', fetchStub)
    try {
      expect(await loadRasterFiles([])).toEqual(new Map())
      const rasters = await loadRasterFiles([asset, asset])
      expect(fetchStub).toHaveBeenCalledExactlyOnceWith(asset.pngUrl)
      const raw = new Map<string, Uint8Array>()
      const files = await zipFiles(buildAssetZip([asset, iconAssets[0]], [], defaultAppearance, rasters), raw)
      expect(raw.get('brands/dalfilo.png')).toEqual(bytes)
      expect(files.has('brands/dalfilo.svg')).toBe(false)
      expect(JSON.parse(files.get('metadata.json')!).items[0]).toMatchObject({
        name: 'dalfilo', format: 'png', license: 'Proprietary (no open license)',
      })
      expect(files.get('NOTICE.md')).toContain('Dalfilo S.r.l.')
      expect(() => buildAssetZip([asset], [], defaultAppearance)).toThrow('Missing PNG bytes')
      await expect(loadRasterFiles([asset])).rejects.toThrow('Unable to fetch PNG')
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it('writes valid STORE records, including UTF-8 and empty archives, and rejects empty names', async () => {
    expect(await zipFiles(buildZip([{ path: 'città.svg', text: '<svg>Forlì</svg>' }]))).toEqual(
      new Map([['città.svg', '<svg>Forlì</svg>']]),
    )
    expect(await zipFiles(buildZip([]))).toEqual(new Map())
    expect(() => buildZip([{ path: '', text: 'test' }])).toThrow(RangeError)
  })

  it('includes asset metadata and relevant notices without duplicating selected assets', async () => {
    const icon = iconAssets.find(({ name }) => name === 'moka')!
    const brand = brandAssets(true).find(({ name }) => name === 'a2a')!
    const region = getRegion('lazio')!
    const appearance = { size: 48, stroke: 1.5, color: '#1F4BFF' }
    const files = await zipFiles(buildAssetZip([icon, brand, icon], [region, region], appearance))
    expect([...files.keys()]).toEqual([
      'icons/moka.svg', 'brands/a2a.svg', 'maps/lazio.svg', 'metadata.json', 'LICENSE', 'NOTICE.md', 'NOTICE-MAPS.md',
    ])
    expect(files.get('icons/moka.svg')).toContain('stroke="#1F4BFF"')
    expect(files.get('brands/a2a.svg')).toContain(`fill="${brand.brand!.hex}"`)
    expect(files.get('maps/lazio.svg')).toContain('<svg')
    expect(files.get('LICENSE')).toBe(readFileSync(join('packages', 'icons', 'LICENSE'), 'utf8'))
    expect(files.get('NOTICE.md')).toContain('# Trademarks / Marchi')
    expect(files.get('NOTICE-MAPS.md')).toContain('CC BY 4.0')
    expect(JSON.parse(files.get('metadata.json')!)).toMatchObject({ appearance, items: [
      { name: 'moka', kind: 'icon', license: 'MIT' },
      { name: 'a2a', kind: 'brand', license: brand.brand!.license, source: brand.brand!.source },
      { name: 'lazio', kind: 'map', id: 'IT-62', license: 'CC BY 4.0' },
    ] })
    expect([...(await zipFiles(buildAssetZip([icon], [], appearance))).keys()]).toEqual(['icons/moka.svg', 'metadata.json', 'LICENSE'])
    expect(JSON.parse((await zipFiles(buildAssetZip([], [], appearance))).get('metadata.json')!).items).toEqual([])
  })

  it('exports official brand provenance without presenting the provider as the license', async () => {
    const brand = brandAssets(true).find(({ name }) => name === 'velasca')!
    const files = await zipFiles(buildAssetZip([brand], [], defaultAppearance))
    const [entry] = JSON.parse(files.get('metadata.json')!).items
    expect(entry).toMatchObject({
      provider: 'Official brand asset',
      source: brand.brand!.source,
      license: 'Proprietary (no open license)',
      geometryLicense: 'Proprietary (no open license)',
      trademarkNotice: 'Protected trademark of the respective owner; nominative use only.',
    })
    expect(entry).not.toHaveProperty('guidelines')
  })

  it('exports minimum widths in ZIP metadata only for wide marks', async () => {
    const assets = brandAssets(true).filter(({ name }) => name === 'sisley' || name === 'arduino')
    const files = await zipFiles(buildAssetZip(assets, [], defaultAppearance))
    const { items } = JSON.parse(files.get('metadata.json')!) as { items: { name: string }[] }
    expect(items.find(({ name }) => name === 'sisley')).toHaveProperty('minWidth', 132)
    const compact = items.find(({ name }) => name === 'arduino')
    expect(compact).toBeDefined()
    expect(compact).not.toHaveProperty('minWidth')
  })

  it('round-trips icon and monochrome brand settings and rejects malformed hashes', () => {
    const appearance = { size: 32, stroke: 1.5, color: '#1F4BFF' }
    const hash = encodeAssetHash(moka, appearance)
    expect(hash).toBe('#asset?kind=icon&name=moka&size=32&stroke=1.5&color=%231F4BFF')
    expect(decodeAssetHash(hash)).toEqual({ ...moka, appearance, official: true })
    const brand = { kind: 'brand', name: 'ferrari' } as const
    expect(decodeAssetHash(encodeAssetHash(brand, defaultAppearance, false))).toEqual(
      { ...brand, appearance: defaultAppearance, official: false },
    )
    for (const invalid of [
      '', '#icons', '#maps?s=bad', hash.replace('icon', 'map'), hash.replace('moka', 'Moka'),
      hash.replace('32', '15'), hash.replace('32', '65'), hash.replace('32', '32.5'),
      hash.replace('1.5', '0'), hash.replace('1.5', '2.75'), hash.replace('%231F4BFF', '%231F4'),
    ]) expect(decodeAssetHash(invalid)).toBeNull()
  })
})

describe('official PNG brands in the showcase', () => {
  it('renders both contrast backings and offers the original download without SVG or colour controls', () => {
    const white = rasterAssets.find(({ name }) => name === 'dalfilo')!
    const dark = rasterAssets.find(({ name }) => name === 'cyberkord')!
    const onOpen = vi.fn()
    const { unmount } = render(<AssetGrid assets={[white, dark]} effects={defaultEffects} getAppearance={() => defaultAppearance}
      selection={new Set()} onToggleSelection={vi.fn()} onOpen={onOpen} onFeedback={vi.fn()} />)
    expect(screen.getAllByText('PNG ufficiale')).toHaveLength(2)
    expect(screen.getByRole('img', { name: white.title }).parentElement?.dataset.backing).toBe('dark')
    expect(screen.getByRole('img', { name: dark.title }).parentElement?.dataset.backing).toBe('light')
    expect(screen.queryByRole('button', { name: /Copia SVG|Copia JSX/i })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Anteprima Dalfilo' }))
    expect(onOpen).toHaveBeenCalledWith(white)
    unmount()
    const onClose = vi.fn()
    render(<Inspector asset={white} appearance={defaultAppearance} official toast={null} onFeedback={vi.fn()} onClose={onClose} />)
    const inspector = within(screen.getByRole('dialog', { name: white.title }))
    expect(inspector.getByText('PNG ufficiale')).toBeDefined()
    expect(inspector.getByText(/Marchio protetto/)).toBeDefined()
    expect(inspector.getByRole('img').getAttribute('src')).toBe(white.pngUrl)
    const download = inspector.getByRole('link', { name: 'Scarica PNG' })
    expect(download.getAttribute('href')).toBe(white.pngUrl)
    expect(download.getAttribute('download')).toBe('dalfilo.png')
    expect(inspector.queryByRole('button', { name: /SVG|JSX|monocromatica/i })).toBeNull()
    fireEvent.click(inspector.getByRole('button', { name: 'Chiudi' }))
    expect(onClose).toHaveBeenCalledOnce()
  })
})

describe('componentName', () => {
  it.each([
    ['como-1907', 'Como1907Icon'],
    ['serie-1-finale', 'Serie1FinaleIcon'],
    ['1907-como', 'Svg1907ComoIcon'],
    ['alta-velocita', 'AltaVelocitaIcon'],
    ['', 'Icon'],
  ])('converts "%s" to %s', (slug, expected) => {
    expect(componentName(slug, 'Icon')).toBe(expected)
  })
})

describe('svgToJsx', () => {
  const all = [...icons, ...brands, { name: 'italy', svg: italySvg() }]

  it.each(all)('$name compiles to a component that renders and forwards props', ({ name, svg }) => {
    const component = componentName(name, 'Icon')
    const Component = compile(svgToJsx(svg, component), component)
    expect(isValidElement(Component({}))).toBe(true)
    const html = renderToStaticMarkup(createElement(Component as FC<{ className: string }>, { className: 'x' }))
    expect(html).toMatch(/^<svg [^>]*class="x"/)
  })

  it('camel-cases presentation attributes', () => {
    const jsx = svgToJsx(icons[0].svg, 'A')
    expect(jsx).toContain('strokeWidth="2"')
    expect(jsx).not.toContain('stroke-width')
  })

  it('keeps data attributes', () => {
    expect(svgToJsx(italySvg(), 'A')).toContain('data-name=')
  })

  it('allows the map stroke and style to be overridden independently', () => {
    const Map = compile(svgToJsx(italySvg(), 'Map'), 'Map') as FC<SVGProps<SVGSVGElement>>
    const html = renderToStaticMarkup(createElement(Map, { stroke: 'none', style: { color: 'red' } }))
    const svg = new DOMParser().parseFromString(html, 'image/svg+xml').documentElement
    expect(svg.getAttribute('stroke')).toBe('none')
    expect(svg.getAttribute('style')).toBe('color:red')
  })
})

describe('search', () => {
  it('ignores case, accents and word order', () => {
    expect(matches('CITTA alta', ['Alta velocità', 'Città'])).toBe(true)
    expect(matches('pizza roma', ['pizza'])).toBe(false)
    expect(matches('', ['anything'])).toBe(true)
  })

  it.each([
    ['bank', 'banca'], ['train', 'treni'], ['football', 'calcio'],
    ['health', 'sanità'], ['coffee', 'caffè'], ['hospital', 'ospedale'],
  ])('matches %s and %s in both directions', (english, italian) => {
    expect(matches(english, [italian])).toBe(true)
    expect(matches(italian, [english])).toBe(true)
    expect(matches(`${english} roma`, [italian, 'Milano'])).toBe(false)
  })

  it('finds espresso coffee without matching express delivery', () => {
    const searchFor = (query: string) => iconAssets
      .filter((icon) => matches(query, [icon.name, icon.title, icon.category, ...icon.tags]))
      .map((icon) => icon.name)
    expect(searchFor('coffee')).toEqual(expect.arrayContaining(['moka', 'espresso', 'cappuccino']))
    expect(searchFor('coffee')).not.toContain('corriere-espresso')
    expect(searchFor('corriere espresso')).toContain('corriere-espresso')
  })

  it('finds ’nduja using a straight apostrophe', () => {
    const icon = iconAssets.find(({ name }) => name === 'burnia-nduja')!
    const fields = [icon.name, icon.title, icon.category, ...icon.tags]
    expect(matches("'nduja", fields)).toBe(true)
    expect(matches('nduja', fields)).toBe(true)
    expect(matches("'nduja toscana", fields)).toBe(false)
  })

  it('orders exact titles, aliases, title words, then tags and returns nothing for unmatched queries', () => {
    const entries = [
      { name: 'tag', title: 'Football Club', tags: ['AC Milan'], category: 'Sport' },
      { name: 'word', title: 'Stadio AC Milan', tags: [], category: 'Sport' },
      { name: 'alias', title: 'Rossoneri', aliases: ['AC Milan'], tags: [], category: 'Sport' },
      { name: 'exact', title: 'AC Milan', tags: [], category: 'Sport' },
    ]
    const search = (query: string) => rankSearch(query, entries, (entry) => entry).map(({ name }) => name)
    expect(search('A.C. Milan')).toEqual(['exact', 'alias', 'word', 'tag'])
    expect(search('   ')).toEqual(['tag', 'word', 'alias', 'exact'])
    expect(search('Milan Parma')).toEqual([])
  })
})

describe('verticals', () => {
  it('assigns every current icon and brand to a valid use case', () => {
    const assets = [...iconAssets, ...brandAssets(true)]
    expect(new Set(assets.flatMap(assetVerticals))).toEqual(new Set(verticals))
    for (const [name, vertical] of [
      ['iban', 'Finanza'], ['spid', 'Pagamenti & PA'], ['football', 'Sport'],
      ['violino', 'Media & Cultura'], ['farmacia', 'Sanità'],
      ['dare-precedenza', 'Trasporti'], ['taralli', 'Food & DOP'],
      ['calza-befana', 'Media & Cultura'], ['pioggia', 'Territorio'],
      ['pagamento-contactless', 'Pagamenti & PA'],
      ['capsula', 'Sanità'], ['municipio', 'Pagamenti & PA'], ['autobus-urbano', 'Trasporti'],
      ['contatore-gas', 'Territorio'], ['fascicolo-sanitario', 'Sanità'],
      ['casco-sicurezza', 'Pagamenti & PA'], ['sedia-a-rotelle', 'Pagamenti & PA'],
      ['biblioteca', 'Media & Cultura'],
    ]) {
      expect(assetVertical(assets.find((asset) => asset.name === name)!)).toBe(vertical)
    }
  })

  it('lists Italian startup brands under their sector and under Startup italiane', () => {
    const assets = [...iconAssets, ...brandAssets(true), ...rasterAssets]
    const verticalsOf = (name: string) => assetVerticals(assets.find((asset) => asset.name === name)!)
    expect(verticalsOf('moneyfarm')).toEqual(['Finanza', 'Startup italiane'])
    expect(verticalsOf('exein')).toEqual(['Marchi & Lifestyle', 'Startup italiane'])
    expect(verticalsOf('dataimed')).toEqual(['Sanità', 'Startup italiane'])
    expect(verticalsOf('newcleo')).toEqual(['Marchi & Lifestyle', 'Startup italiane'])
    expect(verticalsOf('qsensato')).toEqual(['Marchi & Lifestyle', 'Startup italiane'])
    expect(verticalsOf('flaskk')).toEqual(['Food & DOP', 'Startup italiane'])
    for (const name of ['notion', 'vercel', 'scalestack', 'netsec', 'enel', 'moka', 'airtable', 'classiq', 'traveltribe', 'workgroup']) {
      expect(verticalsOf(name)).not.toContain('Startup italiane')
    }
    for (const name of ['illimity', 'micthera', 'voismart', 'yoox']) {
      expect(verticalsOf(name)).not.toContain('Startup italiane')
    }
    expect(assets.filter((asset) => assetVerticals(asset).includes('Startup italiane'))).toHaveLength(120)
    expect(verticalsOf('dalfilo')).toContain('Startup italiane')
    for (const name of ['eloelo', 'glasspoint', 'palm-health', 'sava-health', 'picadvanced', 'stemdo', 'qiyang-technology', 'fannal-electronics', 'roborank']) {
      expect(verticalsOf(name)).not.toContain('Startup italiane')
    }
  })

  it('lists raster health brands under Sanità regardless of startup status', () => {
    const verticalsOf = (name: string) => assetVerticals(rasterAssets.find((asset) => asset.name === name)!)
    expect(verticalsOf('teiacare')).toEqual(['Sanità', 'Startup italiane'])
    expect(verticalsOf('mmi')).toEqual(['Sanità', 'Startup italiane'])
    expect(verticalsOf('nouscom')).toEqual(['Sanità'])
  })
})

describe('map sharing', () => {
  it('round-trips Unicode, blank maps and rejects invalid hashes', () => {
    const state = { title: 'Città d’Italia 🇮🇹', fills: { 'IT-62': '#1f4bff' }, legend: { '#1f4bff': 'Già visitata' } }
    const hash = encodeMapHash(state)
    expect(hash).toMatch(/^#maps\?s=[a-z0-9_-]+$/i)
    expect(decodeMapHash(hash)).toEqual(state)
    expect(decodeMapHash(encodeMapHash(blankMap))).toEqual(blankMap)
    expect(decodeMapHash('#maps?s=invalid!')).toBeNull()
    expect(decodeMapHash('#maps?s=bm90LWpzb24')).toBeNull()
    expect(decodeMapHash('#icons')).toBeNull()
    const invalid = { title: '', fills: { 'IT-62': 'url(https://example.com/)', unknown: '#111111' }, legend: {} }
    expect(decodeMapHash(encodeMapHash(invalid))).toEqual(blankMap)
  })

  it('exports valid SVG with a default title and escapes title and legend', () => {
    const blank = paintPoster(blankMap).svg
    expect(blank).toContain('La mia mappa d’Italia')
    const { svg } = paintPoster({ title: '<Italia & isole>', fills: { 'IT-62': '#1f4bff' }, legend: { '#1f4bff': '<Visitate>' } })
    const doc = new DOMParser().parseFromString(svg, 'image/svg+xml')
    expect(doc.querySelector('parsererror')).toBeNull()
    expect(doc.querySelector('title')?.textContent).toBe('<Italia & isole>')
    expect(doc.querySelector('[id="IT-62"]')?.getAttribute('fill')).toBe('#1f4bff')
    expect(svg).toContain('&lt;Visitate&gt;')
    expect(doc.querySelector('a')?.getAttribute('aria-label')).toBe('icone.dev')
    expect(doc.querySelector('a')?.getAttribute('href')).toBe('https://icone.dev')
  })

  it.each(['地図'.repeat(25), '🇮🇹'.repeat(20), 'W'.repeat(70)])('fits a wide poster title inside the canvas', (title) => {
    const { svg } = paintPoster({ ...blankMap, title })
    const doc = new DOMParser().parseFromString(svg, 'image/svg+xml')
    const heading = doc.querySelector('text')
    expect(heading?.textContent).toBe(title)
    expect(heading?.getAttribute('text-anchor')).toBe('middle')
    expect(heading?.children.length).toBeGreaterThan(1)
    expect(heading?.children.length).toBeLessThanOrEqual(3)
    expect(doc.querySelector('[textLength], [lengthAdjust]')).toBeNull()
  })
})

describe('kit sprites', () => {
  it('lays out every symbol as a visible reference in the SVG viewport', () => {
    for (const kit of createKits(brandAssets(true))) {
      const svg = new DOMParser().parseFromString(kitSprite(kit), 'image/svg+xml')
      const root = svg.documentElement
      const width = Number(root.getAttribute('width'))
      const height = Number(root.getAttribute('height'))
      expect(root.getAttribute('viewBox')).toBe(`0 0 ${width} ${height}`)
      const uses = [...root.querySelectorAll('svg > use')]
      expect(uses.map((use) => use.getAttribute('href'))).toEqual(kit.assets.map(({ id }) => `#${id}`))
      expect(new Set(uses.map((use) => `${use.getAttribute('x')},${use.getAttribute('y')}`)).size).toBe(uses.length)
      for (const use of uses) {
        const [x, y, w, h] = ['x', 'y', 'width', 'height'].map((attr) => Number(use.getAttribute(attr)))
        expect(w).toBeGreaterThan(0)
        expect(h).toBeGreaterThan(0)
        expect(x).toBeGreaterThan(0)
        expect(y).toBeGreaterThan(0)
        expect(x + w).toBeLessThan(width)
        expect(y + h).toBeLessThan(height)
        expect(root.querySelector(`defs > symbol[id="${use.getAttribute('href')!.slice(1)}"]`)?.hasAttribute('viewBox')).toBe(true)
      }
    }
  })

  it('keeps an empty sprite valid without generating references', () => {
    const svg = new DOMParser().parseFromString(kitSprite({ id: 'empty', title: '', description: '', assets: [] }), 'image/svg+xml')
    expect(svg.querySelector('parsererror')).toBeNull()
    expect(svg.documentElement.localName).toBe('svg')
    expect(Number(svg.documentElement.getAttribute('width'))).toBeGreaterThan(0)
    expect(Number(svg.documentElement.getAttribute('height'))).toBeGreaterThan(0)
    expect(svg.querySelector('svg > use')).toBeNull()
  })

  it('keeps the map geometry attribution inside the Regions sprite only', () => {
    for (const kit of createKits(brandAssets(true))) {
      const svg = new DOMParser().parseFromString(kitSprite(kit), 'image/svg+xml')
      expect(svg.querySelector('parsererror')).toBeNull()
      const attribution = Array.from(svg.documentElement.childNodes).find((node) => node.nodeType === Node.COMMENT_NODE)
      if (kit.id === 'regioni-italia') {
        expect(attribution?.textContent).toContain('© ISTAT (https://www.istat.it/)')
        expect(attribution?.textContent).toContain('https://github.com/openpolis/geojson-italy')
        expect(attribution?.textContent).toContain('CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/)')
        expect(attribution?.textContent).toContain('Modified: simplified, small islands removed, reprojected to Web Mercator.')
      } else {
        expect(attribution).toBeUndefined()
      }
    }
  })
})

describe('showcase', () => {
  const user = () => userEvent.setup()
  const downloads = () => {
    const createObjectURL = vi.fn((_blob: Blob) => 'blob:italia-svg')
    vi.stubGlobal('URL', class extends URL {
      static createObjectURL = createObjectURL
      static revokeObjectURL = vi.fn()
    })
    const files: string[] = []
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      files.push(this.download)
    })
    return { files, createObjectURL }
  }

  it('exports filtered sections and a mixed selection across tabs, then clears the selection', async () => {
    const u = user()
    const { files, createObjectURL } = downloads()
    render(<App />)
    const search = screen.getByRole('searchbox', { name: 'Cerca' })
    fireEvent.change(search, { target: { value: 'moka' } })
    await u.click(screen.getByRole('button', { name: 'Scarica ZIP icone' }))
    expect([...(await zipFiles(createObjectURL.mock.calls[0][0])).keys()]).toEqual([
      'icons/moka.svg', 'icons/cappuccino.svg', 'icons/espresso.svg', 'icons/tiramisu.svg', 'metadata.json', 'LICENSE',
    ])
    await u.click(screen.getByRole('button', { name: 'Seleziona Moka per ZIP' }))
    expect(screen.queryByRole('dialog')).toBeNull()

    fireEvent.change(search, { target: { value: 'ferrari' } })
    await u.click(within(screen.getByRole('navigation', { name: 'Sezioni catalogo' })).getByRole('button', { name: /^Brand \d/ }))
    await u.click(screen.getByRole('button', { name: 'Seleziona Ferrari per ZIP' }))
    await u.click(screen.getByRole('button', { name: 'Scarica ZIP brand' }))
    expect((await zipFiles(createObjectURL.mock.calls[1][0])).has('NOTICE.md')).toBe(true)
    expect((await zipFiles(createObjectURL.mock.calls[1][0])).has('LICENSE')).toBe(false)

    fireEvent.change(search, { target: { value: 'lazio' } })
    await u.click(screen.getByRole('button', { name: /^Mappe \d/ }))
    await u.click(screen.getByRole('button', { name: 'Seleziona Lazio per ZIP' }))
    expect(within(screen.getByRole('list', { name: 'Regioni italiane' }))
      .getByRole('button', { name: 'Lazio', pressed: false })).toBeDefined()
    await u.click(screen.getByRole('button', { name: 'Scarica ZIP mappe (1)' }))
    expect([...(await zipFiles(createObjectURL.mock.calls[2][0])).keys()]).toEqual(['maps/lazio.svg', 'metadata.json', 'NOTICE-MAPS.md'])
    await u.click(screen.getByRole('button', { name: 'Scarica ZIP (3)' }))
    expect([...(await zipFiles(createObjectURL.mock.calls[3][0])).keys()]).toEqual([
      'icons/moka.svg', 'brands/ferrari.svg', 'maps/lazio.svg', 'metadata.json', 'LICENSE', 'NOTICE.md', 'NOTICE-MAPS.md',
    ])
    expect(files).toEqual(['icone.dev-icone.zip', 'icone.dev-brand.zip', 'icone.dev-mappe.zip', 'icone.dev-selezione.zip'])
    await u.click(screen.getByRole('button', { name: 'Deseleziona' }))
    expect(screen.queryByRole('complementary', { name: 'Selezione per ZIP' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Seleziona Lazio per ZIP', pressed: false })).toBeDefined()
    createObjectURL.mockImplementationOnce(() => { throw new Error('Failed download') })
    await u.click(screen.getByRole('button', { name: 'Scarica ZIP mappe (1)' }))
    expect(screen.getByRole('status').textContent).toBe('Impossibile scaricare lo ZIP')
  })

  it('copies the registry command, AI prompt and share link for the active asset', async () => {
    const u = user()
    vi.stubGlobal('isSecureContext', true)
    history.replaceState(null, '', encodeAssetHash(moka, { size: 32, stroke: 1.5, color: '#1F4BFF' }))
    render(<App />)
    const inspector = within(screen.getByRole('dialog', { name: 'Moka' }))
    const command = 'npx shadcn@latest add https://raw.githubusercontent.com/bnistor4/icone-dev/main/registry/icon-moka.json'
    expect(inspector.getByText(command)).toBeDefined()
    await u.click(inspector.getByRole('button', { name: 'Copia comando shadcn' }))
    expect(await navigator.clipboard.readText()).toBe(command)
    await u.click(inspector.getByRole('button', { name: '48px' }))
    await u.click(inspector.getByRole('button', { name: 'Copia prompt per agenti AI' }))
    const prompt = await navigator.clipboard.readText()
    for (const text of ['Moka', command, "import { moka } from '@icone-dev/icons'", '48px', '1.5', '#1F4BFF', '<svg']) {
      expect(prompt).toContain(text)
    }
    await u.click(inspector.getByRole('button', { name: 'Copia link' }))
    const link = new URL(await navigator.clipboard.readText())
    expect(link.search).toBe('')
    expect(decodeAssetHash(link.hash)).toMatchObject({ ...moka, appearance: { size: 48, stroke: 1.5, color: '#1F4BFF' } })
    expect(inspector.getByRole('status').textContent).toBe('Copiato negli appunti')
    await u.click(inspector.getByRole('button', { name: 'Chiudi' }))
    await u.click(screen.getByRole('button', { name: 'Anteprima A2A' }))
    const brandInspector = within(screen.getByRole('dialog', { name: 'A2A' }))
    await u.click(brandInspector.getByRole('button', { name: 'Copia prompt per agenti AI' }))
    const brandPrompt = await navigator.clipboard.readText()
    expect(brandPrompt).toContain('Fornitore geometria: Wikimedia Commons')
    expect(brandPrompt).toContain('Fonte: https://commons.wikimedia.org/')
    expect(brandPrompt).toContain('Licenza geometria: Pubblico dominio')
    expect(brandPrompt).toContain('Avviso marchio: Marchio protetto del rispettivo titolare; solo uso nominativo.')
    expect(brandPrompt).not.toContain('Linee guida:')
    expect(brandPrompt).not.toContain('Spessore:')
    vi.spyOn(navigator.clipboard, 'writeText').mockRejectedValueOnce(new Error('Denied'))
    await u.click(brandInspector.getByRole('button', { name: 'Copia link' }))
    expect(brandInspector.getByRole('status').textContent).toBe('Impossibile copiare negli appunti')
  })

  it('restores asset appearance on load and hashchange, ignoring unknown asset names', async () => {
    const u = user()
    const first = { size: 32, stroke: 1.5, color: '#1F4BFF' }
    history.replaceState(null, '', encodeAssetHash(moka, first))
    render(<App />)
    const dialog = screen.getByRole('dialog', { name: 'Moka' })
    expect(dialog.querySelector('.preview-sizes svg')?.getAttribute('width')).toBe('32')
    expect(dialog.querySelector('.preview-sizes svg')?.getAttribute('stroke')).toBe('#1F4BFF')
    expect(dialog.querySelector('.preview-sizes svg')?.getAttribute('stroke-width')).toBe('1.5')
    await u.click(within(dialog).getByRole('button', { name: '48px' }))
    history.replaceState(null, '', encodeAssetHash(moka, { ...first, size: 64 }))
    fireEvent(window, new HashChangeEvent('hashchange'))
    expect(dialog.querySelector('.preview-sizes svg')?.getAttribute('width')).toBe('64')
    history.replaceState(null, '', '#icons')
    fireEvent(window, new HashChangeEvent('hashchange'))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(within(screen.getByRole('navigation', { name: 'Sezioni catalogo' })).getByRole('button', { name: /^Icone /, current: 'page' })).toBeDefined()
    history.replaceState(null, '', encodeAssetHash({ ...moka, name: 'non-esiste' }, first))
    fireEvent(window, new HashChangeEvent('hashchange'))
    expect(screen.queryByRole('dialog')).toBeNull()
    history.replaceState(null, '', encodeAssetHash({ kind: 'brand', name: 'ferrari' }, first, false))
    fireEvent(window, new HashChangeEvent('hashchange'))
    expect(screen.getByRole('dialog', { name: 'Ferrari' }).querySelector('.preview-sizes svg')?.getAttribute('fill')).toBe('#1F4BFF')
  })

  it('downloads a PNG at the active size with a visible fallback color and reports canvas errors', async () => {
    const u = user()
    const { files, createObjectURL } = downloads()
    const drawImage = vi.fn()
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({ drawImage } as unknown as CanvasRenderingContext2D)
    const toBlob = vi.spyOn(HTMLCanvasElement.prototype, 'toBlob')
      .mockImplementation((done) => done(new Blob([], { type: 'image/png' })))
    vi.stubGlobal('Image', class {
      onload?: () => void
      set src(_: string) { queueMicrotask(() => this.onload?.()) }
    })
    history.replaceState(null, '', encodeAssetHash(moka, { ...defaultAppearance, stroke: 1.5 }))
    render(<App />)
    const inspector = within(screen.getByRole('dialog', { name: 'Moka' }))
    await u.click(inspector.getByRole('button', { name: 'Scuro' }))
    await u.click(inspector.getByRole('button', { name: '48px' }))
    const computedStyle = window.getComputedStyle.bind(window)
    vi.spyOn(window, 'getComputedStyle').mockImplementation((element, pseudo) =>
      element.matches('.inspector-preview') ? { color: '' } as CSSStyleDeclaration : computedStyle(element, pseudo))
    await u.click(inspector.getByRole('button', { name: 'Scarica .png' }))
    expect(drawImage).toHaveBeenCalledWith(expect.anything(), 0, 0, 48, 48)
    expect(files).toEqual(['moka.png'])
    const svg = new TextDecoder().decode(await blobBuffer(createObjectURL.mock.calls[0][0]))
    expect(svg).toContain('stroke="#FFFFFF"')
    expect(svg).toContain('stroke-width="1.5"')
    toBlob.mockImplementationOnce((done) => done(null))
    await u.click(inspector.getByRole('button', { name: 'Scarica .png' }))
    expect(inspector.getByRole('status').textContent).toBe('Impossibile scaricare il PNG')
    expect(files).toEqual(['moka.png'])
  })

  it.each([
    ['Chiaro', 'light', '#1b1b1c', 'rgb(27, 27, 28)'],
    ['Scuro', 'dark', '#f4f4fa', 'rgb(244, 244, 250)'],
    ['Scacchiera', 'checker', '#f4f4fa', 'rgb(244, 244, 250)'],
  ])('uses the %s preview ink when exporting an asset without a custom color', async (label, stage, ink, computedInk) => {
    const u = user()
    const { createObjectURL } = downloads()
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext')
      .mockReturnValue({ drawImage: vi.fn() } as unknown as CanvasRenderingContext2D)
    vi.spyOn(HTMLCanvasElement.prototype, 'toBlob')
      .mockImplementation((done) => done(new Blob([], { type: 'image/png' })))
    vi.stubGlobal('Image', class {
      onload?: () => void
      set src(_: string) { queueMicrotask(() => this.onload?.()) }
    })
    localStorage.setItem('theme', 'graphite')
    history.replaceState(null, '', encodeAssetHash(moka, defaultAppearance))
    render(<App />)
    const dialog = screen.getByRole('dialog', { name: 'Moka' })
    const inspector = within(dialog)
    await u.click(inspector.getByRole('button', { name: label }))
    const preview = dialog.querySelector<HTMLDivElement>('.inspector-preview')!
    const css = document.createElement('style')
    css.textContent = `[data-theme="graphite"] .inspector-preview[data-stage="${stage}"] { color: ${ink} }`
    document.head.append(css)
    try {
      await u.click(inspector.getByRole('button', { name: 'Scarica .png' }))
      const svg = new TextDecoder().decode(await blobBuffer(createObjectURL.mock.calls[0][0]))
      expect(getComputedStyle(preview).color).toBe(computedInk)
      expect(svg).toContain(`stroke="${computedInk}"`)
    } finally {
      css.remove()
    }
  })

  it('filters Italian startups without removing them from their sector', async () => {
    const u = user()
    render(<App />)
    const categories = within(screen.getByRole('complementary', { name: 'Categorie' }))
    await u.click(categories.getByRole('button', { name: 'Startup italiane 120' }))
    expect(screen.getByLabelText('Anteprima Moneyfarm')).toBeDefined()
    expect(screen.getByLabelText('Anteprima Dalfilo')).toBeDefined()
    expect(screen.queryByLabelText('Anteprima Notion')).toBeNull()
    await u.click(categories.getByRole('button', { name: /^Finanza / }))
    expect(screen.getByLabelText('Anteprima Moneyfarm')).toBeDefined()
  })

  it('finds Italian startups by the category name', async () => {
    const u = user()
    render(<App />)
    await u.type(screen.getByLabelText('Cerca'), 'Startup italiane')
    const categories = within(screen.getByRole('complementary', { name: 'Categorie' }))
    expect(categories.getByRole('button', { name: 'Startup italiane 120' })).toBeDefined()
    expect(screen.getByLabelText('Anteprima Moneyfarm')).toBeDefined()
    expect(screen.queryByLabelText('Anteprima Notion')).toBeNull()
  })

  it('uses both the asset type and vertical while updating search counts', async () => {
    const u = user()
    render(<App />)
    const categories = within(screen.getByRole('complementary', { name: 'Categorie' }))
    await u.click(categories.getByRole('button', { name: /^Sport / }))
    expect(screen.getByLabelText('Anteprima Juventus')).toBeDefined()
    expect(screen.queryByLabelText('Anteprima Pizza')).toBeNull()
    await u.type(screen.getByLabelText('Cerca'), 'football')
    expect(screen.getByLabelText('Anteprima Juventus')).toBeDefined()
    expect(categories.getByRole('button', { name: 'Food & DOP 0' })).toBeDefined()
    await u.click(within(screen.getByRole('navigation', { name: 'Sezioni catalogo' })).getByRole('button', { name: /^Brand / }))
    expect(categories.getByRole('button', { name: /^Sport /, pressed: true })).toBeDefined()
    expect(screen.queryByRole('heading', { name: 'Icone' })).toBeNull()
    expect(screen.getByLabelText('Anteprima Juventus')).toBeDefined()
  })

  it('shows four kits and copies or downloads their SVG sprites', async () => {
    const u = user()
    const { files, createObjectURL } = downloads()
    vi.stubGlobal('isSecureContext', true)
    render(<App />)
    const section = within(screen.getByRole('region', { name: 'Kits' }))
    for (const title of ['Checkout Italia', 'PA & SPID', 'Serie A', 'Regioni d’Italia']) {
      expect(section.getByRole('heading', { name: title })).toBeDefined()
    }
    await u.click(section.getByRole('button', { name: 'Copia SVG Checkout Italia' }))
    const svg = new DOMParser().parseFromString(await navigator.clipboard.readText(), 'image/svg+xml')
    expect(svg.querySelector('parsererror')).toBeNull()
    expect(svg.querySelectorAll('symbol')).toHaveLength(8)
    expect(svg.querySelector('symbol#brand-satispay')?.hasAttribute('viewBox')).toBe(true)
    await u.click(section.getByRole('button', { name: 'Copia SVG Regioni d’Italia' }))
    expect(await navigator.clipboard.readText()).toContain('<!-- Region geometry © ISTAT')
    await u.click(section.getByRole('button', { name: 'Scarica .svg (regioni-italia.svg, Regioni d’Italia)' }))
    expect(files).toEqual(['regioni-italia.svg'])
    createObjectURL.mockImplementationOnce(() => { throw new Error('Unavailable') })
    const download = section.getByRole('button', { name: 'Scarica .svg (regioni-italia.svg, Regioni d’Italia)' })
    await u.click(download)
    expect(download.textContent).toBe('Errore')
    expect(download.classList.contains('failed')).toBe(true)
    expect(screen.getByRole('status').textContent).toBe('Impossibile scaricare regioni-italia.svg')
  })

  it.each([
    ['Checkout Italia', 'checkout-italia.svg', 8, 'brand-bancomat'],
    ['PA & SPID', 'pa-spid.svg', 7, 'brand-spid'],
    ['Serie A', 'serie-a.svg', 8, 'brand-ac-milan'],
    ['Regioni d’Italia', 'regioni-italia.svg', 6, 'map-italia'],
  ] as const)('explains and confirms both export actions for %s', async (title, filename, count, firstId) => {
    const u = user()
    const { files } = downloads()
    vi.stubGlobal('isSecureContext', true)
    render(<App />)
    const section = within(screen.getByRole('region', { name: 'Kits' }))
    const card = within(section.getByRole('heading', { name: title }).closest('article')!)
    const toast = screen.getByRole('status')
    const copy = card.getByRole('button', { name: `Copia SVG ${title}` })
    const download = card.getByRole('button', { name: `Scarica .svg (${filename}, ${title})` })

    expect(section.getByText('Copia tutte le icone del kit o scaricale in un unico file SVG.')).toBeDefined()
    expect(card.getByText(`${count} icone · ${filename}`)).toBeDefined()
    expect(copy.textContent).toBe('Copia SVG')
    expect(download.textContent).toBe('Scarica .svg')
    expect(card.queryByRole('status')).toBeNull()
    expect(toast.textContent).toBe('')

    await u.click(copy)
    const sprite = new DOMParser().parseFromString(await navigator.clipboard.readText(), 'image/svg+xml')
    expect(sprite.querySelector('parsererror')).toBeNull()
    expect(sprite.documentElement.localName).toBe('svg')
    expect(sprite.querySelectorAll('svg > defs > symbol')).toHaveLength(count)
    expect(sprite.querySelector('symbol')?.id).toBe(firstId)
    expect(copy.textContent).toBe('Copiato ✓')
    expect(copy.querySelector('[aria-live="polite"]')?.textContent).toBe('Copiato ✓')
    expect(card.queryByRole('status')).toBeNull()
    expect(toast.textContent).toBe('')

    await u.click(download)
    expect(files).toEqual([filename])
    expect(download.textContent).toBe('Scaricato ✓')
    expect(download.querySelector('[aria-live="polite"]')?.textContent).toBe('Scaricato ✓')
    expect(download.classList.contains('copied')).toBe(true)
    expect(card.queryByRole('status')).toBeNull()
    expect(toast.textContent).toBe('')

    await waitFor(() => expect(download.textContent).toBe('Scarica .svg'), { timeout: 2000 })
  })

  const levelButton = (name: string) => within(screen.getByRole('group', { name: 'Livello territoriale' })).getByRole('button', { name })

  it('keeps the national stage in place while progressively loading and retrying territory geometry', async () => {
    let reject!: (error: Error) => void
    const provinces = vi.spyOn(provinceMaps, 'loadProvinces').mockImplementationOnce(() => new Promise((_, fail) => { reject = fail }))
    const municipalities = vi.spyOn(municipalityMaps, 'loadMunicipalities').mockRejectedValueOnce(new Error('Unavailable'))
    history.replaceState(null, '', '#maps')
    render(<App />)
    const national = screen.getByRole('group', { name: 'Mappa delle regioni italiane' })
    const search = screen.getByRole('searchbox', { name: 'Cerca' })
    const heading = screen.getByRole('heading', { name: 'Mappa delle regioni' })
    const zip = () => screen.queryByRole('button', { name: 'Scarica ZIP mappe (20)' })
    expect(zip()).toHaveProperty('disabled', false)
    expect(national.querySelectorAll('path[data-level="regions"]')).toHaveLength(20)
    fireEvent.click(levelButton('Province'))
    expect(heading.textContent).toBe('Mappa delle province')
    expect(zip()).toBeNull()
    expect(national.getAttribute('aria-label')).toBe('Mappa delle province italiane')
    expect(national.getAttribute('viewBox')).toBe('0 0 600 780')
    expect(screen.getByText('Caricamento confini…').getAttribute('role')).toBe('status')
    reject(new Error('Unavailable'))
    expect(await screen.findByText('Impossibile caricare alcuni confini.')).toBeDefined()
    fireEvent.click(screen.getByRole('button', { name: 'Riprova' }))
    await waitFor(() => expect(national.querySelectorAll('path[data-level="provinces"]')).toHaveLength(provinceMaps.provinceMetadata.length))
    expect(provinces.mock.calls.filter(([code]) => code === regions[0].istatCode)).toHaveLength(2)
    expect(national.querySelectorAll('path[data-level="provinces"][data-region-code="20"]')).toHaveLength(8)
    expect(national.querySelector('path[data-id="province-058"]')?.parentElement?.getAttribute('transform'))
      .toMatch(/^translate\([\d.]+ [\d.]+\) scale\([\d.]+\)$/)
    expect(screen.queryByRole('alert')).toBeNull()

    fireEvent.click(levelButton('Comuni'))
    expect(heading.textContent).toBe('Mappa dei comuni')
    expect(zip()).toBeNull()
    expect(national.getAttribute('aria-label')).toBe('Mappa dei comuni italiani')
    expect(national.querySelector('path[tabindex="0"]')).toBeNull()
    expect(await screen.findByText('Impossibile caricare alcuni confini.')).toBeDefined()
    fireEvent.click(screen.getByRole('button', { name: 'Riprova' }))
    await waitFor(() => expect(national.querySelectorAll('path[data-level="municipalities"]')).toHaveLength(7896))
    expect(municipalities.mock.calls.filter(([code]) => code === regions[0].istatCode)).toHaveLength(2)
    expect(national.querySelector('path[data-id="municipality-058091"]')?.getAttribute('vector-effect')).toBe('non-scaling-stroke')
    expect(national.querySelector('path[data-id="municipality-058091"]')?.parentElement?.getAttribute('transform'))
      .toMatch(/^translate\([\d.]+ [\d.]+\) scale\([\d.]+\)$/)
    expect(screen.getByRole('searchbox', { name: 'Cerca' })).toBe(search)
    expect(screen.queryByRole('button', { name: /Torna alle|^(Regione|Provincia) / })).toBeNull()
    expect(screen.queryByRole('group', { name: 'Macro-area ISTAT' })).toBeNull()
    expect(document.activeElement).not.toBe(national)
    fireEvent.click(levelButton('Regioni'))
    expect(heading.textContent).toBe('Mappa delle regioni')
    expect(zip()).toHaveProperty('disabled', false)
    expect(national.getAttribute('aria-label')).toBe('Mappa delle regioni italiane')
    expect(screen.getByRole('group', { name: 'Macro-area ISTAT' })).toBeDefined()
  })

  it('lists, filters, frames, and exports provinces without changing the national map', async () => {
    history.replaceState(null, '', '#maps')
    const u = user()
    vi.stubGlobal('isSecureContext', true)
    render(<App />)
    fireEvent.click(screen.getByRole('button', { name: 'Nord-Ovest' }))
    fireEvent.click(levelButton('Province'))
    const map = screen.getByRole('group', { name: 'Mappa delle province italiane' })
    await waitFor(() => expect(map.querySelectorAll('path[data-level="provinces"]')).toHaveLength(provinceMaps.provinceMetadata.length))
    const list = within(screen.getByRole('list', { name: 'Province italiane' }))
    expect(list.getAllByRole('listitem')).toHaveLength(provinceMaps.provinceMetadata.length)
    expect(within(map).getByRole('button', { name: 'Gallura Nord-Est Sardegna' })).toBeDefined()
    const paths = within(map).getAllByRole('button')
    expect(paths.filter((path) => path.getAttribute('tabindex') === '0')).toEqual([paths[0]])
    paths[0].focus()
    fireEvent.keyDown(paths[0], { key: 'End' })
    expect(document.activeElement).toBe(paths.at(-1))
    expect(paths.filter((path) => path.getAttribute('tabindex') === '0')).toEqual([paths.at(-1)])

    const filter = screen.getByRole('searchbox', { name: 'Cerca province' })
    fireEvent.change(filter, { target: { value: 'Atlantide' } })
    expect(screen.getByText('0 province')).toBeDefined()
    expect(screen.getByText('Nessun territorio corrisponde ai filtri.')).toBeDefined()
    fireEvent.change(filter, { target: { value: 'Roma' } })
    const row = list.getByRole('button', { name: /Roma.*RM.*Lazio/ })
    fireEvent.click(row)
    expect(row.getAttribute('aria-pressed')).toBe('true')
    expect(within(map).getByRole('button', { name: 'Roma', pressed: true })).toBeDefined()
    expect(map.getAttribute('viewBox')).toBe('0 0 600 780')
    expect(screen.queryByText('100%')).toBeNull()
    const panel = within(screen.getByRole('region', { name: 'Provincia selezionata' }))
    expect(panel.getByText('Città metropolitana · RM · ISTAT 058 · Lazio')).toBeDefined()
    await u.click(panel.getByRole('button', { name: 'SVG provincia' }))
    const svg = new DOMParser().parseFromString(await navigator.clipboard.readText(), 'image/svg+xml')
    expect(svg.querySelector('path#province-058')).not.toBeNull()
    expect(svg.querySelector('metadata')?.textContent).toContain('CC BY 4.0')
    fireEvent.click(levelButton('Regioni'))
    expect(screen.getByRole('button', { name: 'Nord-Ovest', pressed: true })).toBeDefined()
  })

  it('bounds the municipality list, filters it, and exports the selected municipality', async () => {
    history.replaceState(null, '', '#maps')
    const u = user()
    const { files, createObjectURL } = downloads()
    vi.stubGlobal('isSecureContext', true)
    render(<App />)
    fireEvent.click(levelButton('Comuni'))
    const mapElement = screen.getByRole('group', { name: 'Mappa dei comuni italiani' })
    await waitFor(() => expect(mapElement.querySelectorAll('path[data-level="municipalities"]')).toHaveLength(7896))
    const municipalityPaths = mapElement.querySelectorAll<SVGPathElement>('path[role="button"]')
    expect(municipalityPaths).toHaveLength(7896)
    expect(Array.from(mapElement.querySelectorAll('path[tabindex="0"]'))).toEqual([municipalityPaths[0]])
    act(() => municipalityPaths[0].focus())
    fireEvent.keyDown(municipalityPaths[0], { key: 'ArrowRight' })
    expect(document.activeElement).toBe(municipalityPaths[1])
    expect(Array.from(mapElement.querySelectorAll('path[tabindex="0"]'))).toEqual([municipalityPaths[1]])
    fireEvent.keyDown(municipalityPaths[1], { key: 'Enter' })
    expect(municipalityPaths[1].getAttribute('aria-pressed')).toBe('true')
    fireEvent.click(screen.getByRole('button', { name: 'Deseleziona comune' }))
    expect(screen.getByText('7896 comuni').getAttribute('aria-live')).toBe('polite')
    const list = within(screen.getByRole('list', { name: 'Comuni italiani' }))
    expect(list.getAllByRole('listitem')).toHaveLength(120)
    const search = screen.getByRole('searchbox', { name: 'Cerca comuni' })
    fireEvent.change(search, { target: { value: 'Atlantide' } })
    expect(screen.getByText('0 comuni')).toBeDefined()
    expect(screen.getByText('Nessun territorio corrisponde ai filtri.')).toBeDefined()
    expect(list.queryAllByRole('listitem')).toHaveLength(0)
    fireEvent.change(search, { target: { value: '058091' } })
    expect(screen.getByText('1 comune')).toBeDefined()
    const roma = list.getByRole('button', { name: /Roma.*RM.*Lazio/ })
    const path = mapElement.querySelector('path[data-id="municipality-058091"]')!
    fireEvent.click(path)
    expect(roma.getAttribute('aria-pressed')).toBe('true')
    expect(path.classList.contains('is-selected')).toBe(true)
    const panel = within(screen.getByRole('region', { name: 'Comune selezionato' }))
    fireEvent.click(panel.getByRole('button', { name: 'Deseleziona comune' }))
    fireEvent.click(roma)
    expect(screen.queryByText('100%')).toBeNull()
    expect(panel.getByText('Roma (RM) · ISTAT 058091 · Lazio')).toBeDefined()
    await u.click(panel.getByRole('button', { name: 'SVG comune' }))
    const svg = await navigator.clipboard.readText()
    const parsed = new DOMParser().parseFromString(svg, 'image/svg+xml')
    expect(parsed.querySelector('path#municipality-058091')?.getAttribute('data-province-code')).toBe('058')
    expect(parsed.querySelector('metadata')?.textContent).toContain('CC BY 4.0')
    await u.click(panel.getByRole('button', { name: 'JSX comune' }))
    expect(await navigator.clipboard.readText()).toBe(svgToJsx(svg, 'Municipality058091Map'))
    await u.click(panel.getByRole('button', { name: 'Scarica SVG' }))
    expect(files).toEqual(['municipality-058091.svg'])
    expect(new TextDecoder().decode(await blobBuffer(createObjectURL.mock.calls[0][0]))).toBe(svg)
    createObjectURL.mockImplementationOnce(() => { throw new Error('Unavailable') })
    fireEvent.click(panel.getByRole('button', { name: 'Scarica SVG' }))
    expect(screen.getByRole('status').textContent).toBe('Impossibile scaricare il comune')
    fireEvent.click(screen.getByRole('button', { name: 'Azzera filtro elenco' }))
    expect(list.getAllByRole('listitem')).toHaveLength(120)
  })

  it('pans to an offscreen territory when moving keyboard focus without changing zoom or selection', () => {
    history.replaceState(null, '', '#maps')
    render(<App />)
    const map = screen.getByRole('group', { name: 'Mappa delle regioni italiane' })
    const paths = within(map).getAllByRole('button')
    const transform = () => map.querySelector('.map-viewport')?.getAttribute('transform')
    act(() => paths[0].focus())
    const fullMap = transform()
    fireEvent.keyDown(paths[0], { key: 'End' })
    expect(transform()).toBe(fullMap)

    fireEvent.click(screen.getByRole('button', { name: 'Zoom in' }))
    fireEvent.click(screen.getByRole('button', { name: 'Zoom in' }))
    const zoomed = transform()
    fireEvent.keyDown(paths.at(-1)!, { key: 'Home' })
    expect(document.activeElement).toBe(paths[0])
    expect(paths[0].getAttribute('aria-pressed')).toBe('false')
    expect(transform()).not.toBe(zoomed)
    expect(screen.getByText('225%')).toBeDefined()
    const [, x, y] = transform()!.match(/^translate\(([^ ]+) ([^)]+)\)/)!
    const [left, top, width, height] = regions[0].viewBox.split(' ').map(Number)
    expect(left * 2.25 + Number(x)).toBeGreaterThanOrEqual(0)
    expect(top * 2.25 + Number(y)).toBeGreaterThanOrEqual(0)
    expect((left + width) * 2.25 + Number(x)).toBeLessThanOrEqual(600)
    expect((top + height) * 2.25 + Number(y)).toBeLessThanOrEqual(780)
    fireEvent.click(screen.getByRole('button', { name: 'Indietro' }))
    expect(screen.getByText('150%')).toBeDefined()
    fireEvent.click(screen.getByRole('button', { name: 'Zoom in' }))
    expect(transform()).toBe(zoomed)
    expect(document.activeElement).toBe(paths[0])
    fireEvent.keyDown(paths[0], { key: 'Home' })
    expect(transform()).not.toBe(zoomed)
  })

  it('reveals the roving tab stop after Back without discarding forward history', async () => {
    history.replaceState(null, '', '#maps')
    const u = user()
    render(<App />)
    const map = screen.getByRole('group', { name: 'Mappa delle regioni italiane' })
    const firstRegion = within(map).getAllByRole('button')[0]
    const viewport = map.querySelector('.map-viewport')!
    await u.click(screen.getByRole('button', { name: 'Zoom in' }))
    await u.click(screen.getByRole('button', { name: 'Zoom in' }))
    const zoomed = viewport.getAttribute('transform')
    await u.click(screen.getByRole('button', { name: 'Zoom in' }))
    const furtherZoomed = viewport.getAttribute('transform')
    await u.click(screen.getByRole('button', { name: 'Indietro' }))
    expect(viewport.getAttribute('transform')).toBe(zoomed)
    await u.tab({ shift: true })
    expect(document.activeElement).toBe(firstRegion)
    expect(viewport.getAttribute('transform')).not.toBe(zoomed)
    expect(screen.getByText('225%')).toBeDefined()
    expect(firstRegion.getAttribute('aria-pressed')).toBe('false')
    await u.click(screen.getByRole('button', { name: 'Avanti' }))
    expect(viewport.getAttribute('transform')).toBe(furtherZoomed)
  })

  it('keeps viewport, level, and selection in navigable history', async () => {
    history.replaceState(null, '', '#maps')
    render(<App />)
    const map = screen.getByRole('group', { name: 'Mappa delle regioni italiane' })
    vi.spyOn(map, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 600, 780))
    const transform = () => map.querySelector('.map-viewport')?.getAttribute('transform')
    const navigation = within(screen.getByRole('group', { name: 'Navigazione mappa' }))
    const button = (name: string) => navigation.getByRole('button', { name })
    const back = button('Indietro')
    const forward = button('Avanti')
    expect(back).toHaveProperty('disabled', true)
    expect(forward).toHaveProperty('disabled', true)
    expect(button('Zoom out')).toHaveProperty('disabled', true)
    expect(button('Ripristina')).toHaveProperty('disabled', true)
    expect(fireEvent.wheel(map, { deltaY: 100 })).toBe(true)
    expect(navigation.getByText('100%')).toBeDefined()
    expect(map.querySelector('.map-viewport')?.getAttribute('data-interacting')).toBe('false')
    expect(back).toHaveProperty('disabled', true)
    fireEvent.click(button('Zoom in'))
    expect(navigation.getByText('150%')).toBeDefined()
    const zoomed = transform()
    fireEvent.pointerDown(map, { pointerId: 1, pointerType: 'mouse', button: 0, clientX: 300, clientY: 390 })
    fireEvent.pointerMove(map, { pointerId: 1, pointerType: 'mouse', clientX: 340, clientY: 410 })
    fireEvent.pointerUp(map, { pointerId: 1, pointerType: 'mouse', clientX: 340, clientY: 410 })
    const panned = transform()
    expect(panned).not.toBe(zoomed)
    fireEvent.click(back)
    expect(transform()).toBe(zoomed)
    fireEvent.click(forward)
    expect(transform()).toBe(panned)
    const lazio = within(map).getByRole('button', { name: 'Lazio' })
    fireEvent.pointerDown(lazio, { pointerId: 1, pointerType: 'mouse', button: 0, clientX: 300, clientY: 390 })
    fireEvent.pointerMove(lazio, { pointerId: 1, pointerType: 'mouse', clientX: 302, clientY: 390 })
    fireEvent.pointerUp(lazio, { pointerId: 1, pointerType: 'mouse', clientX: 302, clientY: 390 })
    fireEvent.click(lazio)
    expect(lazio.getAttribute('aria-pressed')).toBe('true')
    expect(transform()).toBe(panned)
    fireEvent.click(levelButton('Province'))
    expect(navigation.getByText('100%')).toBeDefined()
    fireEvent.click(back)
    expect(transform()).toBe(panned)
    expect(within(map).getByRole('button', { name: 'Lazio', pressed: true })).toBeDefined()
    fireEvent.click(button('Ripristina'))
    expect(navigation.getByText('100%')).toBeDefined()
    expect(within(map).getByRole('button', { name: 'Lazio', pressed: false })).toBeDefined()
    expect(forward).toHaveProperty('disabled', true)
    fireEvent.doubleClick(map, { clientX: 300, clientY: 390 })
    expect(navigation.getByText('160%')).toBeDefined()
    fireEvent.click(button('Zoom out'))
    expect(navigation.getByText('107%')).toBeDefined()
    expect(fireEvent.wheel(map, { deltaY: -500, clientX: 300, clientY: 390 })).toBe(false)
    expect(navigation.getByText('290%')).toBeDefined()
    await waitFor(() => expect(map.querySelector('.map-viewport')?.getAttribute('data-interacting')).toBe('false'))
    fireEvent.click(back)
    expect(navigation.getByText('107%')).toBeDefined()
  })

  it('paints and clears regions, exports SVG, copies a URL and resets the draft', async () => {
    const u = user()
    const { files, createObjectURL } = downloads()
    vi.stubGlobal('isSecureContext', true)
    history.replaceState(null, '', '#maps')
    render(<App />)
    const paint = screen.getByRole('button', { name: 'Colora la tua mappa d’Italia' })
    await u.click(paint)
    const map = within(screen.getByRole('group', { name: 'Mappa delle regioni italiane' }))
    const lazio = map.getByRole('button', { name: 'Lazio' })
    const list = within(screen.getByRole('list', { name: 'Regioni italiane' }))
    const lazioList = list.getByRole('button', { name: 'Lazio', pressed: false })
    expect(screen.getByText('Colora una regione per aggiungere una voce.')).toBeDefined()
    fireEvent.click(lazioList)
    expect(lazio.style.fill).toBe('rgb(31, 75, 255)')
    expect(map.getByRole('button', { name: 'Lazio', pressed: true })).toBe(lazio)
    expect(list.getByRole('button', { name: 'Lazio', pressed: true })).toBe(lazioList)
    fireEvent.keyDown(lazio, { key: 'Enter' })
    expect(lazio.style.fill).toBe('')
    expect(map.getByRole('button', { name: 'Lazio', pressed: false })).toBe(lazio)
    expect(list.getByRole('button', { name: 'Lazio', pressed: false })).toBe(lazioList)
    const studio = within(screen.getByRole('region', { name: 'Personalizza la mappa' }))
    const title = studio.getByRole('textbox', { name: 'Titolo della mappa' })
    expect(title).toHaveProperty('value', '')
    expect(title.getAttribute('aria-describedby')).toBe(screen.getByText('Facoltativo. Compare sopra la mappa e nei file SVG e PNG.').id)
    const customColor = studio.getByRole('button', { name: 'Colore personalizzato', expanded: false })
    expect(customColor.textContent).toBe('')
    expect(customColor.querySelector('svg')).toBeNull()
    expect(customColor.hasAttribute('data-custom-selected')).toBe(false)
    expect(customColor.previousElementSibling?.lastElementChild).toBe(studio.getByRole('button', { name: '#334155' }))
    await u.click(customColor)
    expect(studio.getByRole('button', { name: 'Colore personalizzato', expanded: true })).toBe(customColor)
    const hex = studio.getByRole('textbox', { name: 'Colore HEX' })
    fireEvent.change(hex, { target: { value: 'invalid' } })
    fireEvent.keyDown(hex, { key: 'Enter' })
    expect(hex.getAttribute('aria-invalid')).toBe('true')
    expect(customColor.hasAttribute('data-custom-selected')).toBe(false)
    expect(studio.getByRole('button', { name: '#1F4BFF', pressed: true })).toBeDefined()
    fireEvent.change(hex, { target: { value: '#123456' } })
    fireEvent.keyDown(hex, { key: 'Enter' })
    await u.keyboard('{Escape}')
    expect(studio.getByRole('button', { name: 'Colore personalizzato', expanded: false })).toBe(customColor)
    expect(customColor.hasAttribute('data-custom-selected')).toBe(true)
    fireEvent.click(lazio)
    expect(lazio.style.fill).toBe('rgb(18, 52, 86)')
    await u.click(studio.getByRole('button', { name: 'Colore personalizzato' }))
    await u.click(studio.getByRole('button', { name: 'Predefinito', pressed: false }))
    expect(customColor.hasAttribute('data-custom-selected')).toBe(false)
    expect(studio.getByRole('button', { name: '#1F4BFF', pressed: true })).toBeDefined()
    await u.keyboard('{Escape}')
    fireEvent.click(lazio)
    expect(lazio.style.fill).toBe('rgb(31, 75, 255)')
    fireEvent.click(lazio)
    expect(lazio.style.fill).toBe('')
    await u.click(studio.getByRole('button', { name: '#1F4BFF' }))
    fireEvent.click(lazio)
    fireEvent.change(screen.getByLabelText('Titolo della mappa'), { target: { value: 'Giro d’Italia' } })
    expect(screen.getByRole('heading', { name: 'Giro d’Italia' })).toBeDefined()
    fireEvent.change(screen.getByLabelText('Etichetta #1f4bff'), { target: { value: 'Visitata' } })
    await u.click(screen.getByRole('switch', { name: 'Tema scuro' }))
    await u.click(screen.getByRole('button', { name: 'Scarica SVG' }))
    expect(files).toEqual(['mappa-italia.svg'])
    expect(createObjectURL).toHaveBeenCalledWith(expect.objectContaining({ type: 'image/svg+xml;charset=utf-8' }))
    expect(new TextDecoder().decode(await blobBuffer(createObjectURL.mock.calls[0][0]))).toContain('fill="#0e0e0f"')
    expect(screen.getByRole('status').textContent).toBe('Download SVG avviato')
    createObjectURL.mockImplementationOnce(() => { throw new Error('Unavailable') })
    await u.click(screen.getByRole('button', { name: 'Scarica SVG' }))
    expect(screen.getByRole('status').textContent).toBe('Impossibile scaricare la mappa SVG')
    await u.click(screen.getByRole('button', { name: 'Copia link' }))
    const url = new URL(await navigator.clipboard.readText())
    expect(decodeMapHash(url.hash)).toEqual({ title: 'Giro d’Italia', fills: { 'IT-62': '#1f4bff' }, legend: { '#1f4bff': 'Visitata' } })
    await u.click(screen.getByRole('button', { name: 'Reimposta mappa' }))
    expect(screen.getByLabelText('Titolo della mappa')).toHaveProperty('value', '')
    expect(screen.queryByRole('heading', { name: 'Giro d’Italia' })).toBeNull()
    expect(lazio.style.fill).toBe('')
  })

  it('hydrates shared maps on load and hashchange and supports PNG export', async () => {
    const u = user()
    const { files, createObjectURL } = downloads()
    const drawImage = vi.fn()
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({ drawImage } as unknown as CanvasRenderingContext2D)
    vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((done) => done(new Blob([], { type: 'image/png' })))
    vi.stubGlobal('Image', class {
      onload?: () => void
      set src(_: string) { queueMicrotask(() => this.onload?.()) }
    })
    const blueLazio = { title: 'A Roma', fills: { 'IT-62': '#1f4bff' }, legend: {} }
    history.replaceState(null, '', encodeMapHash(blueLazio))
    render(<App />)
    expect(screen.getByRole('button', { name: /^Mappe /, current: 'page' })).toBeDefined()
    expect(screen.getByRole('button', { name: 'Colora la tua mappa d’Italia', pressed: true })).toBeDefined()
    expect(screen.getByLabelText('Titolo della mappa')).toHaveProperty('value', 'A Roma')
    const second = { ...blankMap, title: 'A Venezia' }
    history.replaceState(null, '', encodeMapHash(second))
    fireEvent(window, new HashChangeEvent('hashchange'))
    expect(screen.getByLabelText('Titolo della mappa')).toHaveProperty('value', 'A Venezia')
    await u.click(screen.getByRole('switch', { name: 'Tema scuro' }))
    await u.click(screen.getByRole('button', { name: 'Scarica PNG' }))
    const { width, height } = paintPoster(second)
    expect(drawImage).toHaveBeenCalledWith(expect.anything(), 0, 0, width * 2, height * 2)
    expect(files).toEqual(['mappa-italia.png'])
    expect(new TextDecoder().decode(await blobBuffer(createObjectURL.mock.calls[0][0]))).toContain('fill="#0e0e0f"')
    expect(screen.getByRole('status').textContent).toBe('Download PNG avviato')
    vi.mocked(HTMLCanvasElement.prototype.toBlob).mockImplementationOnce((done) => done(null))
    await u.click(screen.getByRole('button', { name: 'Scarica PNG' }))
    expect(screen.getByRole('status').textContent).toBe('Impossibile scaricare la mappa PNG')
  })

  it('renders the live catalog and focuses search with the keyboard shortcut', async () => {
    const u = user()
    render(<App />)
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('icone.dev')
    expect(screen.getByText(`${icons.length + brands.length + rasterBrands.length} asset`)).toBeDefined()
    expect(screen.getByRole('link', { name: /Esplora catalogo/ })).toBeDefined()
    await u.keyboard('/')
    expect(document.activeElement).toBe(screen.getByLabelText('Cerca'))
    await u.click(screen.getByRole('button', { name: 'Apri ricerca' }))
    expect(document.activeElement).toBe(screen.getByLabelText('Cerca'))
    expect(screen.getByRole('complementary', { name: 'Categorie' })).toBeDefined()
  })

  it('closes the mobile category drawer when opening search from the header or keyboard', async () => {
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: query === '(max-width: 767px)' }))
    const u = user()
    render(<App />)
    const toggle = screen.getByRole('button', { name: 'Mostra o nascondi categorie' })
    const search = screen.getByLabelText('Cerca')
    await u.click(toggle)
    expect(screen.getByRole('complementary', { name: 'Categorie' })).toBeDefined()
    await u.click(screen.getByRole('button', { name: 'Apri ricerca' }))
    expect(toggle.getAttribute('aria-expanded')).toBe('false')
    expect(document.activeElement).toBe(search)
    await u.click(toggle)
    expect(screen.getByRole('complementary', { name: 'Categorie' })).toBeDefined()
    await u.keyboard('/')
    expect(toggle.getAttribute('aria-expanded')).toBe('false')
    expect(document.activeElement).toBe(search)
  })

  it('closes the mobile category drawer on selection and when tapping outside', async () => {
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: query === '(max-width: 767px)' }))
    const u = user()
    render(<App />)
    const toggle = screen.getByRole('button', { name: 'Mostra o nascondi categorie' })
    await u.click(toggle)
    const categories = within(screen.getByRole('complementary', { name: 'Categorie' }))
    await u.click(categories.getByRole('button', { name: /^Sport / }))
    expect(screen.queryByRole('complementary', { name: 'Categorie' })).toBeNull()
    expect(screen.getByLabelText('Anteprima Juventus')).toBeDefined()
    expect(screen.queryByLabelText('Anteprima Pizza')).toBeNull()
    await u.click(toggle)
    await u.click(screen.getByRole('button', { name: 'Chiudi categorie' }))
    expect(toggle.getAttribute('aria-expanded')).toBe('false')
    expect(document.activeElement).toBe(toggle)
  })

  it('opens and focuses the map from the mobile topbar even when the catalog has no matches', async () => {
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: query === '(max-width: 767px)' }))
    const u = user()
    render(<App />)
    const search = screen.getByRole('searchbox', { name: 'Cerca' })
    await u.type(search, 'zzzz')
    expect(screen.queryByRole('heading', { name: 'Mappa delle regioni' })).toBeNull()

    const jump = screen.getByRole('button', { name: 'Mappa' })
    await u.click(jump)
    const heading = screen.getByRole('heading', { name: 'Mappa delle regioni' })
    expect(document.activeElement).toBe(heading)
    expect(search).toHaveProperty('value', '')
    expect(location.hash).toBe('#maps')
    expect(screen.queryByRole('heading', { name: 'Kits' })).toBeNull()
    expect(screen.queryByRole('heading', { name: 'Icone' })).toBeNull()
    expect(screen.queryByRole('heading', { name: 'Brand' })).toBeNull()

    const scrollIntoView = vi.fn()
    Object.assign(heading, { scrollIntoView })
    await u.click(jump)
    expect(scrollIntoView).toHaveBeenCalledWith({ behavior: 'smooth' })
    expect(document.activeElement).toBe(heading)
  })

  it('toggles mobile appearance filters and removes them entirely in the map tab', async () => {
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: query === '(max-width: 767px)' }))
    const u = user()
    render(<App />)
    const filters = screen.getByRole('button', { name: 'Filtri' })
    const row = document.getElementById(filters.getAttribute('aria-controls')!)
    expect(filters.getAttribute('aria-expanded')).toBe('false')
    expect(row?.dataset.expanded).toBe('false')
    await u.click(filters)
    expect(filters.getAttribute('aria-expanded')).toBe('true')
    expect(row?.dataset.expanded).toBe('true')
    await u.click(filters)
    expect(row?.dataset.expanded).toBe('false')

    await u.click(screen.getByRole('button', { name: /^Mappe / }))
    expect(screen.queryByRole('button', { name: 'Filtri' })).toBeNull()
    expect(screen.queryByRole('slider', { name: 'Size' })).toBeNull()
    expect(screen.queryByRole('group', { name: 'Colori' })).toBeNull()
    expect(screen.getByRole('searchbox', { name: 'Cerca' })).toBeDefined()
  })

  it('keeps chroma edges without a selector and collapses or reopens the categories', async () => {
    const u = user()
    render(<App />)
    expect(screen.queryByRole('group', { name: 'Bordi' })).toBeNull()
    expect(document.documentElement.dataset.edges).toBeUndefined()
    const toggle = screen.getByRole('button', { name: 'Mostra o nascondi categorie' })
    await u.click(toggle)
    expect(screen.queryByRole('complementary', { name: 'Categorie' })).toBeNull()
    await u.click(toggle)
    expect(screen.getByRole('complementary', { name: 'Categorie' })).toBeDefined()
  })

  it('replaces the static homepage fallback and keeps the collection links available', () => {
    const html = readFileSync(join(import.meta.dirname, '../apps/showcase/index.html'), 'utf8')
    const { body } = new DOMParser().parseFromString(html, 'text/html')
    const container = body.querySelector<HTMLElement>('#root')!
    document.body.append(container)
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('icone.dev: loghi, icone e mappe SVG italiane open source')

    render(<App />, { container })

    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('icone.dev')
    const footer = within(container.querySelector('footer.site-footer')!)
    expect(footer.getByText('icone.dev')).toBeDefined()
    expect(footer.getByRole('link', { name: 'Bandiera italiana' }).getAttribute('href')).toBe('./bandiera-italia-svg/')
    expect(footer.getByRole('link', { name: 'Loghi Serie A' }).getAttribute('href')).toBe('./loghi-serie-a-svg/')
    expect(footer.getByRole('link', { name: 'Loghi di moda e motori' }).getAttribute('href')).toBe('./loghi-moda-motori-italiani-svg/')
    expect(footer.getByRole('link', { name: 'Registry shadcn' }).getAttribute('href')).toBe('./icone-shadcn-italia/')
  })

  it('filters instantly across icons, brands and regions', async () => {
    const u = user()
    render(<App />)
    await u.type(screen.getByLabelText('Cerca'), 'ferrari')
    expect(screen.getByLabelText('Anteprima Ferrari')).toBeDefined()
    expect(screen.queryByLabelText('Anteprima Pizza')).toBeNull()
    expect(screen.queryByRole('region', { name: 'Mappa delle regioni' })).toBeNull()

    await u.clear(screen.getByLabelText('Cerca'))
    await u.type(screen.getByLabelText('Cerca'), 'toscana')
    const map = within(screen.getByRole('group', { name: 'Mappa delle regioni italiane' }))
    expect(map.getByRole('button', { name: 'Toscana', pressed: false })).toBeDefined()

    await u.clear(screen.getByLabelText('Cerca'))
    await u.type(screen.getByLabelText('Cerca'), 'zzzz')
    expect(screen.getByText(/Nessun risultato/)).toBeDefined()
    await u.click(screen.getByRole('button', { name: 'Reimposta filtri' }))
    expect(screen.getByLabelText('Cerca')).toHaveProperty('value', '')
    expect(screen.getByLabelText('Anteprima Pizza')).toBeDefined()
    expect(location.hash).toBe('#all')
  })

  it('syncs section tabs with the URL and filters by category', async () => {
    const u = user()
    history.replaceState(null, '', '#brands')
    render(<App />)
    const sections = within(screen.getByRole('navigation', { name: 'Sezioni catalogo' }))
    expect(sections.getByRole('button', { name: /^Brand/, current: 'page' })).toBeDefined()
    expect(screen.queryByLabelText('Anteprima Pizza')).toBeNull()
    await u.click(sections.getByRole('button', { name: /^Icone/ }))
    expect(location.hash).toBe('#icons')
    const categories = within(screen.getByRole('complementary', { name: 'Categorie' }))
    const category = icons.find((icon) => icon.name === 'pizza')!.category
    await u.click(categories.getByRole('button', { name: new RegExp(`^${category} `) }))
    expect(categories.getByRole('button', { pressed: true, name: new RegExp(`^${category} `) })).toBeDefined()
    expect(screen.getByLabelText('Anteprima Pizza')).toBeDefined()
    expect(screen.queryByLabelText('Anteprima Gondola')).toBeNull()
    location.hash = '#maps'
    fireEvent(window, new HashChangeEvent('hashchange'))
    expect(sections.getByRole('button', { name: /^Mappe/, current: 'page' })).toBeDefined()
    expect(screen.getByRole('heading', { name: 'Mappa delle regioni' })).toBeDefined()
  })

  it('returns to the top and restores the clean home view from the logo', async () => {
    history.replaceState(null, '', '?tab=icons#icons?assets=icon:pizza')
    localStorage.setItem('theme', 'graphite')
    const scroll = vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
    try {
      render(<App />)
      const categories = within(screen.getByRole('complementary', { name: 'Categorie' }))
      const search = screen.getByRole('searchbox', { name: 'Cerca' })
      fireEvent.click(screen.getByRole('button', { name: 'Seleziona Pizza per ZIP' }))
      fireEvent.click(categories.getByRole('button', { name: /^Food & DOP / }))
      fireEvent.change(search, { target: { value: 'no-such-catalog-asset' } })
      expect(screen.getByRole('heading', { name: 'Nessun risultato' })).toBeDefined()
      await user().click(screen.getByRole('link', { name: 'icone.dev' }))
      expect(scroll).toHaveBeenCalledWith(0, 0)
      expect(location.hash).toBe('#all')
      expect(new URLSearchParams(location.search).has('tab')).toBe(false)
      expect(search).toHaveProperty('value', '')
      expect(categories.getByRole('button', { name: /^Tutto /, current: 'page' })).toBeDefined()
      expect(categories.queryByRole('button', { pressed: true })).toBeNull()
      expect(screen.queryByRole('button', { name: 'Rimuovi filtro raccolta' })).toBeNull()
      expect(screen.queryByRole('complementary', { name: 'Selezione per ZIP' })).toBeNull()
      expect(screen.getByLabelText('Anteprima Moka')).toBeDefined()
      expect(document.documentElement.dataset.theme).toBe('graphite')
    } finally {
      scroll.mockRestore()
    }
  })

  it('preserves default logo navigation for modified and non-primary clicks', () => {
    const scroll = vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
    const wasPrevented: boolean[] = []
    const record = (event: MouseEvent) => {
      wasPrevented.push(event.defaultPrevented)
      event.preventDefault()
    }
    try {
      render(<App />)
      window.addEventListener('click', record)
      const logo = screen.getByRole('link', { name: 'icone.dev' })
      for (const options of [{ metaKey: true }, { ctrlKey: true }, { shiftKey: true }, { altKey: true }, { button: 1 }]) {
        fireEvent.click(logo, options)
      }
      expect(wasPrevented).toEqual([false, false, false, false, false])
      expect(scroll).not.toHaveBeenCalled()
    } finally {
      window.removeEventListener('click', record)
      scroll.mockRestore()
    }
  })

  it('resets the map explorer when returning home with the logo', () => {
    history.replaceState(null, '', '#maps')
    const scroll = vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
    onTestFinished(() => { scroll.mockRestore() })
    render(<App />)
    const map = within(screen.getByRole('region', { name: 'Mappa delle regioni' }))
    fireEvent.click(map.getByRole('button', { name: 'Nord-Ovest' }))
    fireEvent.click(map.getByRole('button', { name: 'Province' }))
    expect(map.getByRole('heading', { name: 'Mappa delle province' })).toBeDefined()
    fireEvent.click(screen.getByRole('link', { name: 'icone.dev' }))
    const reset = within(screen.getByRole('region', { name: 'Mappa delle regioni' }))
    expect(reset.getByRole('button', { name: 'Tutta Italia', pressed: true })).toBeDefined()
  })

  it('copies SVG and JSX in one click', async () => {
    const u = user()
    render(<App />)
    Object.defineProperty(window, 'isSecureContext', { value: true, configurable: true })
    await u.click(screen.getByLabelText('Copia SVG Pizza'))
    expect(await navigator.clipboard.readText()).toBe(
      icons.find((i) => i.name === 'pizza')!.svg.replace(/\b(width|height)="24"/g, '$1="40"'),
    )
    await u.click(screen.getByLabelText('Copia JSX Pizza'))
    expect(await navigator.clipboard.readText()).toContain('export function PizzaIcon(props)')
    await u.click(screen.getByLabelText('Anteprima Pizza'))
    const inspector = within(screen.getByRole('dialog', { name: 'Pizza' }))
    await u.click(inspector.getByRole('button', { name: 'React JSX' }))
    await u.click(inspector.getByRole('button', { name: 'Copia React JSX' }))
    expect(await navigator.clipboard.readText()).toContain('export function PizzaIcon(props)')
  })

  it('reports clipboard errors in the live toast', async () => {
    const u = user()
    render(<App />)
    const write = vi.spyOn(navigator.clipboard, 'writeText').mockRejectedValueOnce(new Error('Denied'))
    try {
      await u.click(screen.getByLabelText('Copia SVG Pizza'))
      expect(screen.getByRole('status').textContent).toBe('Impossibile copiare negli appunti')
    } finally {
      write.mockRestore()
    }
  })

  it('uses the latest size, stroke and color for both gallery copy formats', async () => {
    const u = user()
    render(<App />)
    fireEvent.change(screen.getByRole('slider', { name: 'Size' }), { target: { value: '32' } })
    fireEvent.change(screen.getByRole('slider', { name: 'Stroke' }), { target: { value: '1.5' } })
    await u.click(screen.getByRole('button', { name: '#E8382C' }))
    await u.click(screen.getByLabelText('Copia SVG Pizza'))
    const svg = await navigator.clipboard.readText()
    expect(svg).toContain('width="32"')
    expect(svg).toContain('height="32"')
    expect(svg).toContain('stroke-width="1.5"')
    expect(svg).toContain('stroke="#E8382C"')
    await u.click(screen.getByLabelText('Copia JSX Pizza'))
    expect(await navigator.clipboard.readText()).toBe(svgToJsx(svg, 'PizzaIcon'))
  })

  it('starts at 40px and restores it when resetting the global preview size', () => {
    render(<App />)
    const size = screen.getByRole<HTMLInputElement>('slider', { name: 'Size' })
    const preview = screen.getByLabelText('Anteprima Moka').closest<HTMLElement>('.catalog-content')!
    expect(size.value).toBe('40')
    expect(preview.style.getPropertyValue('--preview-size')).toBe('40px')
    fireEvent.change(size, { target: { value: '32' } })
    expect(preview.style.getPropertyValue('--preview-size')).toBe('32px')
    fireEvent.click(screen.getByRole('button', { name: 'Reimposta anteprima' }))
    expect(size.value).toBe('40')
    expect(preview.style.getPropertyValue('--preview-size')).toBe('40px')
  })

  it('keeps matching gallery nodes mounted when changing tabs and filters', () => {
    render(<App />)
    const preview = screen.getByLabelText('Anteprima Moka')
    const grid = preview.closest('.grid')
    fireEvent.click(within(screen.getByRole('navigation', { name: 'Sezioni catalogo' })).getByRole('button', { name: /^Icone / }))
    expect(screen.getByLabelText('Anteprima Moka')).toBe(preview)
    fireEvent.change(screen.getByRole('searchbox', { name: 'Cerca' }), { target: { value: 'moka' } })
    expect(screen.getByLabelText('Anteprima Moka')).toBe(preview)
    expect(preview.closest('.grid')).toBe(grid)
    expect(screen.queryByLabelText('Anteprima Pizza')).toBeNull()
  })

  it('copies brands in the official colour unless turned off', async () => {
    const u = user()
    render(<App />)
    await u.click(screen.getByLabelText('Copia SVG Ferrari'))
    expect(await navigator.clipboard.readText()).toContain('fill="#D40000"')
    expect(await navigator.clipboard.readText()).toMatch(/<svg\b[^>]*\bwidth="40"/)
    expect(await navigator.clipboard.readText()).toMatch(/<svg\b[^>]*\bheight="40"/)
    await u.click(screen.getByLabelText('Colori ufficiali'))
    await u.click(screen.getByLabelText(/Copia SVG Ferrari/))
    expect(await navigator.clipboard.readText()).toContain('fill="currentColor"')
  })

  it('measures logos only once they are on screen, in one batch, and reuses the result', async () => {
    const watched = new Set<Element>()
    let notify: (entries: { target: Element; isIntersecting: boolean }[]) => void = () => {}
    vi.stubGlobal('IntersectionObserver', class {
      constructor(callback: typeof notify) { notify = callback }
      observe(target: Element) { watched.add(target) }
      unobserve(target: Element) { watched.delete(target) }
    })
    const log: string[] = []
    const proto = SVGElement.prototype as unknown as { getBBox?: () => object }
    proto.getBBox = () => { log.push('read'); return { x: 0, y: 8, width: 24, height: 8 } }
    const setAttribute = Element.prototype.setAttribute
    vi.spyOn(Element.prototype, 'setAttribute').mockImplementation(function (this: Element, name, value) {
      if (name === 'viewBox') log.push('write')
      setAttribute.call(this, name, value)
    })
    onTestFinished(() => { delete proto.getBBox })
    const u = user()
    render(<App />)
    const host = (label: string) => screen.getByLabelText(label).querySelector('.glyph')!
    const viewBox = (root: Element) => root.querySelector('svg')!.getAttribute('viewBox')
    const show = (...targets: Element[]) => notify(targets.map((target) => ({ target, isIntersecting: true })))
    expect(log).not.toContain('read')

    const barilla = host('Anteprima Barilla')
    const campari = host('Anteprima Campari')
    log.length = 0
    notify([{ target: barilla, isIntersecting: false }])
    expect(log).toEqual([])
    show(barilla, campari)
    expect(log).toEqual(['read', 'read', 'write', 'write'])
    expect(viewBox(barilla)).toBe('0 8 24 8')
    expect(watched.has(barilla)).toBe(false)

    log.length = 0
    await u.click(screen.getByLabelText('Anteprima Barilla'))
    const cached = screen.getByRole('dialog', { name: 'Barilla' }).querySelector('.preview-sizes .glyph')!
    expect(viewBox(cached)).toBe('0 8 24 8')
    expect(log).not.toContain('read')
    await u.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Chiudi' }))

    await u.click(screen.getByLabelText('Anteprima Lavazza'))
    const unseen = screen.getByRole('dialog', { name: 'Lavazza' }).querySelector('.preview-sizes .glyph')!
    expect(viewBox(unseen)).toBe('0 0 24 24')
    show(unseen)
    expect(viewBox(unseen)).toBe('0 8 24 8')
  })

  it('crops brand previews to the drawing, leaving icons and copied files square', async () => {
    const proto = SVGElement.prototype as unknown as { getBBox?: () => object }
    proto.getBBox = () => ({ x: -1, y: 9, width: 26, height: 6 })
    onTestFinished(() => { delete proto.getBBox })
    const u = user()
    render(<App />)
    const viewBox = (root: Element) => root.querySelector('.glyph > svg')!.getAttribute('viewBox')
    expect(viewBox(screen.getByLabelText('Anteprima Ferrari'))).toBe('0 9 24 6')
    expect(viewBox(screen.getByLabelText('Anteprima Moka'))).toBe('0 0 24 24')

    await u.click(screen.getByLabelText('Copia SVG Ferrari'))
    expect(await navigator.clipboard.readText()).toContain('viewBox="0 0 24 24"')

    await u.click(screen.getByLabelText('Anteprima Ferrari'))
    const dialog = screen.getByRole('dialog', { name: 'Ferrari' })
    await u.click(within(dialog).getByRole('button', { name: '48px' }))
    const stage = dialog.querySelector<HTMLElement>('.preview-sizes')!
    expect(stage.style.getPropertyValue('--preview-size')).toBe('48px')
    expect(viewBox(stage)).toBe('0 9 24 6')
  })

  it('gives the inspector preview its own ids, leaving copied files alone', async () => {
    history.replaceState(null, '', encodeAssetHash({ kind: 'brand', name: 'telepass' }, defaultAppearance))
    render(<App />)
    const dialog = screen.getByRole('dialog', { name: 'Telepass' })
    const stage = dialog.querySelector('.preview-sizes')!
    const ids = [...stage.querySelectorAll('[id]')].map(({ id }) => id)
    expect(ids.length).toBeGreaterThan(0)
    for (const id of ids) expect(document.querySelectorAll(`[id="${id}"]`)).toHaveLength(1)
    for (const [, id] of stage.innerHTML.matchAll(/url\(#([^)]+)\)/g)) expect(ids).toContain(id.replace(/&quot;/g, ''))
    expect(dialog.querySelector('pre')!.textContent).not.toContain('inspector-')
  })

  it('credits Wikimedia Commons and displays the file license from brand metadata', async () => {
    render(<App />)
    await user().click(screen.getByLabelText('Anteprima A2A'))
    const inspector = within(screen.getByRole('dialog', { name: 'A2A' }))
    expect(inspector.getByText(/Licenza geometria: Pubblico dominio/)).toBeDefined()
    expect(inspector.getByRole('link', { name: 'Wikimedia Commons' })).toHaveProperty(
      'href', 'https://commons.wikimedia.org/wiki/File:A2A_(Unternehmen).svg',
    )
    expect(inspector.queryByRole('link', { name: 'sito di riferimento' })).toBeNull()
    expect(inspector.queryByText(/Simple Icons/)).toBeNull()
  })

  it('credits Simple Icons when the brand has no explicit license and keeps guidelines', async () => {
    vi.stubGlobal('isSecureContext', true)
    render(<App />)
    const u = user()
    await u.click(screen.getByLabelText('Anteprima Arduino'))
    const inspector = within(screen.getByRole('dialog', { name: 'Arduino' }))
    expect(inspector.getByText(/Licenza geometria: CC0 1\.0 \(Simple Icons\)/)).toBeDefined()
    expect(inspector.getByRole('link', { name: 'Simple Icons' })).toHaveProperty('href', 'https://simpleicons.org/')
    expect(inspector.getByRole('link', { name: 'sito di riferimento' })).toHaveProperty('href', 'https://www.arduino.cc/')
    expect(inspector.getByRole('link', { name: 'linee guida' })).toHaveProperty('href', 'https://www.arduino.cc/en/trademark')
    expect(inspector.queryByText(/Larghezza minima consigliata/)).toBeNull()
    await u.click(inspector.getByRole('button', { name: 'Copia prompt per agenti AI' }))
    const prompt = await navigator.clipboard.readText()
    expect(prompt).toContain('Linee guida: https://www.arduino.cc/en/trademark')
    expect(prompt).toContain('Licenza geometria: CC0 1.0 (Simple Icons)')
    expect(prompt).not.toContain('Larghezza minima consigliata')
  })

  it('shows the recommended minimum width in the Inspector and the AI prompt', async () => {
    vi.stubGlobal('isSecureContext', true)
    history.replaceState(null, '', encodeAssetHash({ kind: 'brand', name: 'sisley' }, defaultAppearance))
    render(<App />)
    const inspector = within(screen.getByRole('dialog', { name: 'Sisley' }))
    expect(inspector.getByText(/Larghezza minima consigliata: 132px/)).toBeDefined()
    await user().click(inspector.getByRole('button', { name: 'Copia prompt per agenti AI' }))
    expect(await navigator.clipboard.readText()).toContain('Larghezza minima consigliata: 132px')
  })

  it('credits the official source separately from its proprietary geometry license and trademark notice', async () => {
    vi.stubGlobal('isSecureContext', true)
    history.replaceState(null, '', encodeAssetHash({ kind: 'brand', name: 'velasca' }, defaultAppearance))
    render(<App />)
    const inspector = within(screen.getByRole('dialog', { name: 'Velasca' }))
    expect(inspector.getByRole('link', { name: 'Sito ufficiale (velasca.com)' })).toHaveProperty('href', 'https://www.velasca.com/pages/about-us')
    expect(inspector.queryByRole('link', { name: 'sito di riferimento' })).toBeNull()
    expect(inspector.getByText(/Licenza geometria: Nessuna licenza aperta \(marchio proprietario\)/)).toBeDefined()
    expect(inspector.getByText(/Avviso marchio: Marchio protetto del rispettivo titolare; solo uso nominativo\./)).toBeDefined()
    expect(inspector.queryByText(/Simple Icons|Official brand asset|Proprietary|Protected trademark/)).toBeNull()
    expect(inspector.queryByRole('link', { name: 'linee guida' })).toBeNull()
    await user().click(inspector.getByRole('button', { name: 'Copia prompt per agenti AI' }))
    const prompt = await navigator.clipboard.readText()
    expect(prompt).toContain('Fornitore geometria: Sito ufficiale (velasca.com)')
    expect(prompt).toContain('Fonte: https://www.velasca.com/pages/about-us')
    expect(prompt).toContain('Licenza geometria: Nessuna licenza aperta (marchio proprietario)')
    expect(prompt).toContain('Avviso marchio: Marchio protetto del rispettivo titolare; solo uso nominativo.')
    expect(prompt).not.toMatch(/Simple Icons|Official brand asset|Proprietary|Protected trademark/)
  })

  it.each([
    ['dark', 'graphite'], ['obsidian', 'graphite'], ['cream', 'porcelain'], ['stone', 'porcelain'],
  ])('migrates the %s theme to %s and remembers live changes', async (legacy, theme) => {
    localStorage.setItem('theme', legacy)
    render(<App />)
    const logo = screen.getByRole('link', { name: 'icone.dev' })
    const expectBrandTheme = (theme: string) => {
      const dark = theme === 'graphite'
      expect(logo.querySelector('img')?.getAttribute('src')).toBe(
        `./brand/icone-dev-lockup-orizzontale-${dark ? 'dark' : 'colore'}.svg`,
      )
      expect(logo.querySelector('source')?.getAttribute('srcset')).toBe(
        `./brand/icone-dev-simbolo-colore${dark ? '-dark' : ''}.svg`,
      )
    }
    expectBrandTheme(theme)
    expect(document.documentElement.dataset.theme).toBe(theme)
    expect(localStorage.getItem('theme')).toBe(theme)
    const u = user()
    const dark = screen.getByRole('switch', { name: 'Tema scuro' })
    if (theme === 'graphite') await u.click(dark)
    await u.click(dark)
    expect(dark.getAttribute('aria-checked')).toBe('true')
    expect(localStorage.getItem('theme')).toBe('graphite')
    expectBrandTheme('graphite')
    await u.click(dark)
    expect(dark.getAttribute('aria-checked')).toBe('false')
    expect(localStorage.getItem('theme')).toBe('porcelain')
    expectBrandTheme('porcelain')
  })

  it('keeps themes and URL-backed effects usable if storage is blocked', async () => {
    const u = user()
    const storage = vi.spyOn(window, 'localStorage', 'get').mockImplementation(() => {
      throw new DOMException('Storage is blocked', 'SecurityError')
    })
    try {
      history.replaceState(null, '', '?fx=md#icons')
      render(<App />)
      expect(document.documentElement.dataset.theme).toBe('porcelain')
      expect(screen.getByRole('link', { name: 'icone.dev' }).querySelector('img')?.getAttribute('src'))
        .toBe('./brand/icone-dev-lockup-orizzontale-colore.svg')
      await u.click(screen.getByRole('switch', { name: 'Tema scuro' }))
      expect(document.documentElement.dataset.theme).toBe('graphite')
      await u.click(screen.getByText('Effetti', { selector: 'summary' }))
      expect(screen.getByRole('button', { name: /Instant/, pressed: true })).toBeDefined()
      await u.click(screen.getByRole('button', { name: 'Reimposta effetti' }))
      expect(new URLSearchParams(location.search).get('fx')).toContain('ma')
    } finally {
      storage.mockRestore()
    }
  })

  it('selects a region on the map by click and keyboard', () => {
    const { container } = render(<App />)
    const map = within(screen.getByRole('group', { name: 'Mappa delle regioni italiane' }))
    fireEvent.click(map.getByRole('button', { name: 'Lazio' }))
    expect(screen.getByRole('heading', { name: 'Lazio' })).toBeDefined()
    fireEvent.keyDown(map.getByRole('button', { name: 'Veneto' }), { key: 'Enter' })
    expect(screen.getByText(/ISO IT-34/)).toBeDefined()
    expect(container.querySelector('path[data-region="IT-34"]')?.classList).toContain('is-selected')
  })

  it.each(['Torino', '01', 'Nord-Ovest'])('finds Piemonte via %s', (query) => {
    history.replaceState(null, '', '#maps')
    render(<App />)
    fireEvent.change(screen.getByRole('searchbox', { name: 'Cerca' }), { target: { value: query } })
    const list = within(screen.getByRole('list', { name: 'Regioni italiane' }))
    expect(list.getByRole('button', { name: 'Piemonte' })).toBeDefined()
    expect(list.queryByRole('button', { name: 'Sicilia' })).toBeNull()
  })

  it('clears an unrelated vertical when switching to Mappe', () => {
    render(<App />)
    fireEvent.click(screen.getByRole('button', { name: /^Sanità/ }))
    const tabs = within(screen.getByRole('navigation', { name: 'Sezioni catalogo' }))
    expect(tabs.getByRole('button', { name: 'Mappe 0' })).toBeDefined()
    fireEvent.click(tabs.getByRole('button', { name: 'Mappe 0' }))
    expect(screen.getByRole('list', { name: 'Regioni italiane' })).toBeDefined()
  })

  it('opens an exact collection from the URL and lets users clear its filter', () => {
    history.replaceState(null, '', '#all?assets=icon:moka,brand:ac-milan')
    render(<App />)
    const results = document.getElementById('results')!
    expect([...results.querySelectorAll<HTMLElement>('[data-asset]')].map((asset) => asset.dataset.asset)).toEqual(['moka', 'ac-milan'])
    expect(screen.queryByRole('list', { name: 'Regioni italiane' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Rimuovi filtro raccolta' }))
    expect(results.querySelectorAll('[data-asset]').length).toBeGreaterThan(2)
    expect(location.hash).toBe('#all')
  })

  it('clears the map collection and its category without clearing the search', async () => {
    const u = user()
    history.replaceState(null, '', '#maps?assets=map:piemonte')
    render(<App />)
    const categories = within(screen.getByRole('complementary', { name: 'Categorie' }))
    const map = within(screen.getByRole('region', { name: 'Mappa delle regioni' }))
    expect(categories.queryByRole('group', { name: 'Per caso d’uso' })).toBeNull()
    const search = screen.getByRole('searchbox', { name: 'Cerca' })
    fireEvent.change(search, { target: { value: 'Ferrari' } })
    await u.click(map.getByRole('button', { name: 'Azzera raccolta' }))
    expect(location.hash).toBe('#maps')
    expect(search).toHaveProperty('value', 'Ferrari')
    expect(categories.queryByRole('group', { name: 'Per caso d’uso' })).toBeNull()
    const tabs = within(screen.getByRole('navigation', { name: 'Sezioni catalogo' }))
    await u.click(tabs.getByRole('button', { name: /^Brand / }))
    expect(screen.getByRole('button', { name: 'Anteprima Ferrari' })).toBeDefined()
  })

  it('keeps collection filters in the results and URL when switching graphic tabs', () => {
    const filter = '?assets=icon:moka,brand:ac-milan'
    history.replaceState(null, '', `#all${filter}`)
    render(<App />)
    const tabs = within(screen.getByRole('navigation', { name: 'Sezioni catalogo' }))
    const results = () => [...document.querySelectorAll<HTMLElement>('#results [data-asset]')].map((asset) => asset.dataset.asset)
    fireEvent.click(tabs.getByRole('button', { name: 'Brand 1' }))
    expect(results()).toEqual(['ac-milan'])
    expect(location.hash).toBe(`#brands${filter}`)
    fireEvent.click(tabs.getByRole('button', { name: 'Icone 1' }))
    expect(results()).toEqual(['moka'])
    expect(location.hash).toBe(`#icons${filter}`)
    fireEvent.click(tabs.getByRole('button', { name: 'Tutto 2' }))
    expect(results()).toEqual(['moka', 'ac-milan'])
    expect(location.hash).toBe(`#all${filter}`)
    fireEvent.click(tabs.getByRole('button', { name: 'Mappe 0' }))
    expect(screen.queryByRole('button', { name: 'Rimuovi filtro raccolta' })).toBeNull()
    expect(screen.getByRole('list', { name: 'Regioni italiane' })).toBeDefined()
    expect(location.hash).toBe('#maps')
  })

  it.each([
    ['#maps?assets=map:piemonte', 'Sezioni catalogo', 'Icone 0', '#icons'],
    ['#maps?assets=map:piemonte', 'Sezioni catalogo', 'Brand 0', '#brands'],
    ['#maps?assets=map:piemonte', 'Sezioni', /^Icone /, '#icons'],
    ['#maps?assets=map:piemonte', 'Sezioni', /^Brand /, '#brands'],
    ['#all?assets=icon:moka,brand:ac-milan', 'Sezioni', /^Brand /, '#brands'],
  ])('clears the collection at %s when choosing %s → %s', (url, navigation, label, hash) => {
    history.replaceState(null, '', url)
    render(<App />)
    const links = within(screen.getByRole('navigation', { name: navigation }))
    fireEvent.click(links.getByRole('button', { name: label }))
    expect(location.hash).toBe(hash)
    expect(screen.queryByRole('button', { name: 'Rimuovi filtro raccolta' })).toBeNull()
    expect(document.querySelectorAll('#results [data-asset]').length).toBeGreaterThan(1)
  })

  it('distinguishes colliding icon and brand titles in their cards', () => {
    render(<App />)
    fireEvent.change(screen.getByRole('searchbox', { name: 'Cerca' }), { target: { value: 'Parmigiano Reggiano' } })
    for (const kind of ['Icona', 'Brand']) {
      expect(within(screen.getByRole('button', { name: `Anteprima Parmigiano Reggiano (${kind})` })).getByText(kind)).toBeDefined()
    }
  })

  it.each([
    ['Lampedusa', 'Isole Pelagie', 'Isola selezionata', 'Isole e arcipelaghi'],
    ['Bergamo', 'Bergamo · BG', 'Provincia selezionata', 'Esplora'],
  ])('opens a %s search result from the paint studio', async (query, name, panel, mode) => {
    history.replaceState(null, '', '#maps')
    render(<App />)
    fireEvent.click(screen.getByRole('button', { name: 'Colora la tua mappa d’Italia' }))
    fireEvent.change(screen.getByRole('searchbox', { name: 'Cerca' }), { target: { value: query } })
    expect(screen.getByRole('button', { name: /^Mappe [1-9]/ })).toBeDefined()
    fireEvent.click(within(screen.getByRole('region', { name: 'Risultati mappe' })).getByRole('button', { name }))
    expect(await screen.findByRole('region', { name: panel })).toBeDefined()
    expect(screen.getByRole('button', { name: mode, pressed: true })).toBeDefined()
  })

  it('opens another global province result without leaving or recentering the national map on search changes', async () => {
    history.replaceState(null, '', '#maps')
    render(<App />)
    const search = screen.getByRole('searchbox', { name: 'Cerca' })
    fireEvent.change(search, { target: { value: 'Bergamo' } })
    fireEvent.click(screen.getByRole('button', { name: 'Bergamo · BG' }))
    expect(await screen.findByText('Provincia · BG · ISTAT 016 · Lombardia')).toBeDefined()
    const map = screen.getByRole('group', { name: 'Mappa delle province italiane' })
    fireEvent.change(search, { target: { value: 'Milano' } })
    expect(screen.getByRole('group', { name: 'Mappa delle province italiane' })).toBe(map)
    expect(screen.getByText('Provincia · BG · ISTAT 016 · Lombardia')).toBeDefined()
    fireEvent.click(screen.getByRole('button', { name: 'Milano · MI' }))
    expect(await screen.findByText('Città metropolitana · MI · ISTAT 015 · Lombardia')).toBeDefined()
    expect(screen.getByRole('button', { name: 'Province', pressed: true })).toBeDefined()
    fireEvent.click(screen.getByRole('button', { name: 'Indietro' }))
    expect(screen.getByText('Provincia · BG · ISTAT 016 · Lombardia')).toBeDefined()
  })

  it('includes province searches in Mappe and opens and exports the selected silhouette', async () => {
    history.replaceState(null, '', '#maps')
    const u = user()
    const { files, createObjectURL } = downloads()
    vi.stubGlobal('isSecureContext', true)
    render(<App />)
    const search = screen.getByRole('searchbox', { name: 'Cerca' })
    for (const [query, name] of [['Bergamo', 'Bergamo · BG'], ['MI', 'Milano · MI'], ['Verbania', 'Verbano-Cusio-Ossola · VB']]) {
      fireEvent.change(search, { target: { value: query } })
      expect(screen.getByRole('button', { name: /^Mappe [1-9]/ })).toBeDefined()
      expect(within(screen.getByRole('list', { name: 'Province trovate' })).getByRole('button', { name })).toBeDefined()
    }
    await u.click(screen.getByRole('button', { name: 'Verbano-Cusio-Ossola · VB' }))
    const panel = await screen.findByRole('region', { name: 'Provincia selezionata' })
    const small = await within(panel).findByRole('button', { name: 'Silhouette piccola' })
    const preview = () => panel.querySelector('.region-shape svg')?.getAttribute('viewBox')
    expect(preview()).toEqual(expect.any(String))
    expect(preview()).not.toBe('-2 -2 104 104')
    await u.click(small)
    expect(preview()).toBe('-2 -2 104 104')
    await u.click(within(panel).getByRole('button', { name: 'SVG provincia' }))
    expect(await navigator.clipboard.readText()).toContain('viewBox="-2 -2 104 104"')
    await u.click(within(panel).getByRole('button', { name: 'JSX provincia' }))
    expect(await navigator.clipboard.readText()).toContain('viewBox="-2 -2 104 104"')
    await u.click(within(panel).getByRole('button', { name: 'Scarica SVG' }))
    expect(files).toEqual(['province-103-small.svg'])
    expect(new TextDecoder().decode(await blobBuffer(createObjectURL.mock.calls[0][0]))).toContain('viewBox="-2 -2 104 104"')
  })

  it('filters province and island results and their counts by the selected macro-area', () => {
    history.replaceState(null, '', '#maps')
    render(<App />)
    const search = screen.getByRole('searchbox', { name: 'Cerca' })
    const areas = within(screen.getByRole('group', { name: 'Macro-area ISTAT' }))
    fireEvent.click(areas.getByRole('button', { name: 'Nord-Ovest' }))
    fireEvent.change(search, { target: { value: 'Bergamo' } })
    expect(screen.getByRole('button', { name: 'Bergamo · BG' })).toBeDefined()
    fireEvent.change(search, { target: { value: 'Lanusei' } })
    expect(screen.queryByRole('button', { name: 'Ogliastra · OG' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Mappe 0' })).toBeDefined()
    fireEvent.change(search, { target: { value: 'Capri' } })
    expect(screen.queryByRole('list', { name: 'Isole e arcipelaghi trovati' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Mappe 0' })).toBeDefined()
    fireEvent.click(areas.getByRole('button', { name: 'Sud' }))
    expect(screen.getByRole('button', { name: 'Capri' })).toBeDefined()
    expect(screen.getByRole('button', { name: 'Mappe 1' })).toBeDefined()
    fireEvent.click(areas.getByRole('button', { name: 'Nord-Ovest' }))
    fireEvent.click(screen.getByRole('button', { name: 'Colora la tua mappa d’Italia' }))
    fireEvent.click(screen.getByRole('button', { name: 'Capri' }))
    expect(within(screen.getByRole('region', { name: 'Isola selezionata' })).getByRole('heading', { name: 'Capri' })).toBeDefined()
  })

  it('clears the macro-area when entering the island browser', () => {
    history.replaceState(null, '', '#maps')
    render(<App />)
    const areas = within(screen.getByRole('group', { name: 'Macro-area ISTAT' }))
    fireEvent.click(areas.getByRole('button', { name: 'Nord-Ovest' }))
    expect(areas.getByRole('button', { name: 'Nord-Ovest', pressed: true })).toBeDefined()
    fireEvent.click(screen.getByRole('button', { name: 'Isole e arcipelaghi' }))
    const islands = within(screen.getByRole('list', { name: 'Isole e arcipelaghi italiani' }))
    expect(islands.getAllByRole('button')).toHaveLength(17)
    fireEvent.click(screen.getByRole('button', { name: 'Esplora' }))
    expect(screen.getByRole('button', { name: 'Tutta Italia', pressed: true })).toBeDefined()
  })

  it('browses all islands, searches names and aliases, and exports the selected variant', async () => {
    history.replaceState(null, '', '#maps')
    const u = user()
    const { files, createObjectURL } = downloads()
    vi.stubGlobal('isSecureContext', true)
    const { container } = render(<App />)
    await u.click(screen.getByRole('button', { name: 'Isole e arcipelaghi' }))
    const islands = within(screen.getByRole('list', { name: 'Isole e arcipelaghi italiani' }))
    expect(islands.getAllByRole('button')).toHaveLength(17)
    const search = screen.getByRole('searchbox', { name: 'Cerca' })
    fireEvent.change(search, { target: { value: 'Capri' } })
    expect(islands.getAllByRole('button').map(({ textContent }) => textContent)).toEqual(['Capri'])
    await u.click(screen.getByRole('button', { name: 'Esplora' }))
    fireEvent.change(search, { target: { value: 'Lampedusa' } })
    expect(screen.getByRole('button', { name: 'Mappe 1' })).toBeDefined()
    await u.click(within(screen.getByRole('list', { name: 'Isole e arcipelaghi trovati' }))
      .getByRole('button', { name: 'Isole Pelagie' }))
    const panel = within(screen.getByRole('region', { name: 'Isola selezionata' }))
    const preview = () => container.querySelector('.map-silhouette svg')?.getAttribute('viewBox')
    expect(preview()).not.toBe('-2 -2 104 104')
    await u.click(panel.getByRole('button', { name: 'Silhouette piccola' }))
    expect(preview()).toBe('-2 -2 104 104')
    await u.click(panel.getByRole('button', { name: 'SVG isola' }))
    expect(await navigator.clipboard.readText()).toContain('viewBox="-2 -2 104 104"')
    await u.click(panel.getByRole('button', { name: 'JSX isola' }))
    expect(await navigator.clipboard.readText()).toContain('viewBox="-2 -2 104 104"')
    await u.click(panel.getByRole('button', { name: 'Scarica SVG' }))
    expect(files).toEqual(['isole-pelagie-small.svg'])
    expect(new TextDecoder().decode(await blobBuffer(createObjectURL.mock.calls[0][0]))).toContain('viewBox="-2 -2 104 104"')
    fireEvent.change(search, { target: { value: 'Atlantide' } })
    expect(within(screen.getByRole('list', { name: 'Isole e arcipelaghi italiani' })).queryByRole('button')).toBeNull()
    expect(screen.getByRole('button', { name: 'Mappe 0' })).toBeDefined()
  })

  it('credits copied SVG and JSX for Italy and the selected map, including small silhouettes', async () => {
    history.replaceState(null, '', '#maps')
    const u = user()
    render(<App />)
    Object.defineProperty(window, 'isSecureContext', { value: true, configurable: true })
    const panel = within(screen.getByRole('region', { name: 'Regione selezionata' }))
    const copy = async (label: string) => {
      await u.click(panel.getByRole('button', { name: label }))
      return navigator.clipboard.readText()
    }
    expect(panel.queryByRole('button', { name: 'SVG regione' })).toBeNull()
    expect(await copy('SVG Italia')).toMatch(/<svg[^>]*><!-- [^>]*CC BY 4\.0/)
    expect(await copy('JSX Italia')).toMatch(/^\/\/ .*CC BY 4\.0.*\nexport function ItalyRegionsMap/)
    const nationalVariants = within(panel.getByRole('group', { name: 'Variante mappa' }))
    await u.click(nationalVariants.getByRole('button', { name: 'Silhouette piccola' }))
    expect(document.querySelector('.map-export-preview svg')?.getAttribute('viewBox')).toBe('-2 -2 104 104')
    expect(screen.getByRole('group', { name: 'Mappa delle regioni italiane' }).getAttribute('viewBox')).toBe('0 0 600 780')
    expect((await copy('SVG Italia')).replace(/<!--.*?-->/, '')).toBe(italySvg({ variant: 'small' }))
    await u.click(nationalVariants.getByRole('button', { name: 'Dettagliata' }))
    fireEvent.click(within(screen.getByRole('list', { name: 'Regioni italiane' })).getByRole('button', { name: 'Piemonte' }))
    expect(await copy('SVG regione')).toMatch(/<svg[^>]*><!-- [^>]*CC BY 4\.0/)
    expect(await copy('JSX regione')).toMatch(/^\/\/ .*CC BY 4\.0.*\nexport function PiemonteMap/)
    const variants = within(panel.getByRole('group', { name: 'Variante mappa' }))
    expect(variants.getByRole('button', { name: 'Dettagliata', pressed: true })).toBeDefined()
    await u.click(variants.getByRole('button', { name: 'Silhouette piccola' }))
    expect(variants.getByRole('button', { name: 'Silhouette piccola', pressed: true })).toBeDefined()
    expect((await copy('SVG regione')).replace(/<!--.*?-->/, '')).toBe(regionSvg(getRegion('piemonte')!, { variant: 'small' }))
    fireEvent.click(within(screen.getByRole('group', { name: 'Macro-area ISTAT' })).getByRole('button', { name: 'Nord-Ovest' }))
    expect((await copy('SVG macro-area')).replace(/<!--.*?-->/, '')).toBe(macroAreaSvg('nord-ovest', { variant: 'small' }))
  })

  it('keeps the macro-area active while browsing, intersects it with search and lets users reset it', async () => {
    const u = user()
    history.replaceState(null, '', '#maps')
    render(<App />)
    const filters = within(screen.getByRole('group', { name: 'Macro-area ISTAT' }))
    const list = within(screen.getByRole('list', { name: 'Regioni italiane' }))
    const map = within(screen.getByRole('group', { name: 'Mappa delle regioni italiane' }))
    expect(filters.getByRole('button', { name: 'Tutta Italia', pressed: true })).toBeDefined()
    await u.click(filters.getByRole('button', { name: 'Nord-Ovest' }))
    expect(list.getAllByRole('listitem')).toHaveLength(4)
    expect(screen.getByText('4 regioni')).toBeDefined()
    expect(map.getByRole('button', { name: 'Lazio' }).classList.contains('is-dimmed')).toBe(true)
    expect(map.getByRole('button', { name: 'Piemonte' }).classList.contains('is-dimmed')).toBe(false)
    await u.click(list.getByRole('button', { name: 'Piemonte' }))
    expect(filters.getByRole('button', { name: 'Nord-Ovest', pressed: true })).toBeDefined()
    expect(screen.getByRole('heading', { name: 'Piemonte' })).toBeDefined()
    await u.click(screen.getByRole('button', { name: 'Deseleziona regione' }))
    expect(screen.getByRole('heading', { name: 'Nord-Ovest' })).toBeDefined()
    const search = screen.getByRole('searchbox', { name: 'Cerca' })
    fireEvent.change(search, { target: { value: 'lombardia' } })
    expect(list.getAllByRole('listitem')).toHaveLength(1)
    expect(list.getByRole('button', { name: 'Lombardia' })).toBeDefined()
    fireEvent.change(search, { target: { value: 'lazio' } })
    expect(screen.getByText('0 regioni')).toBeDefined()
    expect(screen.getByText('Nessuna regione corrisponde ai filtri.')).toBeDefined()
    expect(list.queryAllByRole('listitem')).toHaveLength(0)
    await u.click(filters.getByRole('button', { name: 'Tutta Italia' }))
    expect(list.getByRole('button', { name: 'Lazio' })).toBeDefined()
  })

  it('keeps the paint studio visible when switching modes with no regions in Tutto', async () => {
    const u = user()
    render(<App />)
    const explorer = screen.getByRole('region', { name: 'Mappa delle regioni' })
    const map = within(explorer)
    await u.click(map.getByRole('button', { name: 'Nord-Ovest' }))
    const search = screen.getByRole('searchbox', { name: 'Cerca' })
    fireEvent.change(search, { target: { value: 'Atlantide' } })
    await u.click(map.getByRole('button', { name: 'Colora la tua mappa d’Italia' }))
    expect(screen.getByRole('region', { name: 'Colora la tua mappa d’Italia' })).toBe(explorer)
    expect(map.queryByRole('button', { name: /^Scarica ZIP mappe/ })).toBeNull()
    expect(map.getByRole('region', { name: 'Personalizza la mappa' })).toBeDefined()
    await u.click(map.getByRole('button', { name: 'Azzera ricerca' }))
    expect(search).toHaveProperty('value', '')
    await u.click(map.getByRole('button', { name: 'Esplora' }))
    expect(screen.getByRole('region', { name: 'Mappa delle regioni' })).toBe(explorer)
    expect(map.getByRole('button', { name: 'Nord-Ovest', pressed: true })).toBeDefined()
  })

  it('preserves the map detail through a zero-result search and exports only the visible regions', async () => {
    const u = user()
    const { createObjectURL } = downloads()
    history.replaceState(null, '', '#maps')
    render(<App />)
    const explorer = screen.getByRole('region', { name: 'Mappa delle regioni' })
    const map = within(explorer)
    await u.click(map.getByRole('button', { name: 'Nord-Ovest' }))
    const zip = (count: number) => map.getByRole('button', { name: `Scarica ZIP mappe (${count})` })
    await u.click(zip(4))
    const files = await zipFiles(createObjectURL.mock.calls[0][0])
    expect([...files.keys()].filter((name) => name.startsWith('maps/')).sort()).toEqual([
      'maps/liguria.svg', 'maps/lombardia.svg', 'maps/piemonte.svg', 'maps/valle-d-aosta.svg',
    ])
    const list = within(map.getByRole('list', { name: 'Regioni italiane' }))
    await u.click(list.getByRole('button', { name: 'Piemonte' }))
    await u.click(map.getByRole('button', { name: 'Silhouette piccola' }))
    const search = screen.getByRole('searchbox', { name: 'Cerca' })
    fireEvent.change(search, { target: { value: 'Atlantide' } })
    expect(screen.getByRole('region', { name: 'Mappa delle regioni' })).toBe(explorer)
    expect(map.getByRole('button', { name: 'Nord-Ovest', pressed: true })).toBeDefined()
    expect(map.getByText('Nessuna regione corrisponde ai filtri.')).toBeDefined()
    expect(zip(0)).toHaveProperty('disabled', true)
    await u.click(zip(0))
    expect(createObjectURL).toHaveBeenCalledTimes(1)
    await u.click(map.getByRole('button', { name: 'Azzera ricerca' }))
    expect(search).toHaveProperty('value', '')
    expect(document.activeElement).toBe(search)
    expect(list.getByRole('button', { name: 'Piemonte', pressed: true })).toBeDefined()
    expect(map.getByRole('button', { name: 'Silhouette piccola', pressed: true })).toBeDefined()
    fireEvent.change(search, { target: { value: 'lombardia' } })
    await u.click(zip(1))
    expect([...(await zipFiles(createObjectURL.mock.calls[1][0])).keys()]).toContain('maps/lombardia.svg')
    fireEvent.change(search, { target: { value: 'lazio' } })
    await u.click(map.getByRole('button', { name: 'Azzera macro-area' }))
    expect(search).toHaveProperty('value', 'lazio')
    expect(map.getByRole('button', { name: 'Tutta Italia', pressed: true })).toBeDefined()
    expect(zip(1)).toHaveProperty('disabled', false)
  })

  it('tabs through the region map in one stop and navigates its shapes with the keyboard', async () => {
    const u = user()
    history.replaceState(null, '', '#maps')
    render(<App />)
    const map = within(screen.getByRole('group', { name: 'Mappa delle regioni italiane' }))
    const paths = map.getAllByRole('button')
    const stops = () => paths.filter((path) => path.getAttribute('tabindex') === '0')
    expect(stops()).toEqual([paths[0]])
    screen.getByRole('button', { name: 'Isole' }).focus()
    await u.tab()
    expect(document.activeElement).toBe(paths[0])
    await u.keyboard('{End}{ArrowRight}{ArrowDown}')
    expect(document.activeElement).toBe(paths[1])
    expect(stops()).toEqual([paths[1]])
    expect(paths[1].getAttribute('aria-pressed')).toBe('false')
    await u.keyboard('{ArrowLeft}{Enter}')
    expect(paths[0].getAttribute('aria-pressed')).toBe('true')
    await u.tab()
    expect(paths).not.toContain(document.activeElement)
    await u.tab({ shift: true })
    expect(document.activeElement).toBe(paths[0])
  })

  it('uses the same search metadata before and after loading the brand geometry', () => {
    expect(brandSummaries.map(({ name, title, category, tags, aliases, format }) => ({ name, title, category, tags, aliases, format })))
      .toEqual([...brands, ...rasterBrands].sort((a, b) => a.name < b.name ? -1 : Number(a.name > b.name))
        .map(({ name, title, category, tags, aliases, ...artwork }) => ({
          name, title, category, tags, aliases, format: 'format' in artwork ? artwork.format : undefined,
        })))
  })

  it('uses a listbox with keyboard, focus and dismissal for the request category', async () => {
    const u = user()
    history.replaceState(null, '', '#maps')
    render(<App />)
    await u.click(within(screen.getByRole('navigation', { name: 'Collegamenti' })).getByRole('button', { name: 'Richiedi icona' }))
    const dialog = within(screen.getByRole('dialog'))
    const trigger = dialog.getByRole('button', { name: /^Categoria/ })
    trigger.focus()
    await u.keyboard('{ArrowDown}')
    const list = dialog.getByRole('listbox', { name: /^Categoria/ })
    expect(document.activeElement).toBe(list)
    expect(within(list).getByRole('option', { selected: true }).textContent).toBe('Seleziona una categoria')
    await u.keyboard('{End}{Escape}')
    expect(dialog.queryByRole('listbox')).toBeNull()
    expect(document.activeElement).toBe(trigger)
    await u.keyboard(' {End}{ArrowUp}{ArrowDown} ')
    expect(trigger.textContent).toBe('Altra / nuova')
    expect(document.activeElement).toBe(trigger)
    await u.click(trigger)
    expect(within(dialog.getByRole('listbox')).getByRole('option', { selected: true }).textContent).toBe('Altra / nuova')
    await u.click(dialog.getByRole('textbox', { name: 'Nome icona o brand' }))
    expect(dialog.queryByRole('listbox')).toBeNull()
    await u.click(trigger)
    await u.keyboard('{Home}{Enter}')
    expect(trigger.textContent).toBe('Seleziona una categoria')
  })

  it('updates SVG previews and offers all four formats in the inspector modal', async () => {
    const u = user()
    render(<App />)
    const opener = screen.getByLabelText('Anteprima Moka')
    const preview = opener.querySelector('svg')
    fireEvent.change(screen.getByRole('slider', { name: 'Size' }), { target: { value: '32' } })
    fireEvent.change(screen.getByRole('slider', { name: 'Stroke' }), { target: { value: '2.5' } })
    await u.click(screen.getByRole('button', { name: '#E8382C' }))
    expect(opener.querySelector('svg')).toBe(preview)
    const style = opener.closest<HTMLElement>('.catalog-content')!.style
    expect(style.getPropertyValue('--preview-size')).toBe('32px')
    expect(style.getPropertyValue('--preview-stroke')).toBe('2.5')
    expect(getComputedStyle(preview!.parentElement!).color).toBe('rgb(232, 56, 44)')
    expect(style.getPropertyValue('--icon-color')).toBe('')
    expect(opener.closest<HTMLElement>('.showcase')!.style.getPropertyValue('--icon-color')).toBe('')
    await u.click(opener)
    const dialog = screen.getByRole('dialog', { name: 'Moka' })
    const inspector = within(dialog)
    for (const size of [16, 24, 48]) expect(inspector.getByText(`${size}px`)).toBeDefined()
    expect(dialog.querySelector('.preview-sizes svg')?.getAttribute('stroke-width')).toBe('2.5')
    await u.click(inspector.getByRole('button', { name: 'Scuro' }))
    expect(dialog.querySelector('.inspector-preview')?.getAttribute('data-stage')).toBe('dark')
    await u.click(inspector.getByRole('button', { name: 'Scacchiera' }))
    expect(dialog.querySelector('.inspector-preview')?.getAttribute('data-stage')).toBe('checker')
    await u.click(inspector.getByRole('button', { name: '48px' }))
    expect(dialog.querySelector('.preview-sizes svg')?.getAttribute('width')).toBe('48')
    expect(inspector.getByLabelText('Codice SVG').textContent).toContain('stroke-width="2.5"')
    expect(inspector.getByLabelText('Codice SVG').textContent).toMatch(/(?:width="48".*height="48"|height="48".*width="48")/)
    await u.click(inspector.getByRole('button', { name: 'Riproduci stroke-draw' }))
    expect(dialog.querySelector('[data-replay="true"]')).not.toBeNull()
    await u.click(inspector.getByRole('button', { name: 'Vue' }))
    expect(inspector.getByLabelText('Codice Vue').textContent).toContain('<template>')
    expect(inspector.getByLabelText('Codice Vue').textContent).toContain('width="48"')
    await u.click(inspector.getByRole('button', { name: 'CSS URI' }))
    expect(inspector.getByLabelText('Codice CSS URI').textContent).toContain('data:image/svg+xml;')
    expect(inspector.getByLabelText('Codice CSS URI').textContent).toContain('width: 48px;\n  height: 48px;')
    expect(inspector.getByLabelText('Codice CSS URI').textContent).toContain('width%3D%2248%22')
    expect(inspector.getByRole('link', { name: 'Scarica .svg' }).getAttribute('download')).toBe('moka.svg')
    await u.keyboard('{Escape}')
    expect(screen.queryByRole('dialog', { name: 'Moka' })).toBeNull()
    expect(document.activeElement).toBe(opener)
  })

  it('starts and restarts stroke-draw only in the Inspector preview', async () => {
    const u = user()
    render(<App />)
    await u.click(screen.getByRole('button', { name: 'Apri Inspector' }))
    const dialog = screen.getByRole('dialog', { name: 'Moka' })
    const inspector = within(dialog)
    const replay = inspector.getByRole('button', { name: 'Riproduci stroke-draw' })
    const preview = () => dialog.querySelector('.preview-sizes [pathLength="100"]')
    expect(dialog.querySelector('[data-replay="false"]')).not.toBeNull()
    const initial = preview()
    expect(initial).not.toBeNull()
    await u.click(replay)
    const first = preview()
    expect(first).not.toBeNull()
    expect(first).not.toBe(initial)
    await u.click(replay)
    expect(preview()).not.toBeNull()
    expect(preview()).not.toBe(first)
    expect(inspector.getByLabelText('Codice SVG').textContent).not.toContain('pathLength')
  })

  it('clears stroke-draw when it ends or the preview size changes', async () => {
    const u = user()
    render(<App />)
    await u.click(screen.getByRole('button', { name: 'Apri Inspector' }))
    const dialog = screen.getByRole('dialog', { name: 'Moka' })
    const inspector = within(dialog)
    const replay = inspector.getByRole('button', { name: 'Riproduci stroke-draw' })
    const preview = () => dialog.querySelector('.preview-sizes')!
    await u.click(replay)
    expect(preview().getAttribute('data-replay')).toBe('true')
    const animationEnd = 'AnimationEvent' in window ? 'animationend' : 'webkitAnimationEnd'
    fireEvent(preview().querySelector('[pathLength]')!, Object.assign(
      new Event(animationEnd, { bubbles: true }), { animationName: 'inspectorStrokeDraw' },
    ))
    expect(preview().getAttribute('data-replay')).toBe('false')

    await u.click(replay)
    expect(preview().getAttribute('data-replay')).toBe('true')
    await u.click(inspector.getByRole('button', { name: '48px' }))
    expect(preview().querySelector('svg')?.getAttribute('width')).toBe('48')
    expect(preview().getAttribute('data-replay')).toBe('false')
  })

  it('opens the inspector at the globally selected size, even off the ruler', async () => {
    const u = user()
    render(<App />)
    fireEvent.change(screen.getByRole('slider', { name: 'Size' }), { target: { value: '36' } })
    await u.click(screen.getByLabelText('Anteprima Moka'))
    const dialog = screen.getByRole('dialog', { name: 'Moka' })
    expect(within(dialog).getByRole('button', { name: '36px', pressed: true })).toBeDefined()
    expect(dialog.querySelector('.preview-sizes svg')?.getAttribute('width')).toBe('36')
    expect(within(dialog).getByRole('button', { name: 'Scarica .png' }).textContent).toContain('36 × 36 px')
  })

  it('switches a dark official logo to monochrome and actual size only in its preview', async () => {
    const proto = SVGElement.prototype as unknown as { getBBox?: () => object }
    proto.getBBox = () => ({ x: 0, y: 10, width: 24, height: 4 })
    onTestFinished(() => { delete proto.getBBox })
    const u = user()
    history.replaceState(null, '', '#brands')
    render(<App />)
    fireEvent.change(screen.getByRole('searchbox', { name: 'Cerca' }), { target: { value: 'campari' } })
    await u.click(screen.getByRole('button', { name: 'Anteprima Campari' }))
    const dialog = screen.getByRole('dialog', { name: 'Campari' })
    const inspector = within(dialog)
    const preview = () => dialog.querySelector('.preview-sizes svg')!
    const officialFill = brands.find(({ name }) => name === 'campari')!.hex
    const originalBox = preview().getAttribute('viewBox')
    expect(originalBox).not.toBe('0 0 24 24')
    expect(preview().getAttribute('fill')).toBe(officialFill)
    await u.click(inspector.getByRole('button', { name: 'Scuro' }))
    await u.click(inspector.getByRole('button', { name: 'Vista 1:1' }))
    expect(preview().getAttribute('viewBox')).toBe('0 0 24 24')
    await u.click(inspector.getByRole('button', { name: 'Anteprima monocromatica' }))
    expect(preview().getAttribute('fill')).toBe('currentColor')
    expect(inspector.getByLabelText('Codice SVG').textContent).toContain(`fill="${officialFill}"`)
    await u.click(inspector.getByRole('button', { name: 'Vista 1:1' }))
    expect(preview().getAttribute('viewBox')).toBe(originalBox)
  })

  it('shows indented code and copies exactly what the inspector renders', async () => {
    const u = user()
    render(<App />)
    Object.defineProperty(window, 'isSecureContext', { value: true, configurable: true })
    await u.click(screen.getByLabelText('Anteprima Moka'))
    const inspector = within(screen.getByRole('dialog', { name: 'Moka' }))
    for (const format of ['SVG', 'React JSX', 'Vue', 'CSS URI']) {
      await u.click(inspector.getByRole('button', { name: format }))
      const code = inspector.getByLabelText(`Codice ${format}`)
      await u.click(inspector.getByRole('button', { name: `Copia ${format}` }))
      const copied = await navigator.clipboard.readText()
      expect(code.textContent).toBe(`${copied.replace(/\n$/, '')}\n`)
      expect(code.querySelectorAll('.code-line')).toHaveLength(copied.replace(/\n$/, '').split('\n').length)
    }
    await u.click(inspector.getByRole('button', { name: 'SVG' }))
    expect(inspector.getByLabelText('Codice SVG').textContent).toMatch(/^<svg[^\n]*>\n  <path [^\n]*\/>\n<\/svg>\n$/)
    expect(inspector.getByText('moka.svg')).toBeDefined()
    const importLine = iconAssets.find((i) => i.name === 'moka')!.importLine
    const command = 'npx shadcn@latest add https://raw.githubusercontent.com/bnistor4/icone-dev/main/registry/icon-moka.json'
    expect(inspector.getByTitle(importLine).textContent).toBe(importLine)
    expect(inspector.getByTitle(command).textContent).toBe(command)
    await u.click(inspector.getByRole('button', { name: 'Copia import' }))
    expect(await navigator.clipboard.readText()).toBe(iconAssets.find((i) => i.name === 'moka')!.importLine)
    await u.click(inspector.getByRole('button', { name: 'Copia comando shadcn' }))
    expect(await navigator.clipboard.readText()).toBe(command)
  })

  it('hides the effects button while keeping URL effects working', () => {
    flags.effectsButton = false
    history.replaceState(null, '', '?fx=ib#icons')
    onTestFinished(() => history.replaceState(null, '', location.pathname))
    const { container } = render(<App />)
    expect(screen.queryByText('Effetti')).toBeNull()
    expect(container.querySelector('.showcase')?.getAttribute('data-fx-i')).toBe('b')
  })

  it('jumps from the sidebar to each section without closing it on desktop', async () => {
    const u = user()
    render(<App />)
    const links = within(screen.getByRole('navigation', { name: 'Sezioni' }))
    const categories = within(screen.getByRole('complementary', { name: 'Categorie' }))
    const tabs = within(screen.getByRole('navigation', { name: 'Sezioni catalogo' }))
    expect(links.getAllByRole('button').map((button) => button.textContent?.replace(/ \d+$/, ''))).toEqual([
      'Tutto', 'Icone', 'Brand', 'Mappa d’Italia', 'Kit pronti',
    ])
    expect(links.getByRole('button', { name: /^Tutto /, current: 'page' })).toBeDefined()
    for (const [view, tab] of [[/^Tutto /, /^Tutto /], [/^Icone /, /^Icone /], [/^Brand /, /^Brand /], [/^Mappa d’Italia /, /^Mappe /]]) {
      expect(links.getByRole('button', { name: view }).querySelector('.count')?.textContent)
        .toBe(tabs.getByRole('button', { name: tab }).querySelector('.count')?.textContent)
    }
    await u.click(categories.getByRole('button', { name: /^Territorio / }))
    for (const [link, heading, hash] of [
      [/^Mappa d’Italia /, 'Mappa delle regioni', '#maps'], [/^Icone /, 'Icone', '#icons'],
      [/^Brand /, 'Brand', '#brands'], ['Kit pronti', 'Kits', '#kits'],
    ]) {
      await u.click(links.getByRole('button', { name: link }))
      expect(location.hash).toBe(hash)
      expect(document.activeElement).toBe(screen.getByRole('heading', { name: heading }))
      expect(links.getAllByRole('button', { current: 'page' })).toEqual([links.getByRole('button', { name: link })])
      if (hash === '#maps' || hash === '#kits') {
        expect(categories.queryByRole('group', { name: 'Per caso d’uso' })).toBeNull()
      } else {
        expect(categories.getByRole('group', { name: 'Per caso d’uso' })).toBeDefined()
        expect(categories.queryByRole('button', { pressed: true })).toBeNull()
      }
    }
    expect(categories.queryByText('Per caso d’uso')).toBeNull()
    expect(within(document.getElementById('results')!).getAllByRole('region')).toEqual([screen.getByRole('region', { name: 'Kits' })])
  })

  it('keeps creator credits and safe external links in the sidebar even without use-case filters', async () => {
    const u = user()
    render(<App />)
    const sidebar = within(screen.getByRole('complementary', { name: 'Categorie' }))
    const credits = sidebar.getByRole('region', { name: 'Crediti' })
    expect(credits.textContent).toContain('Costruito da Bogdan Nistor, grazie a Devin AI.')
    expect(credits.textContent).toContain('Devin Ambassador')
    expect(within(credits).getByText('Se vuoi provare Devin o costruire qualcosa insieme, parliamone!')).toBeDefined()
    for (const [name, href] of [
      ['Bogdan Nistor', 'https://bnistor.dev'], ['Devin AI', 'https://devin.ai'], ['Contattami', 'https://bnistor.dev'],
    ]) {
      const link = within(credits).getByRole('link', { name })
      expect(link.getAttribute('href')).toBe(href)
      expect(link.getAttribute('target')).toBe('_blank')
      expect(link.getAttribute('rel')).toBe('noopener noreferrer')
    }

    await u.click(sidebar.getByRole('button', { name: 'Kit pronti' }))
    expect(sidebar.queryByRole('group', { name: 'Per caso d’uso' })).toBeNull()
    expect(sidebar.getByRole('region', { name: 'Crediti' })).toBe(credits)
    await u.click(screen.getByRole('button', { name: 'Mostra o nascondi categorie' }))
    expect(screen.queryByRole('region', { name: 'Crediti' })).toBeNull()
  })

  it('toggles use-case filters without changing the sidebar destination counts', async () => {
    const u = user()
    render(<App />)
    const views = within(screen.getByRole('navigation', { name: 'Sezioni' }))
    const filters = within(screen.getByRole('group', { name: 'Per caso d’uso' }))
    const payments = filters.getByRole('button', { name: /^Pagamenti & PA /, pressed: false })
    const all = views.getByRole('button', { name: /^Tutto /, current: 'page' })
    const maps = views.getByRole('button', { name: 'Mappa d’Italia 147' })
    const viewLabels = () => views.getAllByRole('button').map((button) => button.textContent)
    const defaultLabels = viewLabels()
    expect(filters.queryByRole('button', { name: /^Tutte\b/ })).toBeNull()
    expect(filters.queryByRole('button', { pressed: true })).toBeNull()
    await u.click(payments)
    expect(filters.getByRole('button', { name: /^Pagamenti & PA /, pressed: true })).toBe(payments)
    expect(views.queryByRole('button', { current: 'page' })).toBeNull()
    expect(screen.queryByRole('heading', { name: 'Mappa delle regioni' })).toBeNull()
    expect(viewLabels()).toEqual(defaultLabels)
    await u.click(payments)
    expect(filters.queryByRole('button', { pressed: true })).toBeNull()
    expect(screen.getByRole('heading', { name: 'Mappa delle regioni' })).toBeDefined()

    fireEvent.click(payments)
    fireEvent.click(all)
    expect(views.getByRole('button', { name: /^Tutto /, current: 'page' })).toBe(all)
    expect(filters.queryByRole('button', { pressed: true })).toBeNull()
    expect(screen.getByRole('heading', { name: 'Mappa delle regioni' })).toBeDefined()

    await u.click(payments)
    fireEvent.change(screen.getByRole('searchbox', { name: 'Cerca' }), { target: { value: 'no-such-catalog-asset' } })
    expect(screen.getByRole('heading', { name: 'Nessun risultato' })).toBeDefined()
    expect(viewLabels()).toEqual(defaultLabels)
    await u.click(maps)
    expect(views.getByRole('button', { name: 'Mappa d’Italia 147', current: 'page' })).toBe(maps)
    expect(screen.getByRole('heading', { name: 'Mappa delle regioni' })).toBeDefined()
  })

  it.each(['#icons', '#brands', '#maps', '#kits', '#all?assets=icon:pizza,brand:ac-milan'])(
    'restores the full catalog from %s with the sidebar Tutto control', (hash) => {
      const scroll = vi.fn()
      Element.prototype.scrollIntoView = scroll
      onTestFinished(() => { delete (Element.prototype as Partial<Element>).scrollIntoView })
      history.replaceState(null, '', hash)
      render(<App />)
      const categories = within(screen.getByRole('complementary', { name: 'Categorie' }))
      const links = within(categories.getByRole('navigation', { name: 'Sezioni' }))
      const search = screen.getByRole('searchbox', { name: 'Cerca' })
      if (hash === '#maps') fireEvent.click(screen.getByRole('button', { name: 'Nord-Ovest' }))
      if (hash.startsWith('#all')) {
        fireEvent.click(categories.getByRole('button', { name: /^Food & DOP / }))
        expect(categories.getByRole('button', { name: /^Food & DOP /, pressed: true })).toBeDefined()
      }
      if (hash !== '#kits') fireEvent.change(search, { target: { value: 'no-such-catalog-asset' } })
      if (hash.startsWith('#all')) expect(screen.getByRole('heading', { name: 'Nessun risultato' })).toBeDefined()
      scroll.mockClear()
      fireEvent.click(links.getByRole('button', { name: /^Tutto / }))
      expect(location.hash).toBe('#all')
      expect(search).toHaveProperty('value', '')
      expect(screen.queryByRole('button', { name: 'Rimuovi filtro raccolta' })).toBeNull()
      expect(links.getByRole('button', { name: /^Tutto /, current: 'page' })).toBeDefined()
      expect(categories.queryByRole('button', { pressed: true })).toBeNull()
      expect(screen.getByLabelText('Anteprima Moka')).toBeDefined()
      expect(screen.getByLabelText('Anteprima Ferrari')).toBeDefined()
      expect(screen.getByRole('button', { name: 'Tutta Italia', pressed: true })).toBeDefined()
      expect(scroll.mock.contexts).toEqual([document.getElementById('results')])
      expect(document.activeElement).toBe(document.getElementById('results'))
    },
  )

  it('supports a Kits deep link and switches back to asset results when searching', async () => {
    const u = user()
    history.replaceState(null, '', '#kits')
    render(<App />)
    const tabs = within(screen.getByRole('navigation', { name: 'Sezioni catalogo' }))
    expect(tabs.getByRole('button', { name: 'Kit', current: 'page' })).toBeDefined()
    expect(screen.getByRole('heading', { name: 'Checkout Italia' })).toBeDefined()
    const search = screen.getByRole('searchbox', { name: 'Cerca' })
    await u.type(search, 'moka')
    expect(location.hash).toBe('#all')
    expect(screen.queryByRole('region', { name: 'Kits' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Anteprima Moka' })).toBeDefined()
    await u.click(tabs.getByRole('button', { name: 'Kit' }))
    expect(location.hash).toBe('#kits')
    expect(search).toHaveProperty('value', '')
    expect(screen.getByRole('region', { name: 'Kits' })).toBeDefined()
    history.replaceState(null, '', '#icons')
    fireEvent(window, new HashChangeEvent('hashchange'))
    expect(within(screen.getByRole('navigation', { name: 'Sezioni' })).getByRole('button', { name: /^Icone /, current: 'page' })).toBeDefined()
    expect(screen.queryByRole('region', { name: 'Kits' })).toBeNull()
    history.replaceState(null, '', '#kits')
    fireEvent(window, new HashChangeEvent('hashchange'))
    expect(tabs.getByRole('button', { name: 'Kit', current: 'page' })).toBeDefined()
    expect(screen.getByRole('region', { name: 'Kits' })).toBeDefined()
  })

  it('allows for a heading still rising when it jumps to it', async () => {
    const u = user()
    render(<App />)
    const link = within(screen.getByRole('navigation', { name: 'Sezioni' })).getByRole('button', { name: /^Brand / })
    await u.click(link)
    const heading = screen.getByRole('heading', { name: 'Brand' })
    expect(heading.style.scrollMarginTop).toContain('18px')
    heading.parentElement!.style.transform = 'matrix(1, 0, 0, 1, 0, 10)'
    await u.click(link)
    expect(heading.style.scrollMarginTop).toContain('28px')
  })

  it('scrolls to the results when a category is picked', async () => {
    const scroll = vi.fn()
    Element.prototype.scrollIntoView = scroll
    onTestFinished(() => { delete (Element.prototype as Partial<Element>).scrollIntoView })
    render(<App />)
    await user().click(within(screen.getByRole('complementary', { name: 'Categorie' })).getByRole('button', { name: /^Sport / }))
    expect(scroll.mock.contexts).toEqual([document.getElementById('results')])
    expect(document.activeElement).toBe(document.getElementById('results'))
  })

  it('starts on the six defaults without reading old effects', async () => {
    localStorage.setItem('italia-svg-fx-v2', JSON.stringify({ i: 'b', m: 'c' }))
    const { container } = render(<App />)
    const showcase = container.querySelector('.showcase')
    for (const [slot, variant] of Object.entries({ i: 'c', g: 'b', r: 'd', c: 'b', m: 'a', b: 'b' })) {
      expect(showcase?.getAttribute(`data-fx-${slot}`)).toBe(variant)
    }
    await user().click(screen.getByText('Effetti', { selector: 'summary' }))
    const panel = within(screen.getByRole('region', { name: 'Pannello Effetti' }))
    expect(panel.getAllByRole('group')).toHaveLength(6)
    expect(panel.getAllByRole('button', { pressed: false })).toHaveLength(18)
    for (const variant of ['Wiggle', 'Spotlight', 'Hero Rise', 'Particles', 'Spring Up', 'Dot Matrix']) {
      expect(panel.getByRole('button', { name: new RegExp(variant), pressed: true })).toBeDefined()
    }
  })

  it('restores effect settings with URL precedence, persists changes, and can reset', async () => {
    const u = user()
    localStorage.setItem('italia-svg-fx-v3', JSON.stringify({ i: 'b', m: 'c' }))
    history.replaceState(null, '', '?fx=id,mx#icons')
    render(<App />)
    await u.click(screen.getByText('Effetti', { selector: 'summary' }))
    const panel = within(screen.getByRole('region', { name: 'Pannello Effetti' }))
    expect(panel.getByRole('button', { name: /Chip Tag/, pressed: true })).toBeDefined()
    expect(panel.getByRole('button', { name: /Crisp Rise/, pressed: true })).toBeDefined()
    await u.click(panel.getByRole('button', { name: /Instant/ }))
    expect(new URLSearchParams(location.search).get('fx')).toContain('md')
    expect(JSON.parse(localStorage.getItem('italia-svg-fx-v3')!).m).toBe('d')
    expect(location.hash).toBe('#icons')
    await u.click(panel.getByRole('button', { name: 'Reimposta effetti' }))
    expect(panel.getByRole('button', { name: /Spring Up/, pressed: true })).toBeDefined()
    expect(new URLSearchParams(location.search).get('fx')).toBe('ic,gb,rd,cb,ma,bb')
    await u.click(screen.getByRole('button', { name: '❚❚ Pausa', pressed: false }))
    expect(screen.getByRole('button', { name: '❚❚ Pausa', pressed: true })).toBeDefined()
  })

  it('opens the Inspector from the hero marquee without exposing duplicate tiles', async () => {
    render(<App />)
    const hero = screen.getByRole('region', { name: 'icone.dev' })
    const tiles = within(hero).getAllByRole('button', { name: /^Apri Inspector: / })
    const duplicateTiles = hero.querySelectorAll('button[aria-hidden="true"]')
    expect(tiles).toHaveLength(20)
    expect(duplicateTiles).toHaveLength(tiles.length)
    expect(Array.from(duplicateTiles).every((tile) => tile.getAttribute('tabindex') === '-1')).toBe(true)
    await user().click(tiles[0])
    expect(screen.getByRole('dialog', { name: tiles[0].getAttribute('aria-label')?.replace('Apri Inspector: ', '') })).toBeDefined()
  })

  it('restores focus to the previous control after opening a duplicate hero marquee tile', async () => {
    const u = user()
    render(<App />)
    const hero = screen.getByRole('region', { name: 'icone.dev' })
    const pause = within(hero).getByRole('button', { name: '❚❚ Pausa' })
    const duplicate = hero.querySelector<HTMLButtonElement>('button[aria-hidden="true"]')!
    pause.focus()
    await u.click(duplicate)
    const dialog = screen.getByRole('dialog', { name: 'Moka' })
    await u.click(within(dialog).getByRole('button', { name: 'Chiudi' }))
    expect(document.activeElement).toBe(pause)
  })
})
