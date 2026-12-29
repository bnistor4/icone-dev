// Adds robots.txt, sitemap.xml, llms.txt, raw SVG files and static landing pages to the built showcase,
// and fills the __PLACEHOLDERS__ of its index.html. Run after `vite build`.
// Usage: node scripts/generate-seo.mjs [outDir]    SITE_URL sets the public base URL.
import { brands, colored } from '@italia-svg/brands'
import { icons } from '@italia-svg/icons'
import { italySvg, macroAreas, regions, regionSvg } from '@italia-svg/maps'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'

const outDir = resolve(process.argv[2] ?? join(import.meta.dirname, '..', 'apps', 'showcase', 'dist'))
const siteUrl = `${(process.env.SITE_URL || 'https://bnistor4.github.io/italia-svg').replace(/\/+$/, '')}/`
const repository = 'https://github.com/bnistor4/italia-svg'

const assetCount = icons.length + brands.length + regions.length
const counts = {
  __SITE_URL__: siteUrl,
  __ASSET_COUNT__: assetCount,
  __ICON_COUNT__: icons.length,
  __BRAND_COUNT__: brands.length,
  __REGION_COUNT__: regions.length,
}

const write = (path, content) => {
  const file = join(outDir, path)
  mkdirSync(dirname(file), { recursive: true })
  writeFileSync(file, content)
}

const escape = (value) =>
  String(value).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

const attribution = 'Region boundaries © ISTAT via openpolis/geojson-italy, CC BY 4.0 (modified)'
const attributed = (svg) => svg.replace('>', `><!-- ${attribution} -->`)

const files = [
  ...icons.map((icon) => [`svg/icons/${icon.name}.svg`, icon.svg]),
  ...brands.map((brand) => [`svg/brands/${brand.name}.svg`, colored(brand)]),
  ...regions.map((region) => [`svg/regions/${region.slug}.svg`, attributed(regionSvg(region))]),
  ['svg/italia.svg', attributed(italySvg())],
]

// Landing pages

const brandCard = (brand) => ({ title: brand.title, path: `svg/brands/${brand.name}.svg`, svg: colored(brand) })
const iconCard = (icon) => ({ title: icon.title, path: `svg/icons/${icon.name}.svg`, svg: icon.svg })
const regionCard = (region) => ({ title: region.name, path: `svg/regions/${region.slug}.svg`, svg: regionSvg(region) })

const byName = (list) => [...list].sort((a, b) => a.title.localeCompare(b.title, 'it'))
const banks = byName(brands.filter((brand) => brand.tags.includes('banca'))).map(brandCard)
const payments = byName(brands.filter((brand) => brand.category === 'Pagamenti')).map(brandCard)
const paIcons = byName(icons.filter((icon) => icon.category === 'Fintech & PA' || icon.name === 'tessera-sanitaria')).map(iconCard)
const paBrands = byName(brands.filter((brand) => brand.category === 'PA' || brand.name === 'spid')).map(brandCard)

const usage = {
  brands: `import { intesaSanpaolo, colored } from '@italia-svg/brands'\nelement.innerHTML = colored(intesaSanpaolo)`,
  maps: `import { ItalyMap } from '@italia-svg/maps/react'\n\n<ItalyMap selected={id} onSelect={(region) => setId(region.id)} />`,
  icons: `import { spidAccess, cie, pagopa } from '@italia-svg/icons'\nelement.innerHTML = pagopa.svg`,
}

