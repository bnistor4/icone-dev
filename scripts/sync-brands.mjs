// Copies the Italian brands listed below from simple-icons (CC0) into packages/brands.
// Entries with a `license` (Commons SVGs or official brand assets) are kept as they are.
import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import * as simpleIcons from 'simple-icons'

const italianBrands = {
  arduino: { category: 'Tech', tags: ['elettronica', 'hardware', 'ivrea'] },
  delonghi: { category: 'Design', tags: ['elettrodomestici', 'treviso'] },
  ducati: { category: 'Motori', tags: ['moto', 'bologna'] },
  ferrari: { category: 'Motori', tags: ['auto', 'maranello'] },
  fiat: { category: 'Motori', tags: ['auto', 'torino'] },
  fila: { category: 'Moda', tags: ['sport', 'biella'] },
  fineco: { category: 'Finanza', tags: ['banca', 'bank'] },
  iveco: { category: 'Motori', tags: ['camion', 'torino'] },
  kong: { category: 'Tech', tags: ['api', 'software', 'milano'] },
  lamborghini: { category: 'Motori', tags: ['auto', 'sant agata bolognese'] },
  maserati: { category: 'Motori', tags: ['auto', 'modena'] },
  spreaker: { category: 'Media', tags: ['podcast', 'audio', 'bologna'] },
  vespa: { category: 'Motori', tags: ['scooter', 'piaggio', 'pontedera'] },
}

const out = fileURLToPath(new URL('../packages/brands/', import.meta.url))
const bySlug = new Map(Object.values(simpleIcons).map((icon) => [icon.slug, icon]))

mkdirSync(`${out}svg`, { recursive: true })

const current = JSON.parse(readFileSync(`${out}meta.json`, 'utf8'))
const meta = Object.fromEntries(Object.entries(current).filter(([, entry]) => entry.license))
for (const [slug, extra] of Object.entries(italianBrands)) {
  const icon = bySlug.get(slug)
  if (!icon) throw new Error(`simple-icons has no "${slug}"`)
  writeFileSync(`${out}svg/${slug}.svg`, `${icon.svg.replace('<svg ', '<svg fill="currentColor" ')}\n`)
  meta[slug] = {
    title: icon.title,
    ...extra,
    hex: `#${icon.hex}`,
    source: icon.source,
    ...(icon.guidelines && { guidelines: icon.guidelines }),
  }
}
for (const file of readdirSync(`${out}svg`)) {
  if (!meta[file.replace(/\.svg$/, '')]) rmSync(`${out}svg/${file}`)
}
const sorted = Object.fromEntries(Object.entries(meta).sort(([a], [b]) => (a < b ? -1 : 1)))
writeFileSync(`${out}meta.json`, `${JSON.stringify(sorted, null, 2)}\n`)
console.log(`Synced ${Object.keys(meta).length} brands`)
