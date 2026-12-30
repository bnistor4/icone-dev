// @vitest-environment jsdom

import { brands, colored, rasterBrands } from '@icone-dev/brands'
import { icons } from '@icone-dev/icons'
import { macroAreas, regions, regionSvg } from '@icone-dev/maps'
import { execFileSync } from 'node:child_process'
import { copyFileSync, existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

const root = join(import.meta.dirname, '..')
const site = 'https://example.test/italia/'
const pairs = [
  ['loghi-banche-italiane', 'italian-bank-logos-svg'],
  ['mappa-italia-regioni-svg', 'italy-regions-svg-map'],
  ['icone-pagopa-spid', 'pagopa-spid-icons'],
  ['bandiera-italia-svg', 'italy-flag-svg'],
  ['loghi-serie-a-svg', 'serie-a-logos-svg'],
  ['loghi-moda-motori-italiani-svg', 'italian-luxury-auto-logos-svg'],
  ['icone-shadcn-italia', 'shadcn-italian-icons'],
]
const slugs = pairs.flat()
const featuredSlugs = [
  'ferrari', 'gucci', 'lamborghini', 'prada', 'inter', 'ac-milan', 'napoli-calcio', 'juventus', 'enel', 'tim',
  'vespa', 'arduino', 'unicredit', 'intesa-sanpaolo', 'poste-italiane', 'spid', 'rai', 'barilla', 'lavazza', 'fiat',
  'maserati', 'piaggio', 'illy',
]
const regionHub = 'mappa-italia-regioni-svg'
const detailPaths = [
  ...featuredSlugs.map((slug) => `brand/${slug}/`),
  ...regions.map(({ slug }) => `${regionHub}/${slug}/`),
]

let out: string
const read = (path: string) => readFileSync(join(out, path), 'utf8')
const jsonLd = (html: string) => JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)![1])
const escape = (value: string) => value.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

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
      ...detailPaths,
      ...icons.map((icon) => `svg/icons/${icon.name}.svg`),
      ...brands.map((brand) => `svg/brands/${brand.name}.svg`),
      ...rasterBrands.map((brand) => `png/brands/${brand.name}.png`),
      ...regions.map((region) => `svg/regions/${region.slug}.svg`),
      'svg/italy-flag.svg',
    ].map((path) => site + path)
    expect(locations).toEqual(expect.arrayContaining(expected))
    expect(new Set(locations).size).toBe(locations.length)
    for (const url of locations) {
      const path = url.slice(site.length)
      expect(existsSync(join(out, path === '' || path.endsWith('/') ? `${path}index.html` : path)), url).toBe(true)
    }
  })

  it('serves the original PNG bytes at the sitemap paths', () => {
    for (const raster of rasterBrands) {
      expect(readFileSync(join(out, 'png/brands', `${raster.name}.png`))).toEqual(
        readFileSync(join(root, 'packages/brands', raster.pngPath)),
      )
      expect(existsSync(join(out, 'svg/brands', `${raster.name}.svg`))).toBe(false)
    }
  })

  it('describes packages, counts and categories in llms.txt', () => {
    const llms = read('llms.txt')
    expect(llms).toMatch(/^# icone\.dev\n/)
    for (const name of ['@icone-dev/icons', '@icone-dev/brands', '@icone-dev/maps']) {
      expect(llms).toContain(`npm install ${name}`)
      expect(llms).toContain(`from '${name}${name.endsWith('/maps') ? '/react' : ''}'`)
    }
    expect(llms).toContain(`${icons.length} icons, ${brands.length + rasterBrands.length} brand logos, ${regions.length} regions`)
    for (const { category } of [...icons, ...brands, ...rasterBrands]) expect(llms).toContain(`- ${category} (`)
    expect(llms).not.toContain('not published to npm')
    for (const path of [...slugs.map((slug) => `${slug}/`), ...detailPaths]) {
      expect(llms).toContain(`](${site}${path})`)
    }
  })

  it('fills the placeholders of the showcase page', () => {
    const html = read('index.html')
    expect(html).not.toMatch(/__[A-Z_]+__/)
    expect(html).toContain(`<link rel="canonical" href="${site}"`)
    expect(html).toContain(`content="${site}brand/social-avatar-512.png"`)
    expect(html).toContain('<meta property="og:site_name" content="icone.dev"')
    expect(html).toContain('<link rel="manifest" href="./site.webmanifest"')
    expect(jsonLd(html)['@graph'].map((node: { '@type': string }) => node['@type'])).toEqual(['SoftwareApplication', 'Dataset'])
    expect(jsonLd(html)['@graph'].map((node: { name: string }) => node.name)).toEqual(['icone.dev', 'icone.dev assets'])
    const title = 'icone.dev: loghi, icone e mappe vettoriali italiane open source'
    const description = `${icons.length} icone MIT, ${brands.length + rasterBrands.length} loghi di brand italiani e mappa SVG delle ${regions.length} regioni con dati ISTAT. Copia SVG, componenti React, registry shadcn e server MCP.`
    expect(html).toContain(`<title>${title}</title>`)
    expect(html).toContain(`<meta name="description" content="${description}"`)
    for (const channel of ['og', 'twitter']) {
      expect(html).toContain(`${channel}:title" content="${title}"`)
      expect(html).toContain(`${channel}:description" content="${description}"`)
    }
    expect(html).toMatch(/<div id="root">\s*<main>\s*<h1>icone\.dev: loghi, icone e mappe SVG italiane open source<\/h1>/)
  })

  it.each(slugs)('%s has metadata, a canonical URL and links into the showcase', (slug) => {
    const html = read(`${slug}/index.html`)
    expect(html).toMatch(/<title>[^<]+<\/title>/)
    expect(html).toMatch(/<meta name="description" content="[^"]{50,}">/)
    expect(html).toContain(`<link rel="canonical" href="${site}${slug}/">`)
    expect(html).toContain('<meta property="og:site_name" content="icone.dev">')
    expect(html).toContain('<a class="wordmark" href="../"><img src="../favicon.svg" width="26" height="26" alt="">icone.dev</a>')
    expect(jsonLd(html).isPartOf.name).toBe('icone.dev')
    expect(html).toContain('<link rel="manifest" href="../site.webmanifest">')
    const link = html.match(/href="\.\.\/#(all|brands|maps|icons)\?assets=([^"]+)"/)!
    expect(link).not.toBeNull()
    const items = jsonLd(html).mainEntity.itemListElement.map(({ url }: { url: string }) =>
      url.slice(site.length).replace(/^svg\/(icons|brands|regions)\/(.+)\.svg$/, (_, folder, name) =>
        `${folder === 'regions' ? 'map' : folder.slice(0, -1)}:${name}`))
    expect(link[2].split(',')).toEqual([...new Set(items)])
    for (const item of new Set<string>(items)) {
      const kind = item.split(':')[0]
      expect(html).toContain(`npm install @icone-dev/${kind}s`)
    }
    expect(html).not.toContain('undefined')
    expect(jsonLd(html).mainEntity.numberOfItems).toBeGreaterThan(0)
    for (const [, path] of html.matchAll(/href="\.\.\/(svg\/[^"]+)"/g)) expect(existsSync(join(out, path)), path).toBe(true)
  })

  it.each(pairs)('links %s and %s with reciprocal language alternates', (itSlug, enSlug) => {
    for (const slug of [itSlug, enSlug]) {
      const html = read(`${slug}/index.html`)
      expect(html).toContain(`hreflang="it" href="${site}${itSlug}/"`)
      expect(html).toContain(`hreflang="en" href="${site}${enSlug}/"`)
      expect(html).toContain(`hreflang="x-default" href="${site}${itSlug}/"`)
    }
  })

  it.each(pairs[2])('includes public administration and fintech icons on %s', (slug) => {
    const html = read(`${slug}/index.html`)
    const names = icons.filter(({ category }) => category === 'Pubblica Amministrazione').map(({ name }) => name)
    expect(names).toContain('municipio')
    for (const name of [...names, 'cie', 'pagopa', 'tessera-sanitaria']) {
      expect(html).toContain(`href="../svg/icons/${name}.svg"`)
    }
  })

  it('offers the rectangular flag and distinguishes it from the related icons', () => {
    const svg = read('svg/italy-flag.svg').trim()
    expect(svg).toContain('viewBox="0 0 3 2"')
    for (const color of ['#009246', '#FFFFFF', '#CE2B37']) expect(svg).toContain(`fill="${color}"`)
    for (const slug of pairs[3]) {
      const html = read(`${slug}/index.html`)
      expect(html).toContain(svg)
      expect(html).toContain('href="../svg/italy-flag.svg" download')
      expect(html).toContain('href="../svg/icons/flag.svg"')
      expect(html).toContain('Pantone 17-6153 TCX')
      expect(html).toContain('registry/icon-flag.json')
      expect(html).toMatch(/<p>[^<]*icon-flag[^<]*24×24[^<]*currentColor[^<]*3:2[^<]*<\/p>\s*<div class="snippet"><pre tabindex="0"><code>npx shadcn/)
    }
  })

  it('links to featured assets from the football, fashion, maps and registry collections', () => {
    for (const slug of pairs[4]) {
      const html = read(`${slug}/index.html`)
      for (const club of ['ac-milan', 'inter', 'juventus', 'napoli-calcio']) expect(html).toContain(`href="../brand/${club}/"`)
      expect(html).toContain('href="../svg/icons/football.svg"')
    }
    for (const slug of pairs[5]) {
      const html = read(`${slug}/index.html`)
      for (const brand of ['ferrari', 'gucci', 'lamborghini', 'prada', 'vespa']) expect(html).toContain(`href="../brand/${brand}/"`)
    }
    for (const slug of pairs[6]) {
      const html = read(`${slug}/index.html`)
      expect(html).toContain('registry/icon-moka.json')
      expect(html).toContain('registry/brand-ferrari.json')
    }
    for (const { slug } of regions) expect(read(`${regionHub}/index.html`)).toContain(`href="../${regionHub}/${slug}/"`)
  })

  it.each(pairs[6])('links to every featured brand from the %s registry collection', (slug) => {
    const html = read(`${slug}/index.html`)
    const published = readdirSync(join(out, 'brand'))
    expect(published).toEqual([...featuredSlugs].sort())
    for (const brand of published) expect(html).toContain(`href="../brand/${brand}/"`)
  })

  it.each(featuredSlugs)('builds the selected %s brand with catalogue data and install examples', (slug) => {
    const brand = brands.find((brand) => brand.name === slug)!
    const html = read(`brand/${slug}/index.html`)
    const url = `${site}brand/${slug}/`
    const assetPath = `svg/brands/${slug}.svg`
    const registryItem = `brand-${slug}.json`
    expect(html).toContain(`<title>Logo ${escape(brand.title)} SVG: download vettoriale, colore e snippet React | icone.dev</title>`)
    expect(html).toContain(`<h1>Logo ${escape(brand.title)} in SVG</h1>`)
    expect(html).toContain(`<link rel="canonical" href="${url}">`)
    expect(html).toContain(`<meta property="og:url" content="${url}">`)
    expect(html).toContain('<link rel="icon" href="../../favicon.svg" type="image/svg+xml">')
    expect(html).toContain('<meta name="twitter:title"')
    expect(html).toContain(colored(brand))
    expect(html).toContain(`href="../../${assetPath}" download`)
    expect(html).toContain(`<code>${brand.hex}</code>`)
    expect(html).toContain('@icone-dev/brands')
    expect(html).toContain('npm install @icone-dev/brands')
    expect(html).toContain(`&lt;img src=&quot;${site}${assetPath}&quot;`)
    expect(html).toContain(`npx shadcn@latest add https://raw.githubusercontent.com/bnistor4/icone-dev/main/registry/${registryItem}`)
    expect(existsSync(join(root, 'registry', registryItem))).toBe(true)
    expect(html).toContain('Nessuna affiliazione o approvazione è implicita.')
    expect(html).toContain(`href="${escape(brand.source)}"`)
    if (brand.guidelines) expect(html).toContain(`href="${escape(brand.guidelines)}">Linee guida del titolare`)
    else expect(html).not.toContain('Linee guida del titolare')
    expect(html).toContain('href="../../#brands"')
    expect(html).toContain('href="../../icone-shadcn-italia/"')
    expect(jsonLd(html).mainEntity.contentUrl).toBe(site + assetPath)
  })

  it('does not create detail pages for non-featured assets or absent brand slugs', () => {
    for (const slug of ['a2a', 'pagopa']) expect(existsSync(join(out, 'brand', slug, 'index.html'))).toBe(false)
    expect(existsSync(join(out, 'svg/brands/a2a.svg'))).toBe(true)
    expect(existsSync(join(out, 'svg/icons/pagopa.svg'))).toBe(true)
  })

  it.each(regions)('builds the $slug map with ISTAT metadata, attribution and a highlighted example', (region) => {
    const { slug, name, capital, istatCode, id, macroArea } = region
    const html = read(`${regionHub}/${slug}/index.html`)
    const url = `${site}${regionHub}/${slug}/`
    const assetPath = `svg/regions/${slug}.svg`
    expect(html).toContain(`<title>Mappa ${escape(name)} SVG: cartina vettoriale, codice ISTAT e React | icone.dev</title>`)
    expect(html).toContain(`<link rel="canonical" href="${url}">`)
    expect(html).toContain(`<meta property="og:url" content="${url}">`)
    expect(html).toContain('<meta name="twitter:title"')
    expect(html).toContain(regionSvg(region))
    expect(html).toContain(`href="../../${assetPath}" download`)
    expect(html).toContain(`<dt>Capoluogo</dt><dd>${escape(capital.name)}</dd>`)
    expect(html).toContain(`<dt>Codice ISTAT</dt><dd>${istatCode}</dd>`)
    expect(html).toContain(`<dt>ISO 3166-2</dt><dd>${id}</dd>`)
    expect(html).toContain(`<dt>Macro-area</dt><dd>${macroAreas.find((area) => area.id === macroArea)!.name}</dd>`)
    expect(html).toContain(`&lt;ItalyMap selected=&quot;${id}&quot;`)
    expect(html).toContain('npm install @icone-dev/maps')
    expect(html).toContain(`fills={{ '${id}': '#1f4bff' }}`)
    expect(html).toContain('creativecommons.org/licenses/by/4.0/')
    expect(html).toContain('href="../">Mappa di tutte le regioni')
    expect(html).toMatch(/href="\.\.\/[a-z-]+\/">/)
    expect(jsonLd(html).mainEntity.contentUrl).toBe(site + assetPath)
    expect(read(assetPath)).toContain('© ISTAT via openpolis/geojson-italy, CC BY 4.0 (modified)')
  })
})

