// @vitest-environment jsdom
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import * as brandsPkg from '@italia-svg/brands'
import * as iconsPkg from '@italia-svg/icons'
import { getRegion, italySvg, regions, regionSvg, viewBox } from '@italia-svg/maps'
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

  it('only takes public domain or CC0 files from Wikimedia Commons', () => {
    for (const brand of brands.filter((b) => b.license)) {
      expect(['Public domain', 'CC0']).toContain(brand.license)
      expect(brand.source).toMatch(/^https:\/\/commons\.wikimedia\.org\/wiki\/File:.+\.svg$/i)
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
    const source = readdirSync(inPackage(pkg, 'src')).map((f) => readFileSync(inPackage(pkg, 'src', f), 'utf8'))
    expect(source.join('')).not.toContain('@italia-svg/brands')
  })

  it('icons and brands share no asset names', () => {
    const names = new Set(files('icons'))
    expect(files('brands').filter((n) => names.has(n))).toEqual([])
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

  it('renders static SVG, with per-region fills escaped', () => {
    expect(parse(italySvg()).querySelectorAll('path')).toHaveLength(20)
    expect(parse(regionSvg(getRegion('IT-23')!)).querySelectorAll('path')).toHaveLength(1)
    const doc = parse(italySvg({ fills: { 'IT-25': '"><script>' } }))
    expect(doc.querySelector('script')).toBeNull()
    expect(doc.querySelector('#IT-25')?.getAttribute('fill')).toBe('"><script>')
  })

  it('ships SVG files that match the data', () => {
    const read = (path: string) => readFileSync(inPackage('maps', 'svg', path), 'utf8')
    expect(parse(read('italy-regions.svg')).querySelectorAll('path')).toHaveLength(20)
    for (const r of regions) expect(read(`regions/${r.slug}.svg`)).toContain(r.path)
  })
})