const topics = [
  {
    hash: 'brands',
    code: usage.brands,
    it: {
      slug: 'loghi-banche-italiane',
      title: 'Loghi banche italiane in SVG — download gratuito | Italia SVG',
      description: `Loghi SVG di ${banks.length} banche italiane (Intesa Sanpaolo, UniCredit, BPER e altre) e dei principali marchi di pagamento. File vettoriali 24×24 per sviluppatori.`,
      heading: 'Loghi delle banche italiane in SVG',
      intro: `${banks.length} loghi di banche italiane e ${payments.length} marchi di pagamento, vettoriali e monocolore nel colore ufficiale, pronti per web app, checkout e fintech.`,
      sections: [['Banche', banks], ['Pagamenti', payments]],
      note: 'I loghi sono marchi dei rispettivi titolari, non coperti dalla licenza MIT. Nessuna affiliazione o approvazione è implicita.',
    },
    en: {
      slug: 'italian-bank-logos-svg',
      title: 'Italian bank logos in SVG — free download | Italia SVG',
      description: `SVG logos of ${banks.length} Italian banks (Intesa Sanpaolo, UniCredit, BPER and more) and of the main payment brands. 24×24 vector files for developers.`,
      heading: 'Italian bank logos in SVG',
      intro: `${banks.length} Italian bank logos and ${payments.length} payment brands as single-colour vectors in their official colour, ready for web apps, checkouts and fintech.`,
      sections: [['Banks', banks], ['Payments', payments]],
      note: 'Logos are trademarks of their owners and are not covered by the MIT license. No affiliation or endorsement is implied.',
    },
  },
  {
    hash: 'maps',
    code: usage.maps,
    map: italySvg(),
    it: {
      slug: 'mappa-italia-regioni-svg',
      title: "Mappa dell'Italia in SVG con le 20 regioni | Italia SVG",
      description: "Mappa SVG dell'Italia divisa in 20 regioni, con codici ISO 3166-2 e ISTAT e componente React interattivo. Confini ISTAT, CC BY 4.0.",
      heading: "Mappa SVG dell'Italia con le regioni",
      intro: `La cartina d'Italia vettoriale con ${regions.length} regioni e ${macroAreas.length} ripartizioni geografiche. Scarica la mappa intera o la singola regione, oppure usa il componente React.`,
      sections: [['Regioni', regions.map(regionCard)]],
      note: `Confini regionali © ISTAT, via openpolis/geojson-italy, licenza CC BY 4.0 (modificati). Mantieni l'attribuzione quando pubblichi la mappa.`,
      download: "Scarica la mappa d'Italia (SVG)",
    },
    en: {
      slug: 'italy-regions-svg-map',
      title: 'Italy SVG map with all 20 regions | Italia SVG',
      description: 'SVG map of Italy split into its 20 regions, with ISO 3166-2 and ISTAT codes and an interactive React component. ISTAT boundaries, CC BY 4.0.',
      heading: 'SVG map of Italy by region',
      intro: `A vector map of Italy with ${regions.length} regions and ${macroAreas.length} geographical divisions. Download the whole map or a single region, or use the React component.`,
      sections: [['Regions', regions.map(regionCard)]],
      note: `${attribution}. Keep this attribution when you publish the map.`,
      download: 'Download the map of Italy (SVG)',
    },
  },
  {
    hash: 'icons',
    code: usage.icons,
    it: {
      slug: 'icone-pagopa-spid',
      title: 'Icone PagoPA, SPID, CIE e PA in SVG | Italia SVG',
      description: 'Icone SVG per pagoPA, accesso SPID, CIE, F24, PEC e firma digitale, più i loghi di enti pubblici italiani. Per portali e servizi della PA.',
      heading: 'Icone PagoPA, SPID, CIE e Pubblica Amministrazione',
      intro: `${paIcons.length} icone originali per servizi pubblici e fintech (currentColor, licenza MIT) e ${paBrands.length} loghi di enti e identità digitale.`,
      sections: [['Icone PA e fintech', paIcons], ['Loghi PA e SPID', paBrands]],
      note: "Le icone sono disegni originali, non i marchi ufficiali di pagoPA, SPID o CIE: per i pulsanti ufficiali segui le linee guida dell'ente. I loghi sono marchi dei rispettivi titolari; nessuna affiliazione è implicita.",
    },
    en: {
      slug: 'pagopa-spid-icons',
      title: 'PagoPA, SPID, CIE and Italian PA icons in SVG | Italia SVG',
      description: 'SVG icons for pagoPA, SPID login, the Italian electronic ID card, F24, PEC and digital signature, plus logos of Italian public bodies.',
      heading: 'PagoPA, SPID, CIE and public administration icons',
      intro: `${paIcons.length} original icons for public services and fintech (currentColor, MIT) and ${paBrands.length} logos of public bodies and digital identity.`,
      sections: [['PA and fintech icons', paIcons], ['PA and SPID logos', paBrands]],
      note: 'The icons are original drawings, not the official pagoPA, SPID or CIE marks: follow the owner guidelines for official buttons. Logos are trademarks of their owners; no affiliation is implied.',
    },
  },
]

