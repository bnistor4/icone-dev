// @vitest-environment jsdom
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import * as brandsPkg from '@italia-svg/brands'
import * as iconsPkg from '@italia-svg/icons'
import { getMacroArea, getRegion, italySvg, macroAreas, macroAreaSvg, regionMetadata, regions, regionSvg, viewBox } from '@italia-svg/maps'
import { loadProvinces, provinceSvg } from '@italia-svg/maps/provinces'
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
    const fromCommons = new URL(brand.source).hostname === 'commons.wikimedia.org'
    if (fromCommons) {
      expect(['Public domain', 'CC0']).toContain(brand.license)
      expect(brand.source).toMatch(/^https:\/\/commons\.wikimedia\.org\/wiki\/File:.+\.svg$/i)
    } else if (brand.license !== undefined) {
      expect(brand.license).toBe('Official brand asset')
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
