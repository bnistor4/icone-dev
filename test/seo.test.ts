import { brands } from '@italia-svg/brands'
import { icons } from '@italia-svg/icons'
import { regions } from '@italia-svg/maps'
import { execFileSync } from 'node:child_process'
import { copyFileSync, existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

const root = join(import.meta.dirname, '..')
const site = 'https://example.test/italia/'
const slugs = [
  'loghi-banche-italiane', 'italian-bank-logos-svg',
  'mappa-italia-regioni-svg', 'italy-regions-svg-map',
  'icone-pagopa-spid', 'pagopa-spid-icons',
]

let out: string
const read = (path: string) => readFileSync(join(out, path), 'utf8')
const jsonLd = (html: string) => JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)![1])

beforeAll(() => {
  out = mkdtempSync(join(tmpdir(), 'italia-seo-'))
  copyFileSync(join(root, 'apps', 'showcase', 'index.html'), join(out, 'index.html'))
  execFileSync(process.execPath, [join(root, 'scripts', 'generate-seo.mjs'), out], {
    env: { ...process.env, SITE_URL: site.slice(0, -1) },
  })
})

afterAll(() => rmSync(out, { recursive: true, force: true }))

describe('SEO build output', () => {
  it('welcomes search and AI crawlers', () => {
    const robots = read('robots.txt')
    for (const agent of ['Googlebot', 'GPTBot', 'ClaudeBot', 'PerplexityBot', '*']) {
      expect(robots).toContain(`User-agent: ${agent}\n`)
    }
    expect(robots).not.toContain('Disallow')
    expect(robots).toContain(`Sitemap: ${site}sitemap.xml`)
  })

  it('lists every asset and landing page in the sitemap, each backed by a file', () => {
    const locations = [...read('sitemap.xml').matchAll(/<loc>(.*?)<\/loc>/g)].map(([, url]) => url)
    const expected = [
      '',
      ...slugs.map((slug) => `${slug}/`),
      ...icons.map((icon) => `svg/icons/${icon.name}.svg`),
      ...brands.map((brand) => `svg/brands/${brand.name}.svg`),
      ...regions.map((region) => `svg/regions/${region.slug}.svg`),
    ].map((path) => site + path)
    expect(locations).toEqual(expect.arrayContaining(expected))
    expect(new Set(locations).size).toBe(locations.length)
    for (const url of locations) {
      const path = url.slice(site.length)
      expect(existsSync(join(out, path === '' || path.endsWith('/') ? `${path}index.html` : path)), url).toBe(true)
    }
  })

  it('describes packages, counts and categories in llms.txt', () => {
    const llms = read('llms.txt')
    for (const name of ['@italia-svg/icons', '@italia-svg/brands', '@italia-svg/maps']) expect(llms).toContain(name)
    expect(llms).toContain(`${icons.length} icons, ${brands.length} brand logos, ${regions.length} regions`)
    for (const { category } of [...icons, ...brands]) expect(llms).toContain(`- ${category} (`)
    expect(llms).toContain('not published to npm')
  })

  it('fills the placeholders of the showcase page', () => {
    const html = read('index.html')
    expect(html).not.toMatch(/__[A-Z_]+__/)
    expect(html).toContain(`<link rel="canonical" href="${site}"`)
    expect(html).toContain(`content="${site}og-image.png"`)
    expect(jsonLd(html)['@graph'].map((node: { '@type': string }) => node['@type'])).toEqual(['SoftwareApplication', 'Dataset'])
  })

  it.each(slugs)('%s has metadata, a canonical URL and links into the showcase', (slug) => {
    const html = read(`${slug}/index.html`)
    expect(html).toMatch(/<title>[^<]+<\/title>/)
    expect(html).toMatch(/<meta name="description" content="[^"]{50,}">/)
    expect(html).toContain(`<link rel="canonical" href="${site}${slug}/">`)
    expect(html).toMatch(/href="\.\.\/#(brands|maps|icons)"/)
    expect(html).not.toContain('undefined')
    expect(jsonLd(html).mainEntity.numberOfItems).toBeGreaterThan(0)
    for (const [, path] of html.matchAll(/href="\.\.\/(svg\/[^"]+)"/g)) expect(existsSync(join(out, path)), path).toBe(true)
  })
})
