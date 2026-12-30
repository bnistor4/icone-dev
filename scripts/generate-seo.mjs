// Adds robots.txt, sitemap.xml, llms.txt, raw SVG files and static landing pages to the built showcase,
// and fills the __PLACEHOLDERS__ of its index.html. Run after `vite build`.
// Usage: node scripts/generate-seo.mjs [outDir]    SITE_URL sets the public base URL.
import { brands, colored, rasterBrands } from '@italia-svg/brands'
import { icons } from '@italia-svg/icons'
import { italySvg, macroAreas, regions, regionSvg } from '@italia-svg/maps'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'

const outDir = resolve(process.argv[2] ?? join(import.meta.dirname, '..', 'apps', 'showcase', 'dist'))
const siteUrl = `${(process.env.SITE_URL || 'https://bnistor4.github.io/italia-svg').replace(/\/+$/, '')}/`
const repository = 'https://github.com/bnistor4/italia-svg'

const brandCount = brands.length + rasterBrands.length
const assetCount = icons.length + brandCount + regions.length
const counts = {
  __SITE_URL__: siteUrl,
  __ASSET_COUNT__: assetCount,
  __ICON_COUNT__: icons.length,
  __BRAND_COUNT__: brandCount,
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

const flagPath = 'svg/italy-flag.svg'
const flagColors = [['#009246', '17-6153'], ['#FFFFFF', '11-0601'], ['#CE2B37', '18-1662']]
const flagSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 3 2">${flagColors.map(([hex], x) => `<rect x="${x}" width="1" height="2" fill="${hex}"/>`).join('')}</svg>`

const files = [
  ...icons.map((icon) => [`svg/icons/${icon.name}.svg`, icon.svg]),
  ...brands.map((brand) => [`svg/brands/${brand.name}.svg`, colored(brand)]),
  ...rasterBrands.map(({ pngPath }) => [`png/brands/${pngPath.slice(4)}`, readFileSync(new URL(`../packages/brands/${pngPath}`, import.meta.url))]),
  ...regions.map((region) => [`svg/regions/${region.slug}.svg`, attributed(regionSvg(region))]),
  ['svg/italia.svg', attributed(italySvg())],
  [flagPath, flagSvg],
]

// Landing pages

const brandSlugs = [
  'ferrari', 'gucci', 'lamborghini', 'prada', 'inter', 'ac-milan', 'napoli-calcio', 'juventus', 'enel', 'tim',
  'vespa', 'arduino', 'unicredit', 'intesa-sanpaolo', 'poste-italiane', 'spid', 'rai', 'barilla', 'lavazza', 'fiat',
  'maserati', 'piaggio', 'illy',
]
const regionHub = 'mappa-italia-regioni-svg'
const registryCommand = (item) => `npx shadcn@latest add https://raw.githubusercontent.com/bnistor4/italia-svg/main/registry/${item}.json`
const trademark = {
  it: 'I loghi sono marchi dei rispettivi titolari, non coperti dalla licenza MIT. Nessuna affiliazione o approvazione è implicita.',
  en: 'Logos are trademarks of their owners and are not covered by the MIT license. No affiliation or endorsement is implied.',
}

const brandCard = (brand) => ({
  title: brand.title, path: `svg/brands/${brand.name}.svg`, svg: colored(brand),
  key: `brand:${brand.name}`, package: 'brands',
  ...(brandSlugs.includes(brand.name) ? { detail: `brand/${brand.name}/` } : {}),
})
const iconCard = (icon) => ({
  title: icon.title, path: `svg/icons/${icon.name}.svg`, svg: icon.svg, key: `icon:${icon.name}`, package: 'icons',
})
const regionCard = (region) => ({
  title: region.name, path: `svg/regions/${region.slug}.svg`, svg: regionSvg(region), detail: `${regionHub}/${region.slug}/`,
  key: `map:${region.slug}`, package: 'maps',
})

const byName = (list) => [...list].sort((a, b) => a.title.localeCompare(b.title, 'it'))
const curated = (list, names) => names.map((name) => {
  const asset = list.find((entry) => entry.name === name)
  if (!asset) throw new Error(`Missing collection asset: ${name}`)
  return asset
})
const featuredBrands = curated(brands, brandSlugs)
const featuredBrandLinks = byName(featuredBrands).map(({ name, title }) => ({ path: `brand/${name}/`, title }))
const banks = byName(brands.filter((brand) => brand.tags.includes('banca'))).map(brandCard)
const payments = byName(brands.filter((brand) => brand.category === 'Pagamenti')).map(brandCard)
const paCategories = new Set(['Fintech & PA', 'Pubblica Amministrazione'])
const paIcons = byName(icons.filter((icon) => paCategories.has(icon.category) || icon.name === 'tessera-sanitaria')).map(iconCard)
const paBrands = byName(brands.filter((brand) => brand.category === 'PA' || brand.name === 'spid')).map(brandCard)
const flags = curated(icons, ['flag', 'bandiera-scacchi', 'bandierina-calcio']).map(iconCard)
const sport = byName(brands.filter((brand) => brand.category === 'Sport'))
const serieA = sport.filter((brand) => brand.tags.includes('serie a')).map(brandCard)
const otherSport = sport.filter((brand) => !brand.tags.includes('serie a')).map(brandCard)
const footballIcons = curated(icons, ['football', 'stadio-calcio', 'scudetto', 'tabellone-calcio']).map(iconCard)
const fashion = byName(brands.filter((brand) => brand.category === 'Moda')).map(brandCard)
const motors = byName(brands.filter((brand) => brand.category === 'Motori')).map(brandCard)
const fashionMotorsCount = fashion.length + motors.length
const registryIcons = curated(icons, ['moka', 'flag', 'cie', 'spid-access']).map(iconCard)
const registryBrands = curated(brands, ['ferrari', 'arduino', 'vespa']).map(brandCard)

const flagPalette = (labels) => flagColors.map(([hex, pantone], index) => `${labels[index]} Pantone ${pantone} TCX (${hex})`).join(', ')
const flagComponent = (label) => `export function ItalyFlag() {\n  return <img src="${siteUrl}${flagPath}" alt="${label}" />\n}`

const usage = {
  brands: `import { intesaSanpaolo, colored } from '@italia-svg/brands'\nelement.innerHTML = colored(intesaSanpaolo)`,
  maps: `import { ItalyMap } from '@italia-svg/maps/react'\n\n<ItalyMap selected={id} onSelect={(region) => setId(region.id)} />`,
  icons: `import { spidAccess, cie, pagopa } from '@italia-svg/icons'\nelement.innerHTML = pagopa.svg`,
}
const npmInstall = (pkg) => `npm install @italia-svg/${pkg}`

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
      slug: regionHub,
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
    hash: 'all',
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
  {
    hash: 'icons',
    registryItems: ['icon-flag'],
    preview: { svg: flagSvg, path: flagPath },
    it: {
      slug: 'bandiera-italia-svg',
      title: 'Bandiera Italia SVG gratis: download vettoriale e colori ufficiali',
      description: 'Scarica la bandiera italiana in SVG pulito e leggero. Colori ufficiali, varianti pronte per il web, snippet React e installazione via shadcn.',
      heading: 'Bandiera Italia in SVG',
      intro: 'Scarica il tricolore nel formato rettangolare 3:2, con tre bande verticali di pari larghezza. Per le interfacce trovi anche icone vettoriali monocromatiche.',
      previewLabel: 'Bandiera italiana',
      code: flagComponent('Bandiera italiana'),
      download: 'Scarica la bandiera italiana (SVG)',
      sections: [['Tricolore e altre icone a bandiera', flags]],
      installNote: 'Il comando installa icon-flag, un’icona stilizzata monocromatica 24×24 che usa currentColor. Per il tricolore a colori in formato 3:2, scarica invece il file SVG qui sopra.',
      note: `Colori ufficiali (DPCM 14 aprile 2006, art. 31): ${flagPalette(['verde', 'bianco', 'rosso'])}. I valori HEX sono approssimazioni per il web.`,
    },
    en: {
      slug: 'italy-flag-svg',
      title: 'Italy Flag SVG Free Download: Official Colors & React Component',
      description: 'Download a clean Italy flag SVG with official proportions and colors. Ready for web, React, Vue, Svelte and shadcn registry.',
      heading: 'Italy Flag in SVG',
      intro: 'Download the 3:2 rectangular tricolour with three vertical bands of equal width. Monochrome vector flag icons are also available for interfaces.',
      previewLabel: 'Italian flag',
      code: flagComponent('Italian flag'),
      download: 'Download the Italian flag (SVG)',
      sections: [['Tricolour and related flag icons', flags]],
      installNote: 'This command installs icon-flag, a monochrome 24×24 outline icon that uses currentColor. For the full-colour 3:2 tricolour, download the SVG above instead.',
      note: `Official colours (Italian decree of 14 April 2006, art. 31): ${flagPalette(['green', 'white', 'red'])}. HEX values are web approximations.`,
    },
  },
  {
    hash: 'all',
    code: `<img src="${siteUrl}svg/brands/inter.svg" alt="Inter" />`,
    registryItems: ['brand-inter'],
    it: {
      slug: 'loghi-serie-a-svg',
      title: `Loghi Serie A e Sport SVG gratis: ${sport.length} brand italiani vettoriali`,
      description: `Scarica ${sport.length} loghi di Serie A e dello sport italiano in formato SVG (es. Inter, AC Milan, Juventus e Napoli). Anteprima e snippet React.`,
      heading: 'Loghi Serie A e sport italiano in SVG',
      intro: 'Gli stemmi dei club del kit Serie A, altri marchi del calcio e dello sport italiano e icone originali per raccontare le partite.',
      sections: [['Club di Serie A nel catalogo', serieA], ['Altri marchi dello sport', otherSport], ['Icone del kit Serie A', footballIcons]],
      note: trademark.it,
    },
    en: {
      slug: 'serie-a-logos-svg',
      title: `Serie A and Italian Sports Logos SVG: ${sport.length} Free Vector Downloads`,
      description: `Download ${sport.length} Serie A and Italian sports logos in SVG, including Inter, AC Milan, Juventus and Napoli. Preview the vectors and use them in React.`,
      heading: 'Serie A and Italian sports logos in SVG',
      intro: 'Browse the club crests from the Serie A kit, other Italian football and sports marks, and original football interface icons.',
      sections: [['Serie A clubs in the catalogue', serieA], ['Other sports brands', otherSport], ['Icons from the Serie A kit', footballIcons]],
      note: trademark.en,
    },
  },
  {
    hash: 'brands',
    code: `<img src="${siteUrl}svg/brands/ferrari.svg" alt="Ferrari" />`,
    registryItems: ['brand-ferrari', 'brand-gucci'],
    it: {
      slug: 'loghi-moda-motori-italiani-svg',
      title: `Loghi Moda e Motori SVG gratis: ${fashionMotorsCount} brand italiani vettoriali`,
      description: `Scarica ${fashionMotorsCount} loghi di moda e motori in formato SVG: Ferrari, Gucci, Lamborghini, Prada, Vespa e altri. Anteprima, download e snippet React.`,
      heading: 'Loghi italiani di moda e motori in SVG',
      intro: 'Dalle case di moda ai costruttori di auto, moto e scooter: sfoglia i loghi vettoriali nel colore del catalogo.',
      sections: [['Moda', fashion], ['Motori', motors]],
      note: trademark.it,
    },
    en: {
      slug: 'italian-luxury-auto-logos-svg',
      title: `Italian Fashion and Car Logos SVG: ${fashionMotorsCount} Free Vector Downloads`,
      description: `Download ${fashionMotorsCount} Italian fashion and automotive logos in SVG, including Ferrari, Gucci, Lamborghini, Prada and Vespa. Preview, download and use in React.`,
      heading: 'Italian fashion and automotive logos in SVG',
      intro: 'Browse vector logos in their catalogue colours, from fashion houses to Italian car, motorcycle and scooter makers.',
      sections: [['Fashion', fashion], ['Automotive', motors]],
      note: trademark.en,
    },
  },
  {
    hash: 'all',
    registryItems: ['icon-moka', 'brand-ferrari'],
    it: {
      slug: 'icone-shadcn-italia',
      title: 'Icone italiane e loghi SVG per shadcn | Italia SVG',
      description: 'Aggiungi icone e loghi italiani come componenti React con il registry shadcn di Italia SVG. Anteprime SVG e comandi pronti da copiare.',
      heading: 'Icone italiane e loghi SVG per shadcn',
      intro: 'Installa solo i componenti che ti servono: shadcn copia il sorgente React nel progetto, senza installare i pacchetti Italia SVG da npm.',
      sections: [['Icone originali', registryIcons], ['Loghi italiani', registryBrands]],
      featuredHeading: 'Brand in evidenza',
      note: `Le icone originali sono MIT. ${trademark.it}`,
    },
    en: {
      slug: 'shadcn-italian-icons',
      title: 'Italian SVG Icons and Logos for shadcn | Italia SVG',
      description: 'Add Italian icons and logos as React components with the Italia SVG shadcn registry. Browse SVG previews and copy the install commands.',
      heading: 'Italian SVG icons and logos for shadcn',
      intro: 'Install only the components you need: shadcn copies the React source into your project without installing the Italia SVG packages from npm.',
      sections: [['Original icons', registryIcons], ['Italian logos', registryBrands]],
      featuredHeading: 'Featured brands',
      note: `Original icons are MIT. ${trademark.en}`,
    },
  },
]

