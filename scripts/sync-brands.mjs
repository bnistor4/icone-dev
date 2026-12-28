// Copies the Italian brands listed below from simple-icons (CC0) into packages/brands
import { mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import * as simpleIcons from 'simple-icons'

const italianBrands = {
  arduino: { category: 'Tech', tags: ['elettronica', 'hardware', 'ivrea'] },
  ducati: { category: 'Motori', tags: ['moto', 'bologna'] },
  ferrari: { category: 'Motori', tags: ['auto', 'maranello'] },
  fiat: { category: 'Motori', tags: ['auto', 'torino'] },
  fila: { category: 'Moda', tags: ['sport', 'biella'] },
  fineco: { category: 'Finanza', tags: ['banca', 'bank'] },
  iveco: { category: 'Motori', tags: ['camion', 'torino'] },
  lamborghini: { category: 'Motori', tags: ['auto', 'sant agata bolognese'] },
  maserati: { category: 'Motori', tags: ['auto', 'modena'] },
  vespa: { category: 'Motori', tags: ['scooter', 'piaggio', 'pontedera'] },
}

const out = fileURLToPath(new URL('../packages/brands/', import.meta.url))
const bySlug = new Map(Object.values(simpleIcons).map((icon) => [icon.slug, icon]))

rmSync(`${out}svg`, { recursive: true, force: true })
mkdirSync(`${out}svg`, { recursive: true })

const meta = {}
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
writeFileSync(`${out}meta.json`, `${JSON.stringify(meta, null, 2)}\n`)
console.log(`Synced ${Object.keys(meta).length} brands`)
