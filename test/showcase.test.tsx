// @vitest-environment jsdom
import { brands } from '@italia-svg/brands'
import { icons } from '@italia-svg/icons'
import { getRegion, italySvg, macroAreaSvg, regions, regionSvg } from '@italia-svg/maps'
import * as municipalityMaps from '@italia-svg/maps/municipalities'
import * as provinceMaps from '@italia-svg/maps/provinces'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { crc32 } from 'node:zlib'
import { createElement, isValidElement, type FC, type ReactNode, type SVGProps } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import ts from 'typescript'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi, onTestFinished } from 'vitest'
import { App } from '../apps/showcase/src/App'
import { ExplorerErrorBoundary } from '../apps/showcase/src/components/ExplorerErrorBoundary'
import { defaultAppearance } from '../apps/showcase/src/lib/appearance'
import { decodeAssetHash, encodeAssetHash } from '../apps/showcase/src/lib/assetShare'
import { brandSummaries, iconAssets, loadBrandCatalog } from '../apps/showcase/src/lib/assets'
import { brandAssets } from '../apps/showcase/src/lib/brandGeometry'
import { buildAssetZip } from '../apps/showcase/src/lib/bulkExport'
import { componentName, svgToJsx } from '../apps/showcase/src/lib/jsx'
import { createKits, kitSprite } from '../apps/showcase/src/lib/kits'
import { blankMap, decodeMapHash, encodeMapHash, paintPoster } from '../apps/showcase/src/lib/mapShare'
import { matches, rankSearch } from '../apps/showcase/src/lib/search'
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
    expect(html.querySelector('#root > main > h1')?.textContent).toBe('Loghi, icone e mappe SVG italiane open source')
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

async function zipFiles(blob: Blob) {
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
    files.set(path, decoder.decode(data))
    central += 46 + nameLength + u16(central + 30) + u16(central + 32)
  }
  expect(central).toBe(end)
  return files
}

const moka = { kind: 'icon', name: 'moka' } as const

describe('asset exports', () => {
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
    const assets = [...iconAssets, ...brandAssets(true)]
    const verticalsOf = (name: string) => assetVerticals(assets.find((asset) => asset.name === name)!)
    expect(verticalsOf('moneyfarm')).toEqual(['Finanza', 'Startup italiane'])
    expect(verticalsOf('exein')).toEqual(['Marchi & Lifestyle', 'Startup italiane'])
    for (const name of ['notion', 'vercel', 'scalestack', 'netsec', 'enel', 'moka']) {
      expect(verticalsOf(name)).not.toContain('Startup italiane')
    }
    expect(assets.filter((asset) => assetVerticals(asset).includes('Startup italiane'))).toHaveLength(86)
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
    expect(doc.querySelector('a')?.textContent).toBe('italia-svg')
    expect(doc.querySelector('a')?.getAttribute('href')).toBe('https://github.com/bnistor4/italia-svg')
  })

  it.each(['地図'.repeat(25), '🇮🇹'.repeat(20), 'W'.repeat(70)])('fits a wide poster title inside the canvas', (title) => {
    const { svg, width } = paintPoster({ ...blankMap, title })
    const heading = new DOMParser().parseFromString(svg, 'image/svg+xml').querySelector('text')
    expect(heading?.textContent).toBe(title)
    expect(heading?.getAttribute('text-anchor')).toBe('middle')
    expect(heading?.getAttribute('textLength')).toBe(String(width - 72))
    expect(heading?.getAttribute('lengthAdjust')).toBe('spacingAndGlyphs')
  })
})