const strings = {
  it: { locale: 'it_IT', other: 'en', switch: 'English', open: 'Apri nel catalogo interattivo', use: 'Uso', npm: 'Installa da npm', more: 'Altre raccolte', detail: 'Scheda', install: 'Installa con shadcn' },
  en: { locale: 'en_US', other: 'it', switch: 'Italiano', open: 'Open in the interactive catalogue', use: 'Usage', npm: 'Install from npm', more: 'More collections', detail: 'Details', install: 'Install with shadcn' },
}

const style = `:root{color-scheme:light}body{margin:0;background:#fff0dc;color:#07080f;font:16px/1.6 Inter,system-ui,sans-serif}
main{max-width:960px;margin:0 auto;padding:24px 16px 48px}a{color:#1f4bff}h1{font-size:clamp(1.75rem,5vw,2.75rem);line-height:1.15}
nav{display:flex;flex-wrap:wrap;gap:16px}.cta{display:inline-block;background:#1f4bff;color:#fff0dc;padding:10px 18px;text-decoration:none;font-weight:600}
ul.grid{list-style:none;padding:0;display:grid;grid-template-columns:repeat(auto-fill,minmax(130px,1fr));gap:8px}
ul.grid li{display:flex;flex-direction:column;background:#fff;text-align:center}ul.grid a.preview{display:flex;flex:1;flex-direction:column;align-items:center;justify-content:center;gap:8px;padding:16px 8px;color:#07080f;text-decoration:none;font-size:13px}ul.grid a.detail{padding:0 8px 8px;font-size:13px}
ul.grid svg{width:48px;height:48px}ul.grid a[href^="../svg/brands/"] svg{width:96px;height:96px}.map svg{display:block;width:100%;max-width:420px;height:auto;margin:24px auto;fill:#1f4bff}
figure.asset{margin:24px 0}figure.asset svg{display:block;width:100%;max-width:300px;height:auto;background:#fff}figure.logo svg{max-width:144px;padding:16px}
pre{overflow-x:auto;background:#07080f;color:#fff0dc;padding:16px}.note{font-size:14px;color:#3c3a36}`

