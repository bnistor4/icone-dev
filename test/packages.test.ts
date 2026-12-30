// @vitest-environment jsdom
import { readdirSync, readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join } from 'node:path'
import * as brandsPkg from '@italia-svg/brands'
import * as iconsPkg from '@italia-svg/icons'
import { getMacroArea, getRegion, italySvg, macroAreas, macroAreaSvg, regionMetadata, regions, regionSvg, viewBox } from '@italia-svg/maps'
import { getIsland, islandLicense, islandMetadata, islands, islandSource, islandSvg } from '@italia-svg/maps/islands'
import { loadMunicipalities, loadProvinceMunicipalities, municipalityAttribution, municipalitySvg } from '@italia-svg/maps/municipalities'
import { getProvince, loadProvinces, provinceMetadata, provinceSvg } from '@italia-svg/maps/provinces'
import { describe, expect, it } from 'vitest'

const parse = (svg: string) => {
  const doc = new DOMParser().parseFromString(svg, 'image/svg+xml')
  expect(doc.querySelector('parsererror')).toBeNull()
  return doc.documentElement
}

// jsdom replaces the global URL, so paths are built with node:path
const inPackage = (pkg: string, ...path: string[]) => join(import.meta.dirname, '..', 'packages', pkg, ...path)

const files = (pkg: string) =>
  readdirSync(inPackage(pkg, 'svg'))
    .filter((f) => f.endsWith('.svg'))
    .map((f) => f.slice(0, -4))
    .sort()