const strings = {
  it: { locale: 'it_IT', other: 'en', switch: 'English', open: 'Apri nel catalogo interattivo', use: 'Uso', unpublished: 'I pacchetti non sono ancora pubblicati su npm: si usano dal repository.', more: 'Altre raccolte' },
  en: { locale: 'en_US', other: 'it', switch: 'Italiano', open: 'Open in the interactive catalogue', use: 'Usage', unpublished: 'The packages are not published to npm yet: use them from the repository.', more: 'More collections' },
}

const style = `:root{color-scheme:light}body{margin:0;background:#fff0dc;color:#07080f;font:16px/1.6 Inter,system-ui,sans-serif}
main{max-width:960px;margin:0 auto;padding:24px 16px 48px}a{color:#1f4bff}h1{font-size:clamp(1.75rem,5vw,2.75rem);line-height:1.15}
nav{display:flex;flex-wrap:wrap;gap:16px}.cta{display:inline-block;background:#1f4bff;color:#fff0dc;padding:10px 18px;text-decoration:none;font-weight:600}
ul.grid{list-style:none;padding:0;display:grid;grid-template-columns:repeat(auto-fill,minmax(130px,1fr));gap:8px}
ul.grid a{display:flex;flex-direction:column;align-items:center;gap:8px;height:100%;box-sizing:border-box;padding:16px 8px;background:#fff;color:#07080f;text-align:center;text-decoration:none;font-size:13px}
ul.grid svg{width:48px;height:48px}ul.grid a[href^="../svg/brands/"] svg{width:96px;height:96px}.map svg{display:block;width:100%;max-width:420px;height:auto;margin:24px auto;fill:#1f4bff}
pre{overflow-x:auto;background:#07080f;color:#fff0dc;padding:16px}.note{font-size:14px;color:#3c3a36}`

const jsonLd = (data) => `<script type="application/ld+json">${JSON.stringify(data).replace(/</g, '\\u003c')}</script>`

const landing = (topic, lang) => {
  const page = topic[lang]
  const text = strings[lang]
  const url = `${siteUrl}${page.slug}/`
  const card = ({ title, path, svg }) => `<li><a href="../${path}">${svg}<span>${escape(title)}</span></a></li>`
  const items = page.sections.flatMap(([, list]) => list)
  return `<!doctype html>
<html lang="${lang}">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${escape(page.title)}</title>
<meta name="description" content="${escape(page.description)}">
<link rel="canonical" href="${url}">
<link rel="alternate" hreflang="it" href="${siteUrl}${topic.it.slug}/">
<link rel="alternate" hreflang="en" href="${siteUrl}${topic.en.slug}/">
<link rel="alternate" hreflang="x-default" href="${siteUrl}${topic.it.slug}/">
<link rel="icon" href="../favicon.svg" type="image/svg+xml">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Italia SVG">
<meta property="og:locale" content="${text.locale}">
<meta property="og:title" content="${escape(page.title)}">
<meta property="og:description" content="${escape(page.description)}">
<meta property="og:url" content="${url}">
<meta property="og:image" content="${siteUrl}og-image.png">
<meta name="twitter:card" content="summary_large_image">
${jsonLd({
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    name: page.heading,
    description: page.description,
    url,
    inLanguage: lang,
    isPartOf: { '@type': 'WebSite', name: 'Italia SVG', url: siteUrl },
    mainEntity: {
      '@type': 'ItemList',
      numberOfItems: items.length,
      itemListElement: items.map((item, index) => ({ '@type': 'ListItem', position: index + 1, name: item.title, url: siteUrl + item.path })),
    },
  })}
<style>${style}</style>
</head>
<body>
<main>
<nav><a href="../">Italia SVG</a><a href="../${topic[text.other].slug}/" hreflang="${text.other}" lang="${text.other}">${text.switch}</a></nav>
<h1>${escape(page.heading)}</h1>
<p>${escape(page.intro)}</p>
<p><a class="cta" href="../#${topic.hash}">${text.open}</a></p>
${topic.map ? `<div class="map">${topic.map}</div>\n<p><a href="../svg/italia.svg" download>${escape(page.download)}</a></p>` : ''}
${page.sections.map(([heading, list]) => `<h2>${escape(heading)}</h2>\n<ul class="grid">\n${list.map(card).join('\n')}\n</ul>`).join('\n')}
<h2>${text.use}</h2>
<pre><code>${escape(topic.code)}</code></pre>
<p>${text.unpublished} <a href="${repository}">GitHub</a></p>
<p class="note">${escape(page.note)}</p>
<h2>${text.more}</h2>
<nav>${topics.filter((other) => other !== topic).map((other) => `<a href="../${other[lang].slug}/">${escape(other[lang].heading)}</a>`).join('')}</nav>
</main>
</body>
</html>
`
}