const jsonLd = (data) => `<script type="application/ld+json">${JSON.stringify(data).replace(/</g, '\\u003c')}</script>`
const snippet = (code) => `<pre><code>${escape(code)}</code></pre>`

const document = (page, { lang, prefix, alternate = '', data, content }) => {
  const url = `${siteUrl}${page.slug}/`
  return `<!doctype html>
<html lang="${lang}">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${escape(page.title)}</title>
<meta name="description" content="${escape(page.description)}">
<link rel="canonical" href="${url}">
${alternate}
<link rel="icon" href="${prefix}favicon.ico" sizes="48x48">
<link rel="icon" href="${prefix}favicon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="${prefix}apple-touch-icon-180.png">
<link rel="manifest" href="${prefix}site.webmanifest">
<meta property="og:type" content="website">
<meta property="og:site_name" content="icone.dev">
<meta property="og:locale" content="${strings[lang].locale}">
<meta property="og:title" content="${escape(page.title)}">
<meta property="og:description" content="${escape(page.description)}">
<meta property="og:url" content="${url}">
<meta property="og:image" content="${siteUrl}brand/social-avatar-512.png">
<meta property="og:image:width" content="512">
<meta property="og:image:height" content="512">
<meta property="og:image:alt" content="${lang === 'it' ? 'Simbolo Tassello di icone.dev' : 'icone.dev Tassello symbol'}">
<meta name="twitter:card" content="summary">
<meta name="twitter:title" content="${escape(page.title)}">
<meta name="twitter:description" content="${escape(page.description)}">
<meta name="twitter:image" content="${siteUrl}brand/social-avatar-512.png">
${jsonLd({
    '@context': 'https://schema.org',
    name: page.heading,
    description: page.description,
    url,
    inLanguage: lang,
    isPartOf: { '@type': 'WebSite', name: 'Italia SVG', url: siteUrl },
    ...data,
  })}
<style>${style}</style>
<!-- Privacy-friendly analytics by Plausible -->
<script async src="https://plausible.tuttocalcolato.it/js/pa-0xuvud5nUAWmckSHs3Q0o.js"></script>
<script>
  window.plausible=window.plausible||function(){(plausible.q=plausible.q||[]).push(arguments)},plausible.init=plausible.init||function(i){plausible.o=i||{}};
  plausible.init()
</script>
</head>
<body>
<main>
${content}
</main>
</body>
</html>
`
}

