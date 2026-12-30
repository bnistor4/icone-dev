import { iconAssets } from '../lib/assets'
import { verticals, type Vertical } from '../lib/verticals'
import { Svg } from './Svg'

const views = [
  ['all', 'Tutto', 'tombola-cartella'],
  ['icons', 'Icone', 'moka'],
  ['brands', 'Brand', 'borsa-moda'],
  ['maps', 'Mappa d’Italia', 'flag'],
  ['kits', 'Kit pronti', 'pacco-spedizione'],
] as const
export type CatalogView = (typeof views)[number][0]

const verticalIcons: Readonly<Record<Vertical, string>> = {
  'Pagamenti & PA': 'pagopa', Trasporti: 'tram', 'Food & DOP': 'pizza', Sport: 'trofeo-coppa', Territorio: 'colosseum',
  'Media & Cultura': 'maschere-teatro', Sanità: 'stetoscopio', Finanza: 'iban', 'Startup italiane': 'lampada-design', 'Marchi & Lifestyle': 'borsa-acquisti',
}

const glyph = (name: string) => <Svg svg={iconAssets.find((asset) => asset.name === name)?.svg ?? ''} className="glyph" />

interface Props {
  open: boolean
  tab: CatalogView
  vertical: Vertical | ''
  counts: ReadonlyMap<Vertical, number>
  viewCounts: Readonly<Record<Exclude<CatalogView, 'kits'>, number>>
  onJump: (view: CatalogView) => void
  onSelect: (vertical: Vertical) => void
  onClose: () => void
}

export function Sidebar({ open, tab, vertical, counts, viewCounts, onJump, onSelect, onClose }: Props) {
  return (
    <aside id="catalog-categories" className="categories" aria-label="Categorie" hidden={!open}
      onKeyDown={(event) => {
        if (event.key === 'Escape') onClose()
      }}>
      <nav className="sidebar-section" aria-label="Sezioni">
        <div className="eyebrow">Vista</div>
        {views.map(([id, label, icon]) => (
          <button key={id} type="button" aria-current={tab === id && (id !== 'all' || !vertical) ? 'page' : undefined} onClick={() => onJump(id)}>
            {glyph(icon)}{label}{id !== 'kits' && <> <span className="count">{viewCounts[id]}</span></>}
          </button>
        ))}
      </nav>
      {tab !== 'kits' && tab !== 'maps' && <div className="sidebar-section" role="group" aria-labelledby="sidebar-use-cases">
        <div className="eyebrow" id="sidebar-use-cases">Per caso d’uso</div>
        {verticals.filter((name) => counts.has(name) || name === vertical).map((name) => (
          <button key={name} type="button" aria-pressed={vertical === name} onClick={() => onSelect(name)}>
            {glyph(verticalIcons[name])}{name} <span className="count">{counts.get(name) ?? 0}</span>
          </button>
        ))}
      </div>}
      <div className="sidebar-credits">
        <section aria-labelledby="sidebar-credits-title">
          <div className="sidebar-credits-art">
            <div>
              <h2 className="eyebrow" id="sidebar-credits-title">Crediti</h2>
              <span className="sidebar-credits-logo" aria-hidden="true" />
            </div>
            <svg className="sidebar-credits-mascot" viewBox="0 0 96 76" aria-hidden="true" focusable="false">
              <defs>
                <linearGradient id="sidebar-credits-bot" x2=".75" y2="1">
                  <stop stopColor="var(--png-from)" />
                  <stop offset="1" stopColor="var(--new)" />
                </linearGradient>
              </defs>
              <path d="M74 10v12m-6-6h12M13 31v8m-4-4h8m68 17v8m-4-4h8" fill="none"
                stroke="var(--brand-accent)" strokeWidth="2" strokeLinecap="round" />
              <ellipse cx="47" cy="69" rx="23" ry="3" fill="var(--brand-accent)" opacity=".22" />
              <g transform="rotate(-10 48 40)" stroke="var(--sand-900)" strokeWidth="2.5" strokeLinejoin="round">
                <path d="M47 23v-9M24 38h-5v14h5m48-14h5v14h-5" fill="none" strokeLinecap="round" />
                <circle cx="47" cy="11" r="4" fill="var(--png-from)" />
                <rect x="24" y="23" width="48" height="38" rx="13" fill="url(#sidebar-credits-bot)" />
                <rect x="30" y="31" width="36" height="22" rx="8" fill="var(--sand-900)" />
                <path d="M39 41q2-4 4 0m10 0q2-4 4 0m-12 5q3 3 6 0" fill="none"
                  stroke="var(--sand-50)" strokeWidth="2" strokeLinecap="round" />
              </g>
            </svg>
          </div>
          <div className="sidebar-credits-copy">
            <p>Creato da <a href="https://bnistor.dev" target="_blank" rel="noopener noreferrer">Bogdan Nistor</a></p>
            <p className="sidebar-credits-badge">Devin Ambassador</p>
            <p>Grazie a <a href="https://devin.ai" target="_blank" rel="noopener noreferrer">Devin AI</a> per il supporto.</p>
            <p className="sidebar-credits-invite">Vuoi provare Devin o costruire qualcosa insieme?</p>
            <a className="sidebar-credits-cta" href="https://bnistor.dev" target="_blank" rel="noopener noreferrer">
              Contattami <span aria-hidden="true">↗</span>
            </a>
          </div>
        </section>
      </div>
    </aside>
  )
}
