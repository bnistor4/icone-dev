import { iconAssets } from '../lib/assets'
import { verticals, type Vertical } from '../lib/verticals'
import { Svg } from './Svg'

const quickLinks = [
  ['maps', 'Mappa d’Italia', 'flag'],
  ['icons', 'Icone', 'moka'],
  ['brands', 'Brand', 'borsa-moda'],
  ['kits', 'Kit pronti', 'pacco-spedizione'],
] as const
export type QuickLink = (typeof quickLinks)[number][0]

const verticalIcons: Readonly<Record<Vertical, string>> = {
  'Pagamenti & PA': 'pagopa', Trasporti: 'tram', 'Food & DOP': 'pizza', Sport: 'trofeo-coppa', Territorio: 'colosseum',
  'Media & Cultura': 'maschere-teatro', Sanità: 'stetoscopio', Finanza: 'iban', 'Startup italiane': 'lampada-design', 'Marchi & Lifestyle': 'borsa-acquisti',
}

const glyph = (name: string) => <Svg svg={iconAssets.find((asset) => asset.name === name)?.svg ?? ''} className="glyph" />

interface Props {
  open: boolean
  tab: string
  vertical: Vertical | ''
  counts: ReadonlyMap<Vertical, number>
  total: number
  onJump: (link: QuickLink) => void
  onSelect: (vertical: Vertical | '') => void
  onClose: () => void
}

export function Sidebar({ open, tab, vertical, counts, total, onJump, onSelect, onClose }: Props) {
  return (
    <aside id="catalog-categories" className="categories" aria-label="Categorie" hidden={!open}
      onKeyDown={(event) => {
        if (event.key === 'Escape') onClose()
      }}>
      <div className="eyebrow">Vai a</div>
      <nav className="quick-links" aria-label="Link rapidi">
        {quickLinks.map(([id, label, icon]) => (
          <button key={id} type="button" aria-current={tab === id ? 'page' : undefined} onClick={() => onJump(id)}>
            {glyph(icon)}{label}
          </button>
        ))}
      </nav>
      {tab !== 'kits' && <>
        <div className="eyebrow">Per caso d’uso</div>
        <button type="button" aria-pressed={!vertical} onClick={() => onSelect('')}>
          Tutte <span className="count">{total}</span>
        </button>
        {verticals.filter((name) => counts.has(name) || name === vertical).map((name) => (
          <button key={name} type="button" aria-pressed={vertical === name} onClick={() => onSelect(name)}>
            {glyph(verticalIcons[name])}{name} <span className="count">{counts.get(name) ?? 0}</span>
          </button>
        ))}
      </>}
    </aside>
  )
}