const landing = (topic, lang) => {
  const page = topic[lang]
  const text = strings[lang]
  const card = ({ title, path, svg, detail }) => `<li><a class="preview" href="../${path}">${svg}<span>${escape(title)}</span></a>${detail ? `<a class="detail" href="../${detail}" aria-label="${text.detail}: ${escape(title)}">${text.detail}</a>` : ''}</li>`
  const items = page.sections.flatMap(([, list]) => list)
  const assetKeys = [...new Set(items.map((item) => item.key))].join(',')
  const packages = [...new Set(items.map((item) => item.package))]
  const alternate = `<link rel="alternate" hreflang="it" href="${siteUrl}${topic.it.slug}/">
<link rel="alternate" hreflang="en" href="${siteUrl}${topic.en.slug}/">
<link rel="alternate" hreflang="x-default" href="${siteUrl}${topic.it.slug}/">`
  const data = {
    '@type': 'CollectionPage',
    mainEntity: {
      '@type': 'ItemList',
      numberOfItems: items.length,
      itemListElement: items.map((item, index) => ({ '@type': 'ListItem', position: index + 1, name: item.title, url: siteUrl + item.path })),
    },
  }
  const code = page.code ?? topic.code
  return document(page, { lang, prefix: '../', alternate, data, content: `
<nav><a href="../">Italia SVG</a><a href="../${topic[text.other].slug}/" hreflang="${text.other}" lang="${text.other}">${text.switch}</a></nav>
<h1>${escape(page.heading)}</h1>
<p>${escape(page.intro)}</p>
<p><a class="cta" href="../#${topic.hash}?assets=${assetKeys}">${text.open}</a></p>
${topic.map ? `<div class="map">${topic.map}</div>\n<p><a href="../svg/italia.svg" download>${escape(page.download)}</a></p>` : ''}
${topic.preview ? `<figure class="asset" role="img" aria-label="${escape(page.previewLabel)}">${topic.preview.svg}</figure>\n<p><a href="../${topic.preview.path}" download>${escape(page.download)}</a></p>` : ''}
${page.sections.map(([heading, list]) => `<h2>${escape(heading)}</h2>\n<ul class="grid">\n${list.map(card).join('\n')}\n</ul>`).join('\n')}
${code ? `<h2>${text.use}</h2>\n${snippet(code)}` : ''}
<h2>${text.npm}</h2>
${packages.map((pkg) => snippet(npmInstall(pkg)) + (code === usage[pkg] ? '' : snippet(usage[pkg]))).join('\n')}
${topic.registryItems ? `<h2>${text.install}</h2>\n${page.installNote ? `<p>${escape(page.installNote)}</p>\n` : ''}${topic.registryItems.map((item) => snippet(registryCommand(item))).join('\n')}` : ''}
<p class="note">${escape(page.note)}</p>
${page.featuredHeading ? `<h2>${escape(page.featuredHeading)}</h2>\n<nav aria-label="${escape(page.featuredHeading)}">${featuredBrandLinks.map(({ path, title }) => `<a href="../${path}">${escape(title)}</a>`).join('')}</nav>` : ''}
<h2>${text.more}</h2>
<nav>${topics.filter((other) => other !== topic).map((other) => `<a href="../${other[lang].slug}/">${escape(other[lang].heading)}</a>`).join('')}</nav>
` })
}