const pages = topics.flatMap((topic) => ['it', 'en'].map((lang) => ({ slug: topic[lang].slug, lang, topic })))

// Crawler files

const crawlers = [
  'Googlebot', 'Bingbot', 'DuckDuckBot', 'Applebot', 'GPTBot', 'OAI-SearchBot', 'ChatGPT-User', 'ClaudeBot',
  'Claude-SearchBot', 'Claude-User', 'PerplexityBot', 'Perplexity-User', 'Google-Extended', 'Applebot-Extended',
  'Amazonbot', 'meta-externalagent', 'CCBot',
]

const robots = `# Search engines and AI crawlers are welcome.
${crawlers.map((agent) => `User-agent: ${agent}`).join('\n')}
Allow: /

User-agent: *
Allow: /

Sitemap: ${siteUrl}sitemap.xml
`

const locations = ['', ...pages.map((page) => `${page.slug}/`), 'llms.txt', ...files.map(([path]) => path)]

const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${locations.map((path) => `<url><loc>${escape(siteUrl + path)}</loc></url>`).join('\n')}
</urlset>
`

const categories = (list) => {
  const groups = Map.groupBy(list, (asset) => asset.category)
  return [...groups]
    .sort(([a], [b]) => a.localeCompare(b, 'it'))
    .map(([category, assets]) => `- ${category} (${assets.length}): ${assets.map((asset) => asset.name).join(', ')}`)
    .join('\n')
}

const llms = `# Italia SVG

> Open source Italian SVG assets for developers: ${assetCount} assets (${icons.length} icons, ${brands.length} brand logos, ${regions.length} regions). Loghi, icone e mappe SVG italiane.

- Website: ${siteUrl}
- Source: ${repository}
- The packages are not published to npm yet: clone the repository, then run \`npm install && npm run build:packages\` (Node.js 22.12 or newer).

## Packages

- \`@italia-svg/icons\`: ${icons.length} original 24×24 icons using \`currentColor\`. MIT.
- \`@italia-svg/brands\`: ${brands.length} single-colour 24×24 logos of Italian brands. Code is MIT; logos are trademarks of their owners and are not MIT. See ${repository}/blob/main/packages/brands/NOTICE.md
- \`@italia-svg/maps\`: the ${regions.length} regions with ISO 3166-2 and ISTAT codes, ${macroAreas.length} macro-areas and a React component. Code is MIT; ${attribution}.

## Usage

Icons (each is exported in camelCase; \`icons\` and \`getIcon(name)\` are also available):

\`\`\`ts
${usage.icons}
\`\`\`

Brands (\`svg\` inherits \`currentColor\`; \`colored(brand)\` applies the official colour):

\`\`\`ts
${usage.brands}
\`\`\`

Maps (without React: \`italySvg\`, \`regionSvg\`, \`getRegion\`, \`macroAreaSvg\`):

\`\`\`tsx
${usage.maps}
\`\`\`

## Raw SVG files

- Icon: ${siteUrl}svg/icons/{name}.svg
- Brand logo, in its official colour: ${siteUrl}svg/brands/{name}.svg
- Region: ${siteUrl}svg/regions/{slug}.svg
- Map of Italy: ${siteUrl}svg/italia.svg

## Collections

${pages.map(({ slug, lang, topic }) => `- [${topic[lang].heading}](${siteUrl}${slug}/): ${topic[lang].description}`).join('\n')}

## Icon categories

${categories(icons)}

## Brand categories

${categories(brands)}

## Region slugs

${regions.map((region) => region.slug).join(', ')}
`

const indexFile = join(outDir, 'index.html')
writeFileSync(indexFile, readFileSync(indexFile, 'utf8').replace(/__[A-Z_]+?__/g, (key) => counts[key] ?? key))
for (const [path, content] of files) write(path, `${content}\n`)
for (const { slug, lang, topic } of pages) write(`${slug}/index.html`, landing(topic, lang))
write('robots.txt', robots)
write('sitemap.xml', sitemap)
write('llms.txt', llms)

console.log(`SEO: ${assetCount} assets, ${pages.length} landing pages, ${locations.length} sitemap URLs for ${siteUrl}`)