describe('Collection page design and controls', () => {
  it('shares the showcase tokens and controls across every generated page', () => {
    const styles = read('collection-pages.css')
    expect(styles.startsWith(readFileSync(join(root, 'apps/showcase/src/tokens.css'), 'utf8'))).toBe(true)
    for (const token of ['--tile-bg', '--tile-shadow-hover', '--panel-border', '--font-mono']) {
      expect(styles).toContain(`var(${token})`)
    }
    expect(styles).toContain('scrollbar-gutter: stable')

    for (const path of [...slugs.map((slug) => `${slug}/`), ...detailPaths]) {
      const page = new DOMParser().parseFromString(read(`${path}index.html`), 'text/html')
      const prefix = slugs.includes(path.slice(0, -1)) ? '../' : '../../'
      expect(page.documentElement.dataset.theme).toBe('porcelain')
      expect(page.querySelector('link[href*="Manrope"][href*="Geist+Mono"]')).not.toBeNull()
      expect(page.querySelector('link[href$="collection-pages.css"]')?.getAttribute('href')).toBe(`${prefix}collection-pages.css`)
      expect(page.querySelector('script[src$="collection-pages.js"][defer]')?.getAttribute('src')).toBe(`${prefix}collection-pages.js`)
      expect(page.querySelector('script')?.textContent).toContain("localStorage.getItem('theme')")
      expect(page.querySelector('.topbar .theme-switch[role="switch"]')?.getAttribute('aria-label')).toBe(page.documentElement.lang === 'en' ? 'Dark theme' : 'Tema scuro')
      const snippets = page.querySelectorAll('pre > code')
      expect(snippets.length).toBeGreaterThan(0)
      expect(page.querySelectorAll('.snippet button.copy')).toHaveLength(snippets.length)
      for (const code of snippets) {
        expect(code.parentElement?.tabIndex).toBe(0)
        expect(code.closest('.snippet')?.querySelector('.copy')?.textContent).toBe(page.documentElement.lang === 'en' ? 'Copy' : 'Copia')
      }
    }
  })

  const activate = (slug: string, saved: string | null, snippets = true) => {
    const page = new DOMParser().parseFromString(read(`${slug}/index.html`), 'text/html')
    if (saved === null) localStorage.removeItem('theme')
    else localStorage.setItem('theme', saved)
    if (!snippets) for (const snippet of page.querySelectorAll('.snippet')) snippet.remove()

    document.body.innerHTML = page.body.innerHTML
    document.documentElement.dataset.theme = page.documentElement.dataset.theme
    window.eval(page.querySelector('script')!.textContent!)
    window.eval(read('collection-pages.js'))
  }

  it('starts in porcelain when no theme is saved, with or without snippets, and persists switches', () => {
    activate('icone-shadcn-italia', null, false)
    const toggle = document.querySelector<HTMLButtonElement>('.theme-switch')!
    expect(toggle.hidden).toBe(false)
    expect(document.documentElement.dataset.theme).toBe('porcelain')
    expect(toggle.getAttribute('aria-checked')).toBe('false')
    toggle.click()
    expect(document.documentElement.dataset.theme).toBe('graphite')
    expect(toggle.getAttribute('aria-checked')).toBe('true')
    expect(localStorage.getItem('theme')).toBe('graphite')
    activate('brand/ferrari', localStorage.getItem('theme'))
    expect(document.documentElement.dataset.theme).toBe('graphite')
    expect(document.querySelector('.theme-switch')?.getAttribute('aria-checked')).toBe('true')
  })

  it.each([
    ['icone-shadcn-italia', 'Copia', true, 'Copiato'],
    ['shadcn-italian-icons', 'Copy', false, 'Could not copy'],
  ] as const)('reports clipboard results on %s and restores the button', async (slug, label, success, feedback) => {
    vi.useFakeTimers()
    const writeText = success ? vi.fn().mockResolvedValue(undefined) : vi.fn().mockRejectedValue(new Error('denied'))
    const originalClipboard = Object.getOwnPropertyDescriptor(navigator, 'clipboard')
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } })
    try {
      activate(slug, null)
      const snippet = document.querySelector('.snippet')!
      const button = snippet.querySelector<HTMLButtonElement>('.copy')!
      expect(button.hidden).toBe(false)
      button.focus()
      button.click()
      expect(button.disabled).toBe(false)
      expect(document.activeElement).toBe(button)
      expect(button.getAttribute('aria-disabled')).toBe('true')
      button.click()
      expect(writeText).toHaveBeenCalledTimes(1)
      await Promise.resolve()
      expect(writeText).toHaveBeenCalledWith(snippet.querySelector('code')!.textContent)
      expect(document.activeElement).toBe(button)
      expect(button.hasAttribute('aria-disabled')).toBe(false)
      expect(button.textContent).toBe(feedback)
      expect(snippet.querySelector('[role="status"]')?.textContent).toBe(feedback)
      expect(button.classList.contains(success ? 'copied' : 'failed')).toBe(true)
      vi.advanceTimersByTime(2000)
      expect(button.textContent).toBe(label)
      expect(snippet.querySelector('[role="status"]')?.textContent).toBe('')
    } finally {
      if (originalClipboard) Object.defineProperty(navigator, 'clipboard', originalClipboard)
      else Reflect.deleteProperty(navigator, 'clipboard')
      vi.useRealTimers()
    }
  })
})