const pages = topics.flatMap((topic) => ['it', 'en'].map((lang) => ({ slug: topic[lang].slug, lang, topic })))

const detailPrefix = '../../'
const detailLink = (path, text) => `<a href="${detailPrefix}${path}">${escape(text)}</a>`
const detailNav = (section) => `<nav>${detailLink('', 'Italia SVG')}${detailLink(`#${section}`, strings.it.open)}</nav>`
const download = (path, text) => `<p><a class="cta" href="${detailPrefix}${path}" download>${escape(text)}</a></p>`
const shadcnHub = 'icone-shadcn-italia'
const collectionForBrand = (brand) => {
  if (brand.category === 'Sport') return 'loghi-serie-a-svg'
  if (brand.category === 'Moda' || brand.category === 'Motori') return 'loghi-moda-motori-italiani-svg'
  if (brand.tags.includes('banca')) return 'loghi-banche-italiane'
  if (brand.category === 'PA' || brand.name === 'spid') return 'icone-pagopa-spid'
  return shadcnHub
}

const brandPages = featuredBrands.map((brand) => {
  const { title: name, path, svg } = brandCard(brand)
  const { hex, guidelines, source, category } = brand
  const slug = `brand/${brand.name}`
  const page = {
    slug,
    heading: `Logo ${name} in SVG`,
    title: `Logo ${name} SVG: download vettoriale, colore e snippet React | Italia SVG`,
    description: `Scarica il logo ${name} in SVG ottimizzato. Include codice colore ufficiale, snippet React/Vue/Svelte, comando shadcn${guidelines ? ' e link alle linee guida del brand' : ''}.`,
  }
  const collection = collectionForBrand(brand)
  const relatedCollections = [...new Set([collection, shadcnHub])].map((slug) => {
    const topic = topics.find((topic) => topic.it.slug === slug)
    return detailLink(`${slug}/`, topic.it.heading)
  })
  const relatedBrands = featuredBrands.filter((other) => other !== brand && other.category === category).slice(0, 5)
  const exportName = brand.name.replace(/-([a-z0-9])/g, (_, char) => char.toUpperCase())
  const react = `import { ${exportName}, colored } from '@italia-svg/brands'\n\n<span role="img" aria-label={${JSON.stringify(name)}} dangerouslySetInnerHTML={{ __html: colored(${exportName}) }} />`
  const html = `<img src="${siteUrl}${path}" alt="${escape(name)}" />`
  const data = {
    '@type': 'WebPage',
    mainEntity: { '@type': 'ImageObject', name: page.heading, contentUrl: siteUrl + path, encodingFormat: 'image/svg+xml' },
  }
  return { ...page, render: () => document(page, { lang: 'it', prefix: detailPrefix, data, content: `
${detailNav('brands')}
<h1>${escape(page.heading)}</h1>
<p>Logo vettoriale di ${escape(name)} · categoria ${escape(category)}.</p>
<figure class="asset logo" role="img" aria-label="${escape(page.heading)}">${svg}</figure>
${download(path, 'Scarica il logo (SVG)')}
<p>Colore ufficiale nel catalogo: <code>${escape(hex)}</code>.</p>
<h2>${strings.it.npm}</h2>
${snippet(npmInstall('brands'))}
<h2>React</h2>
${snippet(react)}
<h2>HTML, Vue e Svelte</h2>
${snippet(html)}
<h2>${strings.it.install}</h2>
${snippet(registryCommand(`brand-${brand.name}`))}
<p><a href="${escape(source)}">Fonte del logo</a>${guidelines ? ` · <a href="${escape(guidelines)}">Linee guida del titolare</a>` : ''}</p>
<p class="note">${trademark.it} <a href="${repository}/blob/main/packages/brands/NOTICE.md">Condizioni di utilizzo dei loghi</a></p>
<h2>Raccolte correlate</h2>
<nav>${relatedCollections.join('')}</nav>
${relatedBrands.length ? `<h2>Altri loghi di ${escape(category)}</h2>\n<nav>${relatedBrands.map((other) => detailLink(`brand/${other.name}/`, other.title)).join('')}</nav>` : ''}
` }) }
})

