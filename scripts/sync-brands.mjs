// Copies the Italian brands listed below from simple-icons (CC0) into packages/brands.
// Entries with a `license` (Commons SVGs or official brand assets) are kept as they are.
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import * as simpleIcons from 'simple-icons'

const italianBrands = {
  airtable: { category: 'Tech', tags: ['database', 'no-code', 'collaborazione'] },
  arduino: { category: 'Tech', tags: ['elettronica', 'hardware', 'ivrea'] },
  chartmogul: { category: 'Tech', tags: ['analytics', 'saas', 'abbonamenti'] },
  cursor: { category: 'Tech', tags: ['editor', 'codice', 'ai'] },
  delonghi: { category: 'Design', tags: ['elettrodomestici', 'treviso'] },
  ducati: { category: 'Motori', tags: ['moto', 'bologna'] },
  ferrari: { category: 'Motori', tags: ['auto', 'maranello'] },
  fiat: { category: 'Motori', tags: ['auto', 'torino'] },
  fila: { category: 'Moda', tags: ['sport', 'biella'] },
  fineco: { category: 'Finanza', tags: ['banca', 'bank'] },
  huggingface: { category: 'Tech', tags: ['ai', 'machine learning', 'open source'] },
  iveco: { category: 'Motori', tags: ['camion', 'torino'] },
  kong: { category: 'Tech', tags: ['api', 'software', 'milano', 'startup italiana'] },
  lamborghini: { category: 'Motori', tags: ['auto', 'sant agata bolognese'] },
  linear: { category: 'Tech', tags: ['project management', 'issue tracking', 'software'] },
  maserati: { category: 'Motori', tags: ['auto', 'modena'] },
  miro: { category: 'Tech', tags: ['lavagna digitale', 'collaborazione', 'design'] },
  mistralai: { category: 'Tech', tags: ['ai', 'modelli linguistici', 'software'] },
  notion: { category: 'Tech', tags: ['produttività', 'note', 'collaborazione'] },
  obsidian: { category: 'Tech', tags: ['produttività', 'note', 'markdown'] },
  perplexity: { category: 'Tech', tags: ['ai', 'ricerca', 'motore di ricerca'] },
  replit: { category: 'Tech', tags: ['ide', 'codice', 'ai'] },
  scaleway: { category: 'Tech', tags: ['cloud', 'hosting', 'infrastruttura'] },
  similarweb: { category: 'Tech', tags: ['analytics', 'marketing', 'traffico web'] },
  spreaker: { category: 'Media', tags: ['podcast', 'audio', 'bologna', 'startup italiana'] },
  suno: { category: 'Media', tags: ['musica', 'audio', 'ai'] },
  vercel: { category: 'Tech', tags: ['cloud', 'hosting', 'sviluppo web'] },
  vespa: { category: 'Motori', tags: ['scooter', 'piaggio', 'pontedera'] },
  zapier: { category: 'Tech', tags: ['automazione', 'integrazioni', 'workflow'] },
}

const out = fileURLToPath(new URL('../packages/brands/', import.meta.url))
const bySlug = new Map(Object.values(simpleIcons).map((icon) => [icon.slug, icon]))

mkdirSync(`${out}svg`, { recursive: true })

const current = JSON.parse(readFileSync(`${out}meta.json`, 'utf8'))
const meta = Object.fromEntries(Object.entries(current).filter(([, entry]) => entry.format === 'png' || entry.license))
for (const [slug, extra] of Object.entries(italianBrands)) {
  if (meta[slug]?.format === 'png') continue
  const icon = bySlug.get(slug)
  if (!icon) throw new Error(`simple-icons has no "${slug}"`)
  const path = `${out}svg/${slug}.svg`
  const svg = `${icon.svg.replace('<svg ', '<svg fill="currentColor" ')}\n`
  const minWidth = current[slug]?.minWidth
  const keepMinWidth = minWidth !== undefined && existsSync(path) && readFileSync(path, 'utf8').trim() === svg.trim()
  writeFileSync(path, svg)
  meta[slug] = {
    title: icon.title,
    ...extra,
    hex: `#${icon.hex}`,
    source: icon.source,
    ...(icon.guidelines && { guidelines: icon.guidelines }),
    ...(keepMinWidth && { minWidth }),
  }
}
for (const file of readdirSync(`${out}svg`)) {
  const entry = meta[file.replace(/\.svg$/, '')]
  if (!entry || entry.format === 'png') rmSync(`${out}svg/${file}`)
}
const sorted = Object.fromEntries(Object.entries(meta).sort(([a], [b]) => (a < b ? -1 : 1)))
writeFileSync(`${out}meta.json`, `${JSON.stringify(sorted, null, 2)}\n`)
console.log(`Synced ${Object.keys(meta).length} brands`)