describe('kit sprites', () => {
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
    await u.click(screen.getByRole('button', { name: /^Brand \d/ }))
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
    expect(files).toEqual(['italia-svg-icone.zip', 'italia-svg-brand.zip', 'italia-svg-mappe.zip', 'italia-svg-selezione.zip'])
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
    const command = 'npx shadcn@latest add https://raw.githubusercontent.com/bnistor4/italia-svg/main/registry/icon-moka.json'
    expect(inspector.getByText(command)).toBeDefined()
    await u.click(inspector.getByRole('button', { name: 'Copia comando shadcn' }))
    expect(await navigator.clipboard.readText()).toBe(command)
    await u.click(inspector.getByRole('button', { name: '48px' }))
    await u.click(inspector.getByRole('button', { name: 'Copia prompt per agenti AI' }))
    const prompt = await navigator.clipboard.readText()
    for (const text of ['Moka', command, "import { moka } from '@italia-svg/icons'", '48px', '1.5', '#1F4BFF', '<svg']) {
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
    expect(screen.getByRole('button', { name: /^Icone /, current: 'page' })).toBeDefined()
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

  it('uses the Graphite checkerboard preview ink when exporting an asset without a custom color', async () => {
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
    await u.click(inspector.getByRole('button', { name: 'Scacchiera' }))
    const preview = dialog.querySelector<HTMLDivElement>('.inspector-preview')!
    const css = document.createElement('style')
    css.textContent = '[data-theme="graphite"] .inspector-preview[data-stage="checker"] { color: #f4f4fa }'
    document.head.append(css)
    try {
      await u.click(inspector.getByRole('button', { name: 'Scarica .png' }))
      const svg = new TextDecoder().decode(await blobBuffer(createObjectURL.mock.calls[0][0]))
      expect(getComputedStyle(preview).color).toBe('rgb(244, 244, 250)')
      expect(svg).toContain('stroke="rgb(244, 244, 250)"')
    } finally {
      css.remove()
    }
  })

  it('filters Italian startups without removing them from their sector', async () => {
    const u = user()
    render(<App />)
    const categories = within(screen.getByRole('complementary', { name: 'Categorie' }))
    await u.click(categories.getByRole('button', { name: 'Startup italiane 86' }))
    expect(screen.getByLabelText('Anteprima Moneyfarm')).toBeDefined()
    expect(screen.queryByLabelText('Anteprima Notion')).toBeNull()
    await u.click(categories.getByRole('button', { name: /^Finanza / }))
    expect(screen.getByLabelText('Anteprima Moneyfarm')).toBeDefined()
  })

  it('finds Italian startups by the category name', async () => {
    const u = user()
    render(<App />)
    await u.type(screen.getByLabelText('Cerca'), 'Startup italiane')
    const categories = within(screen.getByRole('complementary', { name: 'Categorie' }))
    expect(categories.getByRole('button', { name: 'Startup italiane 86' })).toBeDefined()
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
    await u.click(screen.getByRole('button', { name: /^Brand / }))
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
    await u.click(section.getByRole('button', { name: 'Copia kit Checkout Italia' }))
    const svg = new DOMParser().parseFromString(await navigator.clipboard.readText(), 'image/svg+xml')
    expect(svg.querySelector('parsererror')).toBeNull()
    expect(svg.querySelectorAll('symbol')).toHaveLength(8)
    expect(svg.querySelector('symbol#brand-satispay')?.hasAttribute('viewBox')).toBe(true)
    await u.click(section.getByRole('button', { name: 'Copia kit Regioni d’Italia' }))
    expect(await navigator.clipboard.readText()).toContain('<!-- Region geometry © ISTAT')
    await u.click(section.getByRole('button', { name: 'Scarica SVG kit Regioni d’Italia' }))
    expect(files).toEqual(['regioni-italia.svg'])
    createObjectURL.mockImplementationOnce(() => { throw new Error('Unavailable') })
    await u.click(section.getByRole('button', { name: 'Scarica SVG kit Regioni d’Italia' }))
    expect(screen.getByRole('status').textContent).toBe('Impossibile scaricare il kit')
  })

  it('explores provinces in the selected region, copies their SVG and returns to regions', async () => {
    const u = user()
    vi.stubGlobal('isSecureContext', true)
    history.replaceState(null, '', '#maps')
    render(<App />)
    expect(screen.queryByRole('group', { name: /^Province:/ })).toBeNull()
    const regions = within(screen.getByRole('list', { name: 'Regioni italiane' }))
    await u.click(regions.getByRole('button', { name: 'Lazio' }))
    await u.click(screen.getByRole('button', { name: 'Esplora province: Lazio' }))

    const map = within(await screen.findByRole('group', { name: 'Province: Lazio' }))
    expect(map.getAllByRole('button')).toHaveLength(5)
    const paths = map.getAllByRole('button')
    expect(paths.filter((path) => path.getAttribute('tabindex') === '0')).toEqual([paths[0]])
    paths[0].focus()
    await u.keyboard('{ArrowUp}')
    expect(document.activeElement).toBe(paths.at(-1))
    expect(paths.filter((path) => path.getAttribute('tabindex') === '0')).toEqual([paths.at(-1)])
    await u.keyboard('{Home}{ArrowDown}')
    expect(document.activeElement).toBe(paths[1])
    const roma = map.getByRole('button', { name: 'Roma' })
    fireEvent.keyDown(roma, { key: 'Enter' })
    expect(roma.getAttribute('aria-pressed')).toBe('true')
    expect(screen.getByText('Città metropolitana · RM · ISTAT 058')).toBeDefined()
    await u.click(screen.getByRole('button', { name: 'SVG provincia' }))
    const svg = new DOMParser().parseFromString(await navigator.clipboard.readText(), 'image/svg+xml')
    expect(svg.querySelector('path#province-058')).not.toBeNull()
    expect(svg.querySelector('metadata')?.textContent).toContain('CC BY 4.0')

    const types = within(screen.getByRole('group', { name: 'Tipo di provincia' }))
    await u.click(types.getByRole('button', { name: 'Province' }))
    expect(map.queryByRole('button', { name: 'Roma' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'SVG provincia' })).toBeNull()
    expect(screen.getByText('4 province')).toBeDefined()
    await u.click(types.getByRole('button', { name: 'Città metropolitane' }))
    expect(map.getAllByRole('button')).toHaveLength(1)
    expect(map.getByRole('button', { name: 'Roma' }).getAttribute('tabindex')).toBe('0')
    expect(within(screen.getByRole('list', { name: 'Elenco province: Lazio' })).getByRole('button', { name: 'Roma' })).toBeDefined()
    await u.click(types.getByRole('button', { name: 'Tutte' }))
    expect(map.getAllByRole('button')).toHaveLength(5)

    await u.click(screen.getByRole('button', { name: 'Torna alle regioni' }))
    expect(screen.queryByRole('group', { name: 'Province: Lazio' })).toBeNull()
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Esplora province: Lazio' }))
    const restored = within(screen.getByRole('list', { name: 'Regioni italiane' }))
    expect(restored.getByRole('button', { name: 'Lazio', pressed: true })).toBeDefined()
    await u.click(restored.getByRole('button', { name: 'Sardegna' }))
    await u.click(screen.getByRole('button', { name: 'Esplora province: Sardegna' }))
    const sardegna = within(await screen.findByRole('group', { name: 'Province: Sardegna' }))
    expect(sardegna.getAllByRole('button')).toHaveLength(8)
    expect(sardegna.getByRole('button', { name: 'Gallura Nord-Est Sardegna' })).toBeDefined()
    await u.click(screen.getByRole('button', { name: 'Colora la tua mappa d’Italia' }))
    expect(screen.queryByRole('group', { name: 'Province: Sardegna' })).toBeNull()
    expect(screen.getByRole('group', { name: 'Mappa delle regioni italiane' })).toBeDefined()
  })

  it('switches territorial levels and keeps the region and province context', async () => {
    const u = user()
    history.replaceState(null, '', '#maps')
    render(<App />)
    const levels = within(screen.getByRole('group', { name: 'Livello territoriale' }))
    const regionLevel = levels.getByRole('button', { name: 'Regioni', pressed: true })
    const provinceLevel = levels.getByRole('button', { name: 'Province' })
    const municipalityLevel = levels.getByRole('button', { name: 'Comuni' })
    await u.click(provinceLevel)
    expect(await screen.findByRole('group', { name: `Province: ${regions[0].name}` })).toBeDefined()
    expect(provinceLevel.getAttribute('aria-pressed')).toBe('true')
    expect(screen.queryByRole('group', { name: 'Macro-area ISTAT' })).toBeNull()

    const regionPicker = screen.getByRole('button', { name: `Regione ${regions[0].name}` })
    await u.click(regionPicker)
    await u.click(within(screen.getByRole('listbox', { name: 'Regione' })).getByRole('option', { name: 'Lazio' }))
    expect(await screen.findByRole('group', { name: 'Province: Lazio' })).toBeDefined()
    expect(document.activeElement).toBe(regionPicker)

    await u.click(regionLevel)
    expect(screen.getByRole('group', { name: 'Macro-area ISTAT' })).toBeDefined()
    expect(within(screen.getByRole('list', { name: 'Regioni italiane' })).getByRole('button', { name: 'Lazio', pressed: true })).toBeDefined()
    await u.click(municipalityLevel)
    const lazio = await provinceMaps.loadProvinces('12')
    const [first] = lazio!.provinces
    expect(await screen.findByRole('group', { name: `Comuni: ${first.name}` })).toBeDefined()
    expect(municipalityLevel.getAttribute('aria-pressed')).toBe('true')
    expect(document.activeElement).toBe(municipalityLevel)
    await u.click(provinceLevel)
    expect(within(screen.getByRole('group', { name: 'Province: Lazio' })).getByRole('button', { name: first.name, pressed: true })).toBeDefined()
    expect(screen.getByRole('button', { name: 'SVG provincia' })).toBeDefined()
    await u.click(municipalityLevel)
    expect(await screen.findByRole('group', { name: `Comuni: ${first.name}` })).toBeDefined()

    const provincePicker = screen.getByRole('button', { name: `Provincia ${first.name}` })
    await u.click(provincePicker)
    await u.click(within(screen.getByRole('listbox', { name: 'Provincia' })).getByRole('option', { name: 'Roma' }))
    expect(await screen.findByRole('group', { name: 'Comuni: Roma' })).toBeDefined()
    expect(document.activeElement).toBe(provincePicker)
    await u.click(provinceLevel)
    expect(within(screen.getByRole('group', { name: 'Province: Lazio' })).getByRole('button', { name: 'Roma', pressed: true })).toBeDefined()
    await u.click(municipalityLevel)
    expect(await screen.findByRole('group', { name: 'Comuni: Roma' })).toBeDefined()

    await u.click(screen.getByRole('button', { name: 'Regione Lazio' }))
    await u.click(within(screen.getByRole('listbox', { name: 'Regione' })).getByRole('option', { name: 'Lombardia' }))
    const lombardia = await provinceMaps.loadProvinces('03')
    const defaultProvince = lombardia!.provinces[0].name
    expect(await screen.findByRole('group', { name: `Comuni: ${defaultProvince}` })).toBeDefined()
    expect(screen.getByRole('button', { name: `Provincia ${defaultProvince}` })).toBeDefined()
    expect(screen.queryByRole('group', { name: 'Comuni: Roma' })).toBeNull()
  })

  it('uses the filtered regions when switching levels without a region selection', async () => {
    history.replaceState(null, '', '#maps')
    render(<App />)
    const levels = within(screen.getByRole('group', { name: 'Livello territoriale' }))
    const filters = within(screen.getByRole('group', { name: 'Macro-area ISTAT' }))
    fireEvent.click(filters.getByRole('button', { name: 'Centro' }))
    const regionList = within(screen.getByRole('list', { name: 'Regioni italiane' }))
    const firstVisible = regionList.getAllByRole('button', { pressed: false })[0].textContent
    fireEvent.click(levels.getByRole('button', { name: 'Province' }))
    expect(await screen.findByRole('group', { name: `Province: ${firstVisible}` })).toBeDefined()

    fireEvent.click(levels.getByRole('button', { name: 'Regioni' }))
    fireEvent.click(within(screen.getByRole('group', { name: 'Macro-area ISTAT' })).getByRole('button', { name: 'Tutta Italia' }))
    fireEvent.change(screen.getByRole('searchbox', { name: 'Cerca' }), { target: { value: 'Lombardia' } })
    fireEvent.click(levels.getByRole('button', { name: 'Comuni' }))
    const lombardia = await provinceMaps.loadProvinces('03')
    expect(await screen.findByRole('group', { name: `Comuni: ${lombardia!.provinces[0].name}` })).toBeDefined()
    expect(screen.getByRole('button', { name: 'Regione Lombardia' })).toBeDefined()
  })

  it('keeps the open region when clearing a search reveals regions in a different macro-area', async () => {
    history.replaceState(null, '', '#maps')
    render(<App />)
    fireEvent.click(within(screen.getByRole('group', { name: 'Macro-area ISTAT' })).getByRole('button', { name: 'Centro' }))
    const search = screen.getByRole('searchbox', { name: 'Cerca' })
    fireEvent.change(search, { target: { value: 'Lombardia' } })
    expect(screen.getByText('Nessuna regione corrisponde ai filtri.')).toBeDefined()
    fireEvent.click(within(screen.getByRole('group', { name: 'Livello territoriale' })).getByRole('button', { name: 'Province' }))
    const name = regions[0].name
    const map = await screen.findByRole('group', { name: `Province: ${name}` })

    fireEvent.change(search, { target: { value: '' } })
    expect(screen.getByRole('group', { name: `Province: ${name}` })).toBe(map)
  })

  it('uses the active province filter for the default Comuni province', async () => {
    history.replaceState(null, '', '#maps')
    render(<App />)
    const levels = within(screen.getByRole('group', { name: 'Livello territoriale' }))
    fireEvent.click(within(screen.getByRole('list', { name: 'Regioni italiane' })).getByRole('button', { name: 'Lazio' }))
    fireEvent.click(levels.getByRole('button', { name: 'Province' }))
    await screen.findByRole('group', { name: 'Province: Lazio' })
    const types = within(screen.getByRole('group', { name: 'Tipo di provincia' }))
    fireEvent.click(types.getByRole('button', { name: 'Città metropolitane' }))
    fireEvent.click(levels.getByRole('button', { name: 'Comuni' }))
    expect(await screen.findByRole('group', { name: 'Comuni: Roma' })).toBeDefined()

    fireEvent.click(levels.getByRole('button', { name: 'Province' }))
    const restoredTypes = within(screen.getByRole('group', { name: 'Tipo di provincia' }))
    expect(restoredTypes.getByRole('button', { name: 'Città metropolitane', pressed: true })).toBeDefined()
    expect(within(screen.getByRole('group', { name: 'Province: Lazio' })).getByRole('button', { name: 'Roma', pressed: true })).toBeDefined()
  })

  it('keeps the region picker usable when no provinces are available for Comuni', async () => {
    vi.spyOn(provinceMaps, 'loadProvinces').mockResolvedValueOnce({ regionCode: regions[0].istatCode, viewBox: '0 0 100 100', provinces: [] })
    history.replaceState(null, '', '#maps')
    render(<App />)
    fireEvent.click(within(screen.getByRole('group', { name: 'Livello territoriale' })).getByRole('button', { name: 'Comuni' }))
    expect(await screen.findByText('Nessuna provincia disponibile')).toBeDefined()
    expect(screen.getByRole('button', { name: 'Provincia' })).toHaveProperty('disabled', true)
    expect(screen.getByRole('button', { name: `Regione ${regions[0].name}` })).toHaveProperty('disabled', false)
    expect(screen.queryByRole('group', { name: /^Comuni:/ })).toBeNull()
  })

  it('retries loading provinces when jumping straight to Comuni', async () => {
    const region = regions[0]
    const data = await provinceMaps.loadProvinces(region.istatCode)
    const load = vi.spyOn(provinceMaps, 'loadProvinces').mockRejectedValueOnce(new Error('Unavailable'))
    history.replaceState(null, '', '#maps')
    render(<App />)
    fireEvent.click(within(screen.getByRole('group', { name: 'Livello territoriale' })).getByRole('button', { name: 'Comuni' }))
    const retry = await screen.findByRole('button', { name: 'Riprova' })
    expect(screen.getByText('Impossibile caricare le province')).toBeDefined()
    expect(screen.getByRole('button', { name: 'Provincia' })).toHaveProperty('disabled', true)
    fireEvent.click(retry)
    expect(await screen.findByRole('group', { name: `Comuni: ${data!.provinces[0].name}` })).toBeDefined()
    expect(load.mock.calls).toEqual([[region.istatCode], [region.istatCode]])
  })

  it('keeps the map canvas sized while province geometry loads', async () => {
    const loaded = await provinceMaps.loadProvinces('12')
    let finish: (map: typeof loaded) => void = () => {}
    vi.spyOn(provinceMaps, 'loadProvinces').mockImplementationOnce(() => new Promise((resolve) => { finish = resolve }))
    history.replaceState(null, '', '#maps')
    render(<App />)
    const map = screen.getByRole('group', { name: 'Mappa delle regioni italiane' })
    const regionViewBox = map.getAttribute('viewBox')
    fireEvent.click(within(map).getByRole('button', { name: 'Lazio' }))
    fireEvent.click(screen.getByRole('button', { name: 'Esplora province: Lazio' }))

    await waitFor(() => expect(screen.getByText('Caricamento province…').getAttribute('aria-live')).toBe('polite'))
    const canvas = screen.getByText('Caricamento province…').parentElement
    expect(canvas?.querySelector('svg.map[aria-hidden="true"]')?.getAttribute('viewBox')).toBe(regionViewBox)
    finish(loaded)
    const provinces = await screen.findByRole('group', { name: 'Province: Lazio' })
    expect(canvas?.querySelector('svg.map')).toBe(provinces)
  })

  it('keeps the showcase mounted if a lazy explorer fails and retries with a fresh load', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const load = vi.fn(async () => ({ default: () => <p>Esploratore caricato</p> }))
      .mockRejectedValueOnce(new Error('UI chunk unavailable'))
    const onBack = vi.fn()
    history.replaceState(null, '', '#maps')
    render(<>
      <App />
      <ExplorerErrorBoundary load={load} explorerProps={{ onBack }} title="Lazio"
        backLabel="Torna alle regioni" loadingLabel="Caricamento province…" viewBox="0 0 600 600" />
    </>)
    const search = screen.getByRole('searchbox', { name: 'Cerca' })
    fireEvent.change(search, { target: { value: 'lazio' } })
    expect((await screen.findByRole('alert')).textContent).toBe('Impossibile caricare l’esploratore')
    expect(screen.getByRole('searchbox', { name: 'Cerca' })).toBe(search)
    expect(search).toHaveProperty('value', 'lazio')
    fireEvent.click(screen.getByRole('button', { name: 'Torna alle regioni' }))
    expect(onBack).toHaveBeenCalledOnce()
    const retry = screen.getByRole('button', { name: 'Riprova' })
    expect(document.activeElement).toBe(retry)
    fireEvent.click(retry)
    expect(await screen.findByText('Esploratore caricato')).toBeDefined()
    expect(load).toHaveBeenCalledTimes(2)
    expect(screen.queryByRole('alert')).toBeNull()
    expect(screen.getByRole('searchbox', { name: 'Cerca' })).toBe(search)
  })

  const openRomaMunicipalities = async () => {
    history.replaceState(null, '', '#maps')
    render(<App />)
    fireEvent.click(within(screen.getByRole('list', { name: 'Regioni italiane' })).getByRole('button', { name: 'Lazio' }))
    fireEvent.click(screen.getByRole('button', { name: 'Esplora province: Lazio' }))
    const provinces = within(await screen.findByRole('group', { name: 'Province: Lazio' }))
    fireEvent.click(provinces.getByRole('button', { name: 'Roma' }))
    fireEvent.click(screen.getByRole('button', { name: 'Esplora comuni: Roma' }))
  }

  it('explores, filters and exports municipalities, then restores the selected province and focus', async () => {
    const u = user()
    const { files, createObjectURL } = downloads()
    vi.stubGlobal('isSecureContext', true)
    const load = vi.spyOn(municipalityMaps, 'loadProvinceMunicipalities')
    await openRomaMunicipalities()
    const mapElement = await screen.findByRole('group', { name: 'Comuni: Roma' })
    const map = within(mapElement)
    expect(load).toHaveBeenCalledWith('12', '058')
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Torna alle province' }))
    expect(screen.getByText(/121 comuni/).getAttribute('aria-live')).toBe('polite')
    const paths = map.getAllByRole('button')
    expect(paths.filter((path) => path.getAttribute('tabindex') === '0')).toEqual([paths[0]])
    paths[0].focus()
    await u.keyboard('{End}{ArrowRight}')
    expect(document.activeElement).toBe(paths[0])
    await u.keyboard('{ArrowDown} ')
    expect(paths[1].getAttribute('aria-pressed')).toBe('true')

    const search = screen.getByRole('searchbox', { name: 'Cerca comune' })
    fireEvent.change(search, { target: { value: 'zzzz' } })
    expect(screen.getByText(/0 di 121 comuni/)).toBeDefined()
    expect(screen.getByText('Nessun comune corrisponde alla ricerca.')).toBeDefined()
    expect(map.queryAllByRole('button')).toHaveLength(0)
    expect(mapElement.querySelectorAll('path.is-dimmed')).toHaveLength(121)
    fireEvent.change(search, { target: { value: 'ROMA' } })
    expect(map.getByRole('button', { name: 'Roma' })).toBeDefined()
    fireEvent.change(search, { target: { value: '058091' } })
    expect(screen.getByText(/1 di 121 comuni/)).toBeDefined()
    expect(map.getAllByRole('button')).toEqual([map.getByRole('button', { name: 'Roma' })])
    expect(map.getByRole('button', { name: 'Roma' }).getAttribute('tabindex')).toBe('0')
    const list = within(screen.getByRole('list', { name: 'Elenco comuni: Roma' }))
    await u.click(list.getByRole('button', { name: 'Roma' }))
    expect(list.getByRole('button', { name: 'Roma', pressed: true })).toBeDefined()

    const panel = within(screen.getByRole('region', { name: 'Comune selezionato' }))
    expect(panel.getByText('Roma (RM) · ISTAT 058091')).toBeDefined()
    await u.click(panel.getByRole('button', { name: 'SVG comune' }))
    const svg = await navigator.clipboard.readText()
    const parsed = new DOMParser().parseFromString(svg, 'image/svg+xml')
    expect(parsed.querySelector('path#municipality-058091')?.getAttribute('data-province-code')).toBe('058')
    expect(parsed.querySelector('metadata')?.textContent).toContain('CC BY 4.0')
    await u.click(panel.getByRole('button', { name: 'JSX comune' }))
    const jsx = await navigator.clipboard.readText()
    expect(jsx).toBe(svgToJsx(svg, 'Municipality058091Map'))
    await u.click(panel.getByRole('button', { name: 'Scarica SVG' }))
    expect(files).toEqual(['municipality-058091.svg'])
    expect(new TextDecoder().decode(await blobBuffer(createObjectURL.mock.calls[0][0]))).toBe(svg)
    createObjectURL.mockImplementationOnce(() => { throw new Error('Unavailable') })
    await u.click(panel.getByRole('button', { name: 'Scarica SVG' }))
    expect(screen.getByRole('status').textContent).toBe('Impossibile scaricare il comune')

    await u.click(screen.getByRole('button', { name: 'Torna alle province' }))
    expect(screen.queryByRole('group', { name: 'Comuni: Roma' })).toBeNull()
    expect(within(screen.getByRole('group', { name: 'Province: Lazio' })).getByRole('button', { name: 'Roma', pressed: true })).toBeDefined()
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Esplora comuni: Roma' }))
  })

  it('can retry a municipality geometry failure in the same province', async () => {
    const load = vi.spyOn(municipalityMaps, 'loadProvinceMunicipalities').mockRejectedValueOnce(new Error('Unavailable'))
    await openRomaMunicipalities()
    const retry = await screen.findByRole('button', { name: 'Riprova' })
    expect(screen.getByRole('heading', { name: 'Roma' })).toBeDefined()
    expect(screen.getByText('Impossibile caricare i comuni')).toBeDefined()
    fireEvent.click(retry)
    expect(await screen.findByRole('group', { name: 'Comuni: Roma' })).toBeDefined()
    expect(load.mock.calls).toEqual([['12', '058'], ['12', '058']])
  })

  it('can retry failed province geometry without losing the region context', async () => {
    vi.spyOn(provinceMaps, 'loadProvinces').mockRejectedValueOnce(new Error('Unavailable'))
    history.replaceState(null, '', '#maps')
    render(<App />)
    fireEvent.click(within(screen.getByRole('list', { name: 'Regioni italiane' })).getByRole('button', { name: 'Lazio' }))
    fireEvent.click(screen.getByRole('button', { name: 'Esplora province: Lazio' }))
    const retry = await screen.findByRole('button', { name: 'Riprova' })
    expect(screen.getByRole('heading', { name: 'Lazio' })).toBeDefined()
    expect(screen.getByText('Impossibile caricare le province')).toBeDefined()
    fireEvent.click(retry)
    expect(await screen.findByRole('group', { name: 'Province: Lazio' })).toBeDefined()
  })

  it('returns to filtered regions when a search excludes the open province map', async () => {
    const u = user()
    history.replaceState(null, '', '#maps')
    render(<App />)
    const regions = within(screen.getByRole('list', { name: 'Regioni italiane' }))
    await u.click(regions.getByRole('button', { name: 'Lazio' }))
    await u.click(screen.getByRole('button', { name: 'Esplora province: Lazio' }))
    await screen.findByRole('group', { name: 'Province: Lazio' })

    const search = screen.getByRole('searchbox', { name: 'Cerca' })
    await u.type(search, 'lomb')
    expect(screen.queryByRole('group', { name: 'Province: Lazio' })).toBeNull()
    const matches = within(screen.getByRole('list', { name: 'Regioni italiane' }))
    expect(matches.getByRole('button', { name: 'Lombardia' })).toBeDefined()
    expect(matches.queryByRole('button', { name: 'Lazio' })).toBeNull()

    await u.clear(search)
    expect(screen.queryByRole('group', { name: 'Province: Lazio' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Esplora province: Lazio' })).toBeDefined()
  })

  it('opens provinces for a dimmed region explicitly selected under an existing search', async () => {
    history.replaceState(null, '', '#maps')
    render(<App />)
    const search = screen.getByRole('searchbox', { name: 'Cerca' })
    fireEvent.change(search, { target: { value: 'lomb' } })
    const map = within(screen.getByRole('group', { name: 'Mappa delle regioni italiane' }))
    const lazio = map.getByRole('button', { name: 'Lazio' })
    expect(lazio.classList.contains('is-dimmed')).toBe(true)
    fireEvent.click(lazio)
    fireEvent.click(screen.getByRole('button', { name: 'Esplora province: Lazio' }))
    await screen.findByRole('group', { name: 'Province: Lazio' })
    expect(search).toHaveProperty('value', 'lomb')
    fireEvent.change(search, { target: { value: 'lazio' } })
    expect(screen.getByRole('group', { name: 'Province: Lazio' })).toBeDefined()
    fireEvent.change(search, { target: { value: 'lomb' } })
    expect(screen.queryByRole('group', { name: 'Province: Lazio' })).toBeNull()
    expect(within(screen.getByRole('list', { name: 'Regioni italiane' })).getByRole('button', { name: 'Lombardia' })).toBeDefined()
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
    await u.click(screen.getByRole('button', { name: 'Scarica SVG' }))
    expect(files).toEqual(['mappa-italia.svg'])
    expect(createObjectURL).toHaveBeenCalledWith(expect.objectContaining({ type: 'image/svg+xml;charset=utf-8' }))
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
    const { files } = downloads()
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
    await u.click(screen.getByRole('button', { name: 'Scarica PNG' }))
    const { width, height } = paintPoster(second)
    expect(drawImage).toHaveBeenCalledWith(expect.anything(), 0, 0, width * 2, height * 2)
    expect(files).toEqual(['mappa-italia.png'])
    vi.mocked(HTMLCanvasElement.prototype.toBlob).mockImplementationOnce((done) => done(null))
    await u.click(screen.getByRole('button', { name: 'Scarica PNG' }))
    expect(screen.getByRole('status').textContent).toBe('Impossibile scaricare la mappa PNG')
  })

  it('renders the live catalog and focuses search with the keyboard shortcut', async () => {
    const u = user()
    render(<App />)
    expect(screen.getByRole('heading', { level: 1 }).textContent).toContain('Italia SVG')
    expect(screen.getByText(`${icons.length + brands.length} asset`)).toBeDefined()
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
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Loghi, icone e mappe SVG italiane open source')

    render(<App />, { container })

    expect(screen.getByRole('heading', { level: 1 }).textContent).toContain('Italia SVG')
    const footer = within(container.querySelector('footer.site-footer')!)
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

  it('scrolls to the top from the logo without losing the selected section', async () => {
    history.replaceState(null, '', '#icons')
    const scroll = vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
    try {
      render(<App />)
      await user().click(screen.getByRole('link', { name: 'icone.dev' }))
      expect(scroll).toHaveBeenCalledWith(0, 0)
      expect(location.hash).toBe('#icons')
      expect(screen.getByRole('button', { name: /^Icone /, current: 'page' })).toBeDefined()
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
    fireEvent.click(screen.getByRole('button', { name: /^Icone / }))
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
    expect(categories.getByRole('button', { name: /^Territorio /, pressed: true })).toBeDefined()
    const search = screen.getByRole('searchbox', { name: 'Cerca' })
    fireEvent.change(search, { target: { value: 'Ferrari' } })
    await u.click(map.getByRole('button', { name: 'Azzera raccolta' }))
    expect(location.hash).toBe('#maps')
    expect(search).toHaveProperty('value', 'Ferrari')
    expect(categories.getByRole('button', { name: /^Tutte /, pressed: true })).toBeDefined()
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
    ['#maps?assets=map:piemonte', 'Link rapidi', 'Icone', '#icons'],
    ['#maps?assets=map:piemonte', 'Link rapidi', 'Brand', '#brands'],
    ['#all?assets=icon:moka,brand:ac-milan', 'Link rapidi', 'Brand', '#brands'],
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

  it('closes a searched province when a new search only matches another province in its region', async () => {
    history.replaceState(null, '', '#maps')
    render(<App />)
    const search = screen.getByRole('searchbox', { name: 'Cerca' })
    fireEvent.change(search, { target: { value: 'Bergamo' } })
    fireEvent.click(screen.getByRole('button', { name: 'Bergamo · BG' }))
    expect(await screen.findByText('Provincia · BG · ISTAT 016')).toBeDefined()
    fireEvent.change(search, { target: { value: 'BG' } })
    expect(screen.getByRole('region', { name: 'Provincia selezionata' })).toBeDefined()
    fireEvent.change(search, { target: { value: 'Milano' } })
    expect(screen.queryByRole('region', { name: 'Provincia selezionata' })).toBeNull()
    const milano = screen.getByRole('button', { name: 'Milano · MI' })
    expect(within(screen.getByRole('list', { name: 'Regioni italiane' })).getByRole('button', { name: 'Lombardia' })).toBeDefined()
    fireEvent.click(milano)
    expect(await screen.findByText('Città metropolitana · MI · ISTAT 015')).toBeDefined()
    expect(screen.getByRole('button', { name: 'Province', pressed: true })).toBeDefined()
    fireEvent.click(screen.getByRole('button', { name: 'Torna alle regioni' }))
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Milano · MI' }))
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
    expect(document.querySelector('.map-silhouette svg')?.getAttribute('viewBox')).toBe('-2 -2 104 104')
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
    expect(screen.getByRole('region', { name: 'Mappa delle regioni' })).toBe(explorer)
    expect(map.getByRole('region', { name: 'Personalizza la mappa' })).toBeDefined()
    await u.click(map.getByRole('button', { name: 'Azzera ricerca' }))
    expect(search).toHaveProperty('value', '')
    await u.click(map.getByRole('button', { name: 'Esplora' }))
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
    expect(brandSummaries.map(({ name, title, category, tags, aliases }) => ({ name, title, category, tags, aliases })))
      .toEqual([...brands].sort((a, b) => a.name < b.name ? -1 : Number(a.name > b.name))
        .map(({ name, title, category, tags, aliases }) => ({ name, title, category, tags, aliases })))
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
    const command = 'npx shadcn@latest add https://raw.githubusercontent.com/bnistor4/italia-svg/main/registry/icon-moka.json'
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

  it('jumps from the sidebar quick links to each section without closing it on desktop', async () => {
    const u = user()
    render(<App />)
    const links = within(screen.getByRole('navigation', { name: 'Link rapidi' }))
    const categories = within(screen.getByRole('complementary', { name: 'Categorie' }))
    for (const [link, heading, hash] of [
      ['Mappa d’Italia', 'Mappa delle regioni', '#maps'], ['Icone', 'Icone', '#icons'],
      ['Brand', 'Brand', '#brands'], ['Kit pronti', 'Kits', '#kits'],
    ]) {
      await u.click(categories.getByRole('button', { name: /^Territorio / }))
      await u.click(links.getByRole('button', { name: link }))
      expect(location.hash).toBe(hash)
      expect(document.activeElement).toBe(screen.getByRole('heading', { name: heading }))
      expect(links.getAllByRole('button', { current: 'page' })).toEqual([links.getByRole('button', { name: link })])
      if (hash !== '#kits') expect(categories.getByRole('button', { name: /^Tutte /, pressed: true })).toBeDefined()
    }
    expect(categories.queryByText('Per caso d’uso')).toBeNull()
    expect(within(document.getElementById('results')!).getAllByRole('region')).toEqual([screen.getByRole('region', { name: 'Kits' })])
  })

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
    expect(screen.getByRole('button', { name: 'Icone', current: 'page' })).toBeDefined()
    expect(screen.queryByRole('region', { name: 'Kits' })).toBeNull()
    history.replaceState(null, '', '#kits')
    fireEvent(window, new HashChangeEvent('hashchange'))
    expect(tabs.getByRole('button', { name: 'Kit', current: 'page' })).toBeDefined()
    expect(screen.getByRole('region', { name: 'Kits' })).toBeDefined()
  })

  it('allows for a heading still rising when it jumps to it', async () => {
    const u = user()
    render(<App />)
    const link = within(screen.getByRole('navigation', { name: 'Link rapidi' })).getByRole('button', { name: 'Brand' })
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
})