const regionPages = regions.map((region) => {
  const { title: name, detail, path, svg } = regionCard(region)
  const { id, istatCode, capital, macroArea } = region
  const area = macroAreas.find((area) => area.id === macroArea)
  const page = {
    slug: detail.slice(0, -1),
    heading: `Mappa SVG della regione ${name}`,
    title: `Mappa ${name} SVG: cartina vettoriale, codice ISTAT e React | Italia SVG`,
    description: `Scarica la mappa SVG della regione ${name} (${capital ? `capoluogo ${capital.name}, ` : ''}ISO ${id}, ISTAT ${istatCode}). Confini semplificati CC BY 4.0 e componente ItalyMap.`,
  }
  const relatedRegions = regions.filter((other) => other !== region && other.macroArea === macroArea)
  const otherRegions = relatedRegions.length ? relatedRegions : regions.filter((other) => other !== region)
  const code = `import { ItalyMap } from '@italia-svg/maps/react'\n\n<ItalyMap selected="${id}" fill="#d1d5db" fills={{ '${id}': '#1f4bff' }} />`
  const license = 'https://creativecommons.org/licenses/by/4.0/'
  const data = {
    '@type': 'WebPage',
    mainEntity: {
      '@type': 'ImageObject', name: page.heading, contentUrl: siteUrl + path, encodingFormat: 'image/svg+xml',
      license, creditText: attribution,
    },
  }
  return { ...page, render: () => document(page, { lang: 'it', prefix: detailPrefix, data, content: `
${detailNav('maps')}
<h1>${escape(page.heading)}</h1>
<p>Cartina vettoriale con i confini regionali semplificati.</p>
<figure class="asset" role="img" aria-label="${escape(page.heading)}">${svg}</figure>
${download(path, 'Scarica la mappa (SVG)')}
<dl>
${capital ? `<dt>Capoluogo</dt><dd>${escape(capital.name)}</dd>` : ''}
<dt>Codice ISTAT</dt><dd>${escape(istatCode)}</dd>
<dt>ISO 3166-2</dt><dd>${escape(id)}</dd>
<dt>Macro-area</dt><dd>${escape(area.name)}</dd>
</dl>
<h2>${strings.it.npm}</h2>
${snippet(npmInstall('maps'))}
<h2>Evidenzia la regione con React</h2>
${snippet(code)}
<p class="note">Confini regionali © <a href="https://www.istat.it/">ISTAT</a>, via <a href="https://github.com/openpolis/geojson-italy">openpolis/geojson-italy</a>. Licenza <a href="${license}">CC BY 4.0</a>. Confini semplificati e riproiettati; mantieni l'attribuzione quando pubblichi la mappa.</p>
<h2>Esplora altre mappe</h2>
<nav><a href="../">Mappa di tutte le regioni</a>${otherRegions.map((other) => `<a href="../${other.slug}/">${escape(other.name)}</a>`).join('')}</nav>
` }) }
})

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

