import { regions } from '@italia-svg/maps'
import { useEffect, useRef, useState } from 'react'
import { AssetDialog } from './components/AssetDialog'
import { AssetGrid } from './components/AssetGrid'
import { MapExplorer } from './components/MapExplorer'
import { brandAssets, iconAssets, type Asset } from './lib/assets'
import { matches } from './lib/search'

const tabs = [
  ['all', 'Tutto'],
  ['icons', 'Icone'],
  ['brands', 'Brand'],
  ['maps', 'Mappe'],
] as const

type Tab = (typeof tabs)[number][0]

const readTab = (): Tab => tabs.find(([id]) => `#${id}` === location.hash)?.[0] ?? 'all'

export function App() {
  const [query, setQuery] = useState('')
  const [tab, setTab] = useState<Tab>(readTab)
  const [theme, setTheme] = useState(() => document.documentElement.dataset.theme ?? 'light')
  const [brandColor, setBrandColor] = useState(true)
  const [open, setOpen] = useState<Asset | null>(null)
  const search = useRef<HTMLInputElement>(null)

  useEffect(() => {
    document.documentElement.dataset.theme = theme
  }, [theme])

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== '/' || document.activeElement === search.current) return
      event.preventDefault()
      search.current?.focus()
    }
    const onHash = () => setTab(readTab())
    window.addEventListener('keydown', onKey)
    window.addEventListener('hashchange', onHash)
    return () => {
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('hashchange', onHash)
    }
  }, [])

  const toggleTheme = () => {
    const next = theme === 'dark' ? 'light' : 'dark'
    setTheme(next)
    localStorage.setItem('theme', next)
  }

  const select = (next: Tab) => {
    setTab(next)
    history.replaceState(null, '', `#${next}`)
  }

  const find = (asset: Asset) => matches(query, [asset.name, asset.title, asset.category, ...asset.tags])
  const icons = iconAssets.filter(find)
  const brands = brandAssets(brandColor).filter(find)
  const foundRegions = regions.filter((r) => matches(query, [r.name, r.id, r.slug, 'regione mappa map']))

  const counts: Record<Tab, number> = {
    all: icons.length + brands.length + foundRegions.length,
    icons: icons.length,
    brands: brands.length,
    maps: foundRegions.length,
  }
  const shows = (section: Tab) => (tab === 'all' || tab === section) && counts[section] > 0

  return (
    <>
      <header className="topbar">
        <div className="logo">
          <img src="./favicon.svg" alt="" width="32" height="32" />
          <h1>Italia SVG</h1>
        </div>
        <input
          ref={search}
          type="search"
          className="search"
          placeholder="Cerca icone, brand, regioni…  ( / )"
          aria-label="Cerca"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
        <button type="button" className="button" onClick={toggleTheme}>
          {theme === 'dark' ? '☀ Chiaro' : '☾ Scuro'}
        </button>
        <a className="button" href="https://github.com/bnistor4/italia-svg" target="_blank" rel="noreferrer">
          GitHub
        </a>
      </header>
      <main>
        <p className="lead">Loghi, icone e mappe SVG italiane per sviluppatori. Copia SVG o JSX con un clic.</p>
        <nav className="tabs" aria-label="Categorie">
          {tabs.map(([id, label]) => (
            <button key={id} type="button" aria-current={tab === id ? 'page' : undefined} onClick={() => select(id)}>
              {label} <span className="count">{counts[id]}</span>
            </button>
          ))}
        </nav>

        {counts[tab] === 0 && <p className="empty">Nessun risultato per “{query}”.</p>}

        {shows('icons') && (
          <section aria-labelledby="icons-title">
            <div className="section-head">
              <h2 id="icons-title">Icone</h2>
              <code>@italia-svg/icons</code>
              <span className="meta">Originali, licenza MIT</span>
            </div>
            <AssetGrid assets={icons} onOpen={setOpen} />
          </section>
        )}

        {shows('brands') && (
          <section aria-labelledby="brands-title">
            <div className="section-head">
              <h2 id="brands-title">Brand</h2>
              <code>@italia-svg/brands</code>
              <label className="toggle">
                <input type="checkbox" checked={brandColor} onChange={(e) => setBrandColor(e.target.checked)} />
                Colori ufficiali
              </label>
            </div>
            <p className="notice">
              I loghi sono marchi dei rispettivi titolari, non coperti dalla licenza MIT. Nessuna affiliazione o
              approvazione è implicita.
            </p>
            <div className={brandColor ? 'on-light' : undefined}>
              <AssetGrid assets={brands} onOpen={setOpen} />
            </div>
          </section>
        )}

        {shows('maps') && (
          <section aria-labelledby="maps-title">
            <div className="section-head">
              <h2 id="maps-title">Mappa delle regioni</h2>
              <code>@italia-svg/maps</code>
              <span className="meta">Componente React interattivo</span>
            </div>
            <MapExplorer matching={foundRegions} />
          </section>
        )}
      </main>
      {open && <AssetDialog asset={open} onClose={() => setOpen(null)} />}
    </>
  )
}