describe('@italia-svg/brands official PNGs', () => {
  const require = createRequire(import.meta.url)
  const { PNG } = require('pngjs') as { PNG: { sync: { read: (bytes: Buffer) => { width: number; height: number } } } }

  it('matches the PNG files, metadata and lookups without expanding the SVG collection', () => {
    const meta = JSON.parse(readFileSync(inPackage('brands', 'meta.json'), 'utf8')) as Record<string, { format?: string }>
    const names = brandsPkg.rasterBrands.map(({ name }) => name).sort()
    expect(names).toHaveLength(34)
    expect(names).toEqual(Object.keys(meta).filter((name) => meta[name].format === 'png').sort())
    expect(names.map((name) => `${name}.png`)).toEqual(readdirSync(inPackage('brands', 'png')).sort())
    expect(brandsPkg.getRasterBrand('ferrari')).toBeUndefined()
    expect(brandsPkg.getRasterBrand('missing')).toBeUndefined()
  })

  it.each(brandsPkg.rasterBrands)('$name is a decodable official PNG with trademark attribution', (brand) => {
    const path = inPackage('brands', brand.pngPath)
    expect(require.resolve(`@italia-svg/brands/${brand.pngPath}`)).toBe(path)
    const image = PNG.sync.read(readFileSync(path))
    expect(image.width).toBeGreaterThan(0)
    expect(image.height).toBeGreaterThan(0)
    expect(brandsPkg.getRasterBrand(brand.name)).toBe(brand)
    expect(brandsPkg.getBrand(brand.name)).toBeUndefined()
    expect(brand).not.toHaveProperty('svg')
    expect(brandsPkg.brandProvenance(brand)).toMatchObject({
      source: expect.stringMatching(/^https:\/\//),
      provider: 'Official brand asset',
      geometryLicense: 'Proprietary (no open license)',
      trademarkNotice: expect.stringContaining('Protected trademark'),
    })
    expect(readFileSync(inPackage('brands', 'NOTICE.md'), 'utf8')).toContain(`| ${brand.title} | `)
  })
})

describe('@italia-svg/icons', () => {
  it('exports every SVG file', () => {
    expect(iconsPkg.icons.map((i) => i.name).sort()).toEqual(files('icons'))
  })

  it.each(iconsPkg.icons)('$name is a safe 24x24 currentColor icon', (icon) => {
    const root = parse(icon.svg)
    expect(root.getAttribute('viewBox')).toBe('0 0 24 24')
    expect(root.getAttribute('stroke')).toBe('currentColor')
    expect(icon.svg).not.toMatch(/<script|<image|\son\w+=|href=/i)
  })

  it('looks icons up by name', () => {
    expect(iconsPkg.getIcon('codice-fiscale')).toBe(iconsPkg.codiceFiscale)
    expect(iconsPkg.getIcon('nope')).toBeUndefined()
  })
})

describe('@italia-svg/brands', () => {
  it('exports every SVG file', () => {
    expect(brandsPkg.brands.map((b) => b.name).sort()).toEqual(files('brands'))
  })

  it.each(brandsPkg.brands)('$name has provenance and can be coloured', (brand) => {
    parse(brand.svg)
    expect(brand.source).toMatch(/^https:\/\//)
    expect(brand.hex).toMatch(/^#[0-9A-F]{6}$/i)
    expect(parse(brandsPkg.colored(brand)).getAttribute('fill')).toBe(brand.hex)
  })
})

describe('@italia-svg/brands catalogue', () => {
  const { brands } = brandsPkg

  it('exports recommended minimum widths as numbers on wide marks only', () => {
    expect(brandsPkg.sisley.minWidth).toBe(132)
    expect(brandsPkg.corriereDellaSera.minWidth).toBe(108)
    expect(brandsPkg.moleskine.minWidth).toBe(96)
    expect(brandsPkg.bottegaVeneta.minWidth).toBe(92)
    expect(brandsPkg.getBrand('sisley')?.minWidth).toBe(132)
    expect(brandsPkg.getBrand('arduino')).not.toHaveProperty('minWidth')
  })

  it.each(brands)('$name is safe, monochrome and 24x24', (brand) => {
    const root = parse(brand.svg)
    expect(root.getAttribute('viewBox')).toBe('0 0 24 24')
    expect(root.getAttribute('fill')).toBe('currentColor')
    expect(root.querySelector('title')?.textContent).toBeTruthy()
    expect(brand.svg).not.toMatch(/<script|<image|<style|<text|<foreignObject|\son\w+=|href="(?!#)|url\((?!#)/i)
    // only masks may paint, in black and white
    for (const node of root.querySelectorAll('[fill], [stroke]')) {
      for (const paint of [node.getAttribute('fill'), node.getAttribute('stroke')]) {
        expect([null, 'none', '#fff', '#000']).toContain(paint)
      }
    }
  })

  it('keeps ids unique across logos, so that they can be inlined together', () => {
    const ids: string[] = []
    for (const brand of brands) {
      const root = parse(brand.svg)
      const own = [...root.querySelectorAll('[id]')].map((node) => node.id)
      for (const [, url, href] of brand.svg.matchAll(/url\(#([^)]+)\)|href="#([^"]+)"/g)) {
        expect(own).toContain(url ?? href)
      }
      ids.push(...own)
    }
    expect(new Set(ids).size).toBe(ids.length)
  })

  it.each(brands)('$name records permitted provenance', (brand) => {
    const source = new URL(brand.source)
    const fromCommons = source.hostname === 'commons.wikimedia.org'
    const provenance = brandsPkg.brandProvenance(brand)
    expect(provenance.source).toBe(brand.source)
    expect(provenance.trademarkNotice).toBe('Protected trademark of the respective owner; nominative use only.')
    if (fromCommons) {
      expect(['Public domain', 'CC0']).toContain(brand.license)
      expect(source.protocol).toBe('https:')
      expect(source.pathname).toMatch(/^\/wiki\/File:.+\.svg$/i)
      expect(provenance).toMatchObject({ provider: 'Wikimedia Commons', geometryLicense: brand.license })
    } else if (brand.license !== undefined) {
      expect(brand.license).toBe('Official brand asset')
      expect(provenance).toMatchObject({ provider: 'Official brand asset', geometryLicense: 'Proprietary (no open license)' })
    } else {
      expect(provenance).toMatchObject({ provider: 'Simple Icons', geometryLicense: 'CC0 1.0' })
    }
  })

  it('does not infer an open license for a Commons file without valid license metadata', () => {
    const source = 'https://commons.wikimedia.org/wiki/File:Logo.svg'
    for (const license of [undefined, 'Official brand asset']) {
      expect(brandsPkg.brandProvenance({ source, license })).toMatchObject({
        provider: 'Wikimedia Commons', source, geometryLicense: 'Not specified',
      })
    }
  })

  it('attributes every trademark in NOTICE.md', () => {
    const notice = readFileSync(inPackage('brands', 'NOTICE.md'), 'utf8')
    for (const brand of brands) expect(notice).toContain(`| ${brand.title} |`)
  })
})

describe('package separation', () => {
  it.each(['icons', 'maps'])('%s does not depend on brands', (pkg) => {
    const manifest = readFileSync(inPackage(pkg, 'package.json'), 'utf8')
    expect(manifest).not.toContain('@italia-svg/brands')
    const source = readdirSync(inPackage(pkg, 'src'), { recursive: true, withFileTypes: true })
      .filter((entry) => entry.isFile())
      .map((entry) => readFileSync(join(entry.parentPath, entry.name), 'utf8'))
    expect(source.join('')).not.toContain('@italia-svg/brands')
  })

  it('icons and brands share no asset names', () => {
    const names = new Set(files('icons'))
    expect(files('brands').filter((n) => names.has(n))).toEqual([])
  })
})

describe('@italia-svg/maps/provinces', () => {
  it('finds each province by official identifiers, abbreviation and capital', () => {
    expect(provinceMetadata).toHaveLength(110)
    expect(new Set(provinceMetadata.map(({ istatCode }) => istatCode)).size).toBe(110)
    for (const province of provinceMetadata) {
      expect(province.capitals.length).toBeGreaterThan(0)
      for (const key of [province.id, province.istatCode, province.slug, province.name, province.abbreviation, ...province.capitals]) {
        expect(getProvince(key)).toBe(province)
      }
    }
    expect(getProvince(' verbania ')?.name).toBe('Verbano-Cusio-Ossola')
    expect(getProvince('Monza')?.name).toBe('Monza e della Brianza')
    expect(getProvince('Trani')?.capitals).toEqual(['Andria', 'Barletta', 'Trani'])
    expect(getProvince('Tortoli')?.capitals).toEqual(['Lanusei', 'Tortolì'])
    expect(getProvince('Villacidro')?.name).toBe('Medio Campidano')
    expect(getProvince('Tempio Pausania')?.name).toBe('Gallura Nord-Est Sardegna')
    expect(getProvince('Carbonia')?.name).toBe('Sulcis Iglesiente')
    expect(getProvince('Sudtirol')?.istatCode).toBe('021')
    expect(getProvince('Bozen')?.istatCode).toBe('021')
    expect(getProvince('Vallée d’Aoste')?.capitals).toEqual(['Aosta'])
    expect(getProvince('Città metropolitana di Roma Capitale')?.istatCode).toBe('058')
    expect(getProvince('')).toBeUndefined()
    expect(getProvince('001272')).toBeUndefined()
  })

  it('ships a themed detailed SVG and a rounded small silhouette for every province', async () => {
    const files = readdirSync(inPackage('maps', 'svg', 'small', 'provinces')).sort()
    expect(files).toEqual(provinceMetadata.map(({ istatCode }) => `${istatCode}.svg`))
    for (const region of regions) {
      for (const province of (await loadProvinces(region.istatCode))!.provinces) {
        expect(getProvince(province.istatCode)).toMatchObject({
          regionCode: region.istatCode, name: province.name, type: province.type,
        })
        const root = parse(provinceSvg(province, { variant: 'small' }))
        const file = readFileSync(inPackage('maps', 'svg', 'small', 'provinces', `${province.istatCode}.svg`), 'utf8')
        expect(root.getAttribute('viewBox')).toBe('-2 -2 104 104')
        expect(root.getAttribute('stroke')).toBeNull()
        expect(root.querySelector('path')?.getAttribute('d')).toMatch(/^M.+Q.+Z$/)
        expect(root.innerHTML).toBe(parse(file).innerHTML.replace(/\n/g, ''))
      }
    }
    const roma = (await loadProvinces('12'))!.provinces.find(({ istatCode }) => istatCode === '058')!
    const custom = parse(provinceSvg(roma, { variant: 'small', fill: '#123', stroke: '#456', idPrefix: 'preview' }))
    expect(custom.getAttribute('fill')).toBe('#123')
    expect(custom.getAttribute('stroke')).toBe('#456')
    expect(custom.querySelector('path')?.id).toBe('preview-province-058')
    const unknown = { ...roma, istatCode: '000' }
    expect(provinceSvg(unknown, { variant: 'small' })).toBe(provinceSvg(unknown))
  })

  it('covers all 110 ISTAT units in their regions and ships the same geometry as standalone SVGs', async () => {
    const codes = new Set<string>()
    for (const region of regions) {
      const map = await loadProvinces(region.istatCode)
      expect(map?.regionCode).toBe(region.istatCode)
      expect(map?.provinces.length).toBeGreaterThan(0)
      expect(map!.viewBox.split(' ').map(Number).slice(2).every((n) => n > 0)).toBe(true)
      for (const province of map!.provinces) {
        expect(province.istatCode).toMatch(/^\d{3}$/)
        expect(codes.has(province.istatCode)).toBe(false)
        codes.add(province.istatCode)
        const svg = parse(provinceSvg(province))
        const asset = parse(readFileSync(inPackage('maps', 'svg', 'provinces', `${province.istatCode}.svg`), 'utf8'))
        for (const root of [svg, asset]) {
          expect(root.getAttribute('viewBox')).toBe(province.viewBox)
          expect(root.getAttribute('aria-label')).toBe(province.name)
          expect(root.getAttribute('fill-rule')).toBe('evenodd')
          expect(root.getAttribute('style')).toBe('stroke:var(--italia-svg-map-stroke,#fff)')
          const path = root.querySelector('path')
          expect(path?.getAttribute('id')).toBe(`province-${province.istatCode}`)
          expect(path?.getAttribute('data-istat-code')).toBe(province.istatCode)
          expect(path?.getAttribute('d')).toBe(province.path)
          expect(root.querySelector('metadata')?.textContent).toContain('CC BY 4.0')
        }
      }
    }
    expect(codes.size).toBe(110)
    expect(readdirSync(inPackage('maps', 'svg', 'provinces')).sort()).toEqual([...codes].sort().map((code) => `${code}.svg`))
    expect((await loadProvinces('12'))?.provinces).toContainEqual(expect.objectContaining({
      name: 'Roma', istatCode: '058', type: 'Città metropolitana',
    }))
    expect((await loadProvinces('20'))?.provinces.map(({ istatCode }) => istatCode)).toEqual([
      '112', '113', '114', '115', '116', '117', '118', '119',
    ])
    expect(await loadProvinces('99')).toBeUndefined()
  })
})

describe('@italia-svg/maps/islands', () => {
  it('looks up standalone islands and archipelago members without conflating metadata and geometry', () => {
    expect(islandMetadata).toHaveLength(17)
    expect(new Set(islandMetadata.map(({ id }) => id)).size).toBe(17)
    expect(islandMetadata[0]).not.toHaveProperty('path')
    const examples = {
      Portoferraio: 'elba', Montecristo: 'arcipelago-toscano', Ischia: 'ischia', Vivara: 'procida',
      Nisida: 'isole-flegree', Lipari: 'isole-eolie', Favignana: 'isole-egadi', Lampedusa: 'isole-pelagie',
      Linosa: 'isole-pelagie', Ponza: 'isole-pontine', Caprera: 'la-maddalena', Carloforte: 'san-pietro',
    }
    for (const [key, slug] of Object.entries(examples)) {
      expect(getIsland(key)?.slug).toBe(slug)
      expect(getIsland(`island-${slug}`)).toBe(getIsland(key))
    }
    expect(getIsland('ARCIPELAGO TOSCANO')).toMatchObject({ regionCode: '09', provinceCode: '049', provinceCodes: ['049', '053'] })
    expect(getIsland('Cala d\'Oliva')?.slug).toBe('asinara')
    expect(getIsland('')).toBeUndefined()
    expect(getIsland('Roma')).toBeUndefined()
  })

  it('ships both SVG variants with attribution and matching package geometry', () => {
    expect(islandSource).toContain('istat.it/')
    expect(islandLicense).toBe('https://creativecommons.org/licenses/by/4.0/')
    for (const [variant, folder] of [['detailed', 'islands'], ['small', 'small/islands']] as const) {
      expect(readdirSync(inPackage('maps', 'svg', folder)).sort()).toEqual(islands.map(({ slug }) => `${slug}.svg`).sort())
      for (const island of islands) {
        const root = parse(islandSvg(island, { variant }))
        const file = readFileSync(inPackage('maps', 'svg', folder, `${island.slug}.svg`), 'utf8')
        expect(root.innerHTML).toBe(parse(file).innerHTML.replace(/\n/g, ''))
        expect(root.getAttribute('viewBox')).toBe(variant === 'small' ? '-2 -2 104 104' : island.viewBox)
        expect(root.getAttribute('style')).toBe(variant === 'small' ? null : 'stroke:var(--italia-svg-map-stroke,#fff)')
        expect(root.querySelector('metadata')?.textContent).toContain(islandSource)
        expect(root.querySelector('path')?.id).toBe(island.id)
        expect(root.querySelector('path')?.getAttribute('d')).toMatch(variant === 'small' ? /^M.+Q.+Z$/ : /^M.+L.+Z$/)
      }
    }
    const pelagie = getIsland('Lampedusa')!
    expect(pelagie.path.match(/M/g)!.length).toBeGreaterThanOrEqual(3)
    expect(pelagie.small.path.match(/M/g)).toHaveLength(3)
    expect(getIsland('Nisida')?.small.path.match(/M/g)).toHaveLength(3)
    expect(getIsland('Gorgona')?.path.match(/M/g)!.length).toBeGreaterThanOrEqual(7)
    const custom = parse(islandSvg(pelagie, { fill: '#123', stroke: '#456', idPrefix: 'preview' }))
    expect(custom.getAttribute('fill')).toBe('#123')
    expect(custom.getAttribute('stroke')).toBe('#456')
    expect(custom.querySelector('path')?.id).toBe('preview-island-isole-pelagie')
  })
})

describe('@italia-svg/maps/municipalities', () => {
  it('covers all 7,896 ISTAT municipalities in the same 110 provinces and 20 regions', async () => {
    const codes = new Set<string>()
    let provinceCount = 0
    expect(regions).toHaveLength(20)
    for (const region of regions) {
      const map = (await loadMunicipalities(region.istatCode))!
      const provinceMap = (await loadProvinces(region.istatCode))!
      expect(map.regionCode).toBe(region.istatCode)
      expect(Object.keys(map.provinces).sort()).toEqual(provinceMap.provinces.map(({ istatCode }) => istatCode))
      for (const [code, province] of Object.entries(map.provinces)) {
        provinceCount++
        expect(province.provinceCode).toBe(code)
        expect(province.viewBox).toMatch(/^0 0 [1-9]\d* [1-9]\d*$/)
        expect(province.municipalities.length).toBeGreaterThan(0)
        const provinceCodes = province.municipalities.map(({ istatCode }) => istatCode)
        expect(provinceCodes).toEqual([...provinceCodes].sort())
        for (const municipality of province.municipalities) {
          expect(municipality.istatCode).toMatch(/^\d{6}$/)
          expect(codes.has(municipality.istatCode)).toBe(false)
          codes.add(municipality.istatCode)
          expect(municipality.id).toBe(`municipality-${municipality.istatCode}`)
          expect(municipality.provinceCode).toBe(code)
          expect(municipality.name).not.toBe('')
          expect(municipality.path).toMatch(/^M[^M]+L[^M]+L[^M]+Z/)
        }
      }
    }
    expect(provinceCount).toBe(110)
    expect(codes.size).toBe(7896)
  })

  it('finds a province by its three-digit code and returns undefined for unknown codes', async () => {
    expect(await loadProvinceMunicipalities('12', '058')).toBe((await loadMunicipalities('12'))?.provinces['058'])
    expect((await loadProvinceMunicipalities('12', '058'))?.municipalities).toContainEqual(expect.objectContaining({
      name: 'Roma', istatCode: '058091', provinceCode: '058',
    }))
    expect(await loadMunicipalities('99')).toBeUndefined()
    expect(await loadMunicipalities('constructor')).toBeUndefined()
    expect(await loadProvinceMunicipalities('99', '058')).toBeUndefined()
    expect(await loadProvinceMunicipalities('03', '058')).toBeUndefined()
    expect(await loadProvinceMunicipalities('12', 'constructor')).toBeUndefined()
  })

  it('exports a cropped SVG with municipality and province codes and ISTAT attribution', async () => {
    const roma = (await loadProvinceMunicipalities('12', '058'))!.municipalities.find((m) => m.istatCode === '058091')!
    const name = 'Roma & <test> "name"'
    const svg = parse(municipalitySvg({ ...roma, name }))
    expect(svg.getAttribute('viewBox')).toBe(roma.viewBox)
    expect(svg.getAttribute('aria-label')).toBe(name)
    expect(svg.getAttribute('fill-rule')).toBe('evenodd')
    expect(svg.querySelector('title')?.textContent).toBe(name)
    const path = svg.querySelector('path')
    expect(path?.getAttribute('id')).toBe('municipality-058091')
    expect(path?.getAttribute('data-name')).toBe(name)
    expect(path?.getAttribute('data-istat-code')).toBe('058091')
    expect(path?.getAttribute('data-province-code')).toBe('058')
    expect(path?.getAttribute('d')).toBe(roma.path)
    expect(svg.querySelector('metadata')?.textContent).toBe(municipalityAttribution)
    expect(municipalityAttribution).toContain('CC BY 4.0')
  })
})

describe('@italia-svg/maps', () => {
  it('has the 20 regions with unique ISO and ISTAT codes', () => {
    expect(regions).toHaveLength(20)
    expect(new Set(regions.map((r) => r.id)).size).toBe(20)
    expect(new Set(regions.map((r) => r.istatCode)).size).toBe(20)
    for (const r of regions) expect(r.path).toMatch(/^M[\d. LMZ]+Z$/)
  })

  it('places regions where they belong', () => {
    const centre = (key: string) => {
      const [x, y, w, h] = getRegion(key)!.viewBox.split(' ').map(Number)
      return { x: x + w / 2, y: y + h / 2 }
    }
    expect(viewBox.startsWith('0 0 600 ')).toBe(true)
    expect(centre('Lombardia').y).toBeLessThan(centre('Lazio').y)
    expect(centre('Lazio').y).toBeLessThan(centre('Sicilia').y)
    expect(centre('Sardegna').x).toBeLessThan(centre('Puglia').x)
  })

  it('finds a region by any identifier', () => {
    for (const key of ['IT-25', 'it-25', '03', 'lombardia', 'Lombardia']) {
      expect(getRegion(key)?.id).toBe('IT-25')
    }
    expect(getRegion('atlantide')).toBeUndefined()
  })

  it('groups all 20 regions by their ISTAT geographical division', () => {
    expect(macroAreas).toEqual([
      { id: 'nord-ovest', istatCode: '1', name: 'Nord-Ovest', regionCodes: ['01', '02', '03', '07'] },
      { id: 'nord-est', istatCode: '2', name: 'Nord-Est', regionCodes: ['04', '05', '06', '08'] },
      { id: 'centro', istatCode: '3', name: 'Centro', regionCodes: ['09', '10', '11', '12'] },
      { id: 'sud', istatCode: '4', name: 'Sud', regionCodes: ['13', '14', '15', '16', '17', '18'] },
      { id: 'isole', istatCode: '5', name: 'Isole', regionCodes: ['19', '20'] },
    ])
    for (const area of macroAreas) {
      for (const key of [area.id, area.istatCode, area.name.toUpperCase()]) expect(getMacroArea(key)).toBe(area)
      for (const code of area.regionCodes) expect(getRegion(code)?.macroArea).toBe(area.id)
    }
    expect(getMacroArea('06')).toBeUndefined()
  })

  it('exports geometry-free metadata with a capital for each region', () => {
    expect(regionMetadata).toHaveLength(20)
    expect(regionMetadata.map((r) => r.capital.istatCode)).toEqual([
      '001272', '007003', '015146', '022205', '027042', '032006', '010025', '037006', '048017', '054039',
      '042002', '058091', '066049', '070006', '063049', '072006', '076063', '079023', '082053', '118006',
    ])
    for (const { id, istatCode, name, slug, macroArea, capital } of regionMetadata) {
      expect(getRegion(istatCode)).toMatchObject({ id, istatCode, name, slug, macroArea, capital })
      expect(capital.name).toBeTruthy()
      expect(capital.latitude).toBeGreaterThan(36)
      expect(capital.latitude).toBeLessThan(48)
      expect(capital.longitude).toBeGreaterThan(6)
      expect(capital.longitude).toBeLessThan(19)
    }
    for (const metadata of regionMetadata) {
      expect(metadata).not.toHaveProperty('path')
      expect(metadata).not.toHaveProperty('viewBox')
    }
    expect(getRegion('04')?.capital).toEqual({ name: 'Trento', istatCode: '022205', latitude: 46.06913, longitude: 11.12513 })
    expect(getRegion('12')?.capital).toEqual({ name: 'Roma', istatCode: '058091', latitude: 41.89092, longitude: 12.51052 })
  })

  it('renders static SVG, with per-region fills escaped', () => {
    expect(parse(italySvg()).querySelectorAll('path')).toHaveLength(20)
    expect(parse(regionSvg(getRegion('IT-23')!)).querySelectorAll('path')).toHaveLength(1)
    const doc = parse(italySvg({ fills: { 'IT-25': '"><script>' } }))
    expect(doc.querySelector('script')).toBeNull()
    expect(doc.querySelector('#IT-25')?.getAttribute('fill')).toBe('"><script>')
    expect(doc.querySelector('#IT-25')?.getAttribute('data-istat-code')).toBe('03')
  })

  it.each(macroAreas)('renders $name as cropped SVG with its member paths', (area) => {
    const [first] = area.regionCodes
    const { id } = getRegion(first)!
    const svg = parse(macroAreaSvg(area.id, { stroke: '#123', fills: { [id]: '"><script>' } }))
    expect(svg.getAttribute('stroke')).toBe('#123')
    expect(svg.hasAttribute('style')).toBe(false)
    expect(svg.querySelector('script')).toBeNull()
    expect(svg.querySelector(`#${id}`)?.getAttribute('fill')).toBe('"><script>')

    const paths = [...svg.querySelectorAll('path')]
    expect(paths.map((path) => path.getAttribute('data-istat-code'))).toEqual(area.regionCodes)
    const [x, y, w, h] = svg.getAttribute('viewBox')!.split(' ').map(Number)
    const [, , maxW, maxH] = viewBox.split(' ').map(Number)
    expect(w).toBeLessThan(maxW)
    expect(h).toBeLessThan(maxH)
    paths.forEach((path, i) => {
      const region = getRegion(area.regionCodes[i])!
      const [rx, ry, rw, rh] = region.viewBox.split(' ').map(Number)
      expect(path.id).toBe(region.id)
      expect(path.getAttribute('d')).toBe(region.path)
      expect(rx).toBeGreaterThanOrEqual(x)
      expect(ry).toBeGreaterThanOrEqual(y)
      expect(rx + rw).toBeLessThanOrEqual(x + w + 1e-9)
      expect(ry + rh).toBeLessThanOrEqual(y + h + 1e-9)
    })
  })

  it('ships SVG files that match the data', () => {
    const read = (path: string) => readFileSync(inPackage('maps', 'svg', path), 'utf8')
    expect(parse(read('italy-regions.svg')).querySelectorAll('path')).toHaveLength(20)
    for (const r of regions) expect(read(`regions/${r.slug}.svg`)).toContain(r.path)
  })

  const rings = (path: string) => path.split('M').slice(1).map((ring) =>
    ring.slice(0, -1).split('L').map((point) => point.split(' ').map(Number)))
  const enclosingRings = (code: string, x: number, y: number) => rings(getRegion(code)!.path).filter((ring) =>
    ring.reduce((inside, [ax, ay], index) => {
      const [bx, by] = ring.at(index - 1)!
      return (ay > y) !== (by > y) && x < ax + (bx - ax) * (y - ay) / (by - ay) ? !inside : inside
    }, false))

  it('retains inner rings and excludes Vatican City and San Marino from the fill', () => {
    // Reference locations projected into the national map's view box.
    const all = regions.flatMap((region) => rings(region.path))
    const signedAreas = all.map((ring) => ring.reduce((sum, [x, y], i) => {
      const [px, py] = ring.at(i - 1)!
      return sum + px * y - py * x
    }, 0))
    expect(signedAreas.filter((area) => area < 0)).toHaveLength(82)
    expect(signedAreas.filter((area) => area > 0)).toHaveLength(9)
    expect(enclosingRings('12', 295.85, 367.30)).toHaveLength(1) // Rome
    expect(enclosingRings('12', 294.01, 366.43)).toHaveLength(2) // Vatican City
    for (const code of ['08', '11']) expect(enclosingRings(code, 293.86, 227.96)).toHaveLength(0)
    expect(parse(italySvg()).getAttribute('fill-rule')).toBe('evenodd')
  })

  it.each([
    ['Campione d’Italia', '03', 120.74, 85.08],
    ['Lampedusa', '19', 301.32, 774.69],
    ['Sant’Antioco', '20', 92.27, 554.45],
    ['Capri', '15', 382.46, 455.98],
    ['Procida', '15', 372, 442.20],
    ['Ponza', '12', 319.24, 432.99],
    ['Giglio', '09', 216.71, 335.76],
    ['Ustica', '19', 329.70, 575.55],
    ['San Domino (Tremiti)', '16', 445.17, 351.90],
    ['Favignana (Egadi)', '19', 287.39, 624.39],
    ['Lipari (Eolie)', '19', 418.29, 588.92],
  ] as const)('keeps %s as a separate non-triangular polygon', (_, code, x, y) => {
    const found = enclosingRings(code, x, y)
    expect(found).toHaveLength(1)
    expect(found[0].length).toBeGreaterThan(3)
    expect(Math.max(...found[0].map(([px]) => px)) - Math.min(...found[0].map(([px]) => px))).toBeLessThan(12)
  })

  it('themes and labels static and dynamic maps across both variants', () => {
    const check = (svg: string, title: string, codes: readonly string[], small = false) => {
      const root = parse(svg)
      expect(root.getAttribute('role')).toBe('img')
      expect(root.getAttribute('aria-label')).toBe(title)
      expect(root.firstElementChild?.localName).toBe('title')
      expect(root.firstElementChild?.textContent).toBe(title)
      expect(root.getAttribute('fill-rule')).toBe('evenodd')
      expect(root.getAttribute('stroke')).toBe(small ? null : '#fff')
      expect(root.getAttribute('style')).toBe(small ? null : 'stroke:var(--italia-svg-map-stroke,#fff)')
      expect([...root.querySelectorAll('path')].map((path) => path.getAttribute('data-istat-code'))).toEqual(codes)
      return root
    }
    const file = (path: string) => readFileSync(inPackage('maps', 'svg', path), 'utf8')
    for (const svg of [italySvg(), file('italy-regions.svg')]) {
      check(svg, 'Mappa delle regioni italiane', regions.map((region) => region.istatCode))
    }
    for (const variant of ['detailed', 'small'] as const) {
      const folder = variant === 'small' ? 'small/' : ''
      for (const region of regions) {
        const dynamic = check(regionSvg(region, { variant }), region.name, [region.istatCode], !!folder)
        const staticSvg = check(file(`${folder}regions/${region.slug}.svg`), region.name, [region.istatCode], !!folder)
        expect(staticSvg.getAttribute('viewBox')).toBe(dynamic.getAttribute('viewBox'))
        expect(staticSvg.querySelector('path')?.isEqualNode(dynamic.querySelector('path'))).toBe(true)
      }
      for (const area of macroAreas) {
        const codes = folder ? [area.istatCode] : area.regionCodes
        const dynamic = check(macroAreaSvg(area.id, { variant }), area.name, codes, !!folder)
        const staticSvg = check(file(`${folder}macro-areas/${area.id}.svg`), area.name, codes, !!folder)
        expect(staticSvg.getAttribute('viewBox')).toBe(dynamic.getAttribute('viewBox'))
        expect(staticSvg.innerHTML.replace(/\n/g, '')).toBe(dynamic.innerHTML)
      }
    }
  })

  it('prefixes path IDs without changing their ISO selectors or fill keys', () => {
    const region = getRegion('03')!
    const options = { idPrefix: 'one"><script>', fills: { [region.id]: '#123' } }
    for (const svg of [italySvg(options), regionSvg(region, { ...options, variant: 'small' }), macroAreaSvg(region.macroArea, options)]) {
      const root = parse(svg)
      const path = root.querySelector(`[data-iso="${region.id}"]`)!
      expect(root.querySelector('script')).toBeNull()
      expect(path.id).toBe(`${options.idPrefix}-${region.id}`)
      expect(path.getAttribute('fill')).toBe('#123')
    }
    expect(parse(regionSvg(region, { idPrefix: '' })).querySelector('path')?.id).toBe(region.id)
    expect(parse(macroAreaSvg('isole', { variant: 'small', idPrefix: 'two' })).querySelector('path')?.id).toBe('two-isole')
  })

  const expectSmallSvg = (dynamic: string, file: string, outlinedPath: string) => {
    const svg = parse(dynamic)
    const staticSvg = parse(readFileSync(inPackage('maps', 'svg', 'small', file), 'utf8'))
    expect(svg.getAttribute('fill')).toBe('currentColor')
    expect(svg.hasAttribute('stroke')).toBe(false)
    expect(svg.getAttribute('viewBox')).toBe(staticSvg.getAttribute('viewBox'))
    expect(svg.getAttribute('viewBox')).toBe('-2 -2 104 104')
    const paths = svg.querySelectorAll('path')
    expect(paths).toHaveLength(1)
    expect(paths[0].isEqualNode(staticSvg.querySelector('path'))).toBe(true)
    const path = paths[0].getAttribute('d')!
    expect(path).toMatch(/^M.+Z$/)
    expect(path.match(/Q/g)?.length).toBeGreaterThan(0)
    expect(path.match(/Q/g)!.length).toBeLessThan(outlinedPath.match(/[ML]/g)!.length)
    return paths[0]
  }

  it.each(regions)('ships a small $name silhouette without changing the default', (region) => {
    const detailed = regionSvg(region)
    expect(regionSvg(region, { variant: 'detailed' })).toBe(detailed)
    expect(parse(detailed).querySelector('path')?.getAttribute('d')).toBe(region.path)
    const path = expectSmallSvg(regionSvg(region, { variant: 'small' }), `regions/${region.slug}.svg`, region.path)
    expect(path.id).toBe(region.id)
    expect(path.getAttribute('data-istat-code')).toBe(region.istatCode)
  })

  it.each(macroAreas)('ships a dissolved small $name silhouette without changing the default', (area) => {
    expect(macroAreaSvg(area.id, { variant: 'detailed' })).toBe(macroAreaSvg(area.id))
    const detailedPaths = area.regionCodes.map((code) => getRegion(code)!.path).join('')
    const path = expectSmallSvg(macroAreaSvg(area.id, { variant: 'small' }), `macro-areas/${area.id}.svg`, detailedPaths)
    expect(path.id).toBe(area.id)
    expect(path.getAttribute('data-istat-code')).toBe(area.istatCode)
    if (area.id === 'isole') expect(path.getAttribute('d')!.match(/M/g)).toHaveLength(2)
  })

  it('ships a small Italy silhouette with the mainland, Sicily and Sardinia', () => {
    expect(italySvg({ variant: 'detailed' })).toBe(italySvg())
    const path = expectSmallSvg(italySvg({ variant: 'small' }), 'italy.svg', regions.map(({ path }) => path).join(''))
    expect(path.id).toBe('italy')
    expect(path.getAttribute('d')?.match(/M/g)).toHaveLength(3)
    const customized = parse(italySvg({ variant: 'small', fill: '#123', stroke: '#456', idPrefix: 'preview' }))
    expect(customized.getAttribute('fill')).toBe('#123')
    expect(customized.getAttribute('stroke')).toBe('#456')
    expect(customized.querySelector('path')?.id).toBe('preview-italy')
  })

  it('unions enlarged components in compact silhouettes without merging separate islands', () => {
    for (const [file, components] of [
      ['provinces/049.svg', 3],
      ['islands/arcipelago-toscano.svg', 6],
      ['islands/isole-eolie.svg', 5],
      ['islands/isole-tremiti.svg', 4],
    ] as const) {
      const svg = parse(readFileSync(inPackage('maps', 'svg', 'small', file), 'utf8'))
      expect(svg.getAttribute('fill-rule')).toBe('evenodd')
      expect(svg.querySelector('path')?.getAttribute('d')?.match(/M/g), file).toHaveLength(components)
    }
  })

  it('supports silhouette colors and keeps per-region fills on small regions only', () => {
    const region = getRegion('liguria')!
    const fills = { [region.id]: '"><script>' }
    const options = { variant: 'small', fill: '#123', stroke: 'currentColor', fills } as const
    const smallRegion = parse(regionSvg(region, options))
    const smallArea = parse(macroAreaSvg(region.macroArea, options))
    expect(smallRegion.getAttribute('stroke')).toBe('currentColor')
    expect(smallRegion.querySelector('path')?.getAttribute('fill')).toBe(fills[region.id])
    expect(smallArea.getAttribute('fill')).toBe('#123')
    expect(smallArea.querySelector('path')?.hasAttribute('fill')).toBe(false)
  })
})