const locations = ['', ...[...pages, ...brandPages, ...regionPages].map((page) => `${page.slug}/`), 'llms.txt', ...files.map(([path]) => path)]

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

> Italian-themed graphics for developers: ${assetCount} assets (${icons.length} icons, ${brandCount} brand logos, ${regions.length} regions). Loghi, icone e mappe italiane.

- Website: ${siteUrl}
- Source: ${repository}

## Packages

- \`${npmInstall('icons')}\`: ${icons.length} original 24×24 icons using \`currentColor\`. MIT.
- \`${npmInstall('brands')}\`: ${brands.length} single-colour 24×24 SVG logos and ${rasterBrands.length} official PNG logos. Code is MIT; logos are trademarks of their owners and are not MIT. See ${repository}/blob/main/packages/brands/NOTICE.md
- \`${npmInstall('maps')}\`: the ${regions.length} regions with ISO 3166-2 and ISTAT codes, ${macroAreas.length} macro-areas and a React component. Code is MIT; ${attribution}.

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

## Featured brand logos

${brandPages.map(({ slug, heading }) => `- [${heading}](${siteUrl}${slug}/)`).join('\n')}

## Region maps

${regionPages.map(({ slug, heading }) => `- [${heading}](${siteUrl}${slug}/)`).join('\n')}

## Icon categories

${categories(icons)}

## Brand categories

${categories([...brands, ...rasterBrands])}

## Region slugs

${regions.map((region) => region.slug).join(', ')}
`

const indexFile = join(outDir, 'index.html')
writeFileSync(indexFile, readFileSync(indexFile, 'utf8').replace(/__[A-Z_]+?__/g, (key) => counts[key] ?? key))
for (const [path, content] of files) write(path, typeof content === 'string' ? `${content}\n` : content)
for (const { slug, lang, topic } of pages) write(`${slug}/index.html`, landing(topic, lang))
for (const { slug, render } of [...brandPages, ...regionPages]) write(`${slug}/index.html`, render())
write('robots.txt', robots)
write('sitemap.xml', sitemap)
write('llms.txt', llms)

console.log(`SEO: ${assetCount} assets, ${pages.length} collection pages, ${brandPages.length} brand pages, ${regionPages.length} region pages, ${locations.length} sitemap URLs for ${siteUrl}`)
