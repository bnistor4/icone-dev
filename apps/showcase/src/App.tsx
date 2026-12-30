import { macroAreas, regions, type MacroArea, type Region } from '@italia-svg/maps'
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { islandAssets, provinceAssets } from '../../../packages/mcp/src/map-assets'
import { AssetGrid } from './components/AssetGrid'
import { ColorPicker } from './components/ColorPicker'
import { EffectsPanel } from './components/EffectsPanel'
import { Hero, heroAssets } from './components/Hero'
import { Inspector } from './components/Inspector'
import { KitsStrip } from './components/KitsStrip'
import { MapExplorer } from './components/MapExplorer'
import { RequestModal } from './components/RequestModal'
import { Sidebar, type CatalogView } from './components/Sidebar'
import { ThemeSwitch } from './components/ThemeSwitch'
import { Toast, type Feedback } from './components/Toast'
import { defaultAppearance } from './lib/appearance'
import { decodeAssetHash } from './lib/assetShare'
import { assetKey, brandSummaries, iconAssets, loadBrandCatalog, readBrandCatalog, type Asset, type AssetSummary } from './lib/assets'
import { buildAssetZip, loadRasterFiles, regionKey } from './lib/bulkExport'
import { downloadBlob } from './lib/download'
import { blankMap, decodeMapHash, mapHashPrefix, type MapState } from './lib/mapShare'
import { rankSearch } from './lib/search'
import { readEffects, readTheme, saveEffects, saveTheme, showEffectsButton, type Effects } from './lib/settings'
import { assetVerticals, extraVerticals, mapVertical, type Vertical } from './lib/verticals'

const tabs = [['all', 'Tutto'], ['icons', 'Icone'], ['brands', 'Brand'], ['maps', 'Mappe'], ['kits', 'Kit']] as const
type Tab = (typeof tabs)[number][0]
const readCatalog = () => {
  const [hash, params] = location.hash.split('?')
  const requested = hash ? hash.slice(1) : new URLSearchParams(location.search).get('tab')
  const tab = tabs.find(([id]) => id === requested)?.[0]
  const filters = new URLSearchParams(params)
  const keys = tab && tab !== 'kits' && filters.get('assets')?.split(',').filter((key) => /^(icon|brand|map):[a-z0-9-]+$/.test(key))
  return { tab, collection: keys && keys.length ? new Set(keys) : null }
}
const palette = ['#1F4BFF', '#FF8F2B', '#E8382C', '#07080F']
const catalogColorRule = '.catalog-content .card .glyph, [data-theme="graphite"] .catalog-content .official .card .glyph {}'
const repository = 'https://github.com/bnistor4/italia-svg'
const noBrands: readonly Asset[] = []
const featured = heroAssets.slice(0, 2)
const catalogMapCount = regions.length + provinceAssets.length + islandAssets.length
const readSharedAsset = (hash = location.hash) => {
  const shared = decodeAssetHash(hash)
  if (!shared) return null
  const catalog = readBrandCatalog()
  const assets = shared.kind === 'icon' ? iconAssets : shared.official ? catalog?.official : catalog?.monochrome
  const asset = assets?.find(({ name }) => name === shared.name)
  return asset || (shared.kind === 'brand' && brandSummaries.some(({ name }) => name === shared.name)) ? { ...shared, asset } : null
}
const mobileQuery = '(max-width: 767px)'
export function App() {
  const [query, setQuery] = useState('')
  const [initialCatalog] = useState(readCatalog)
  const [tab, setTab] = useState<Tab>(initialCatalog.tab ?? 'all')
  const [brandCatalog, setBrandCatalog] = useState(readBrandCatalog)
  const [brandFailed, setBrandFailed] = useState(false)
  const [brandAttempt, setBrandAttempt] = useState(0)
  const [collection, setCollection] = useState(initialCatalog.collection)
  const [area, setArea] = useState<MacroArea | null>(null)
  const [vertical, setVertical] = useState<Vertical | ''>(() => initialCatalog.tab === 'maps' && initialCatalog.collection ? mapVertical : '')
  const [sharedHash, setSharedHash] = useState(location.hash)
  const [initialMap] = useState(() => decodeMapHash(location.hash))
  const [initialAsset] = useState(readSharedAsset)
  const [mapState, setMapState] = useState<MapState>(initialMap ?? blankMap)
  const [painting, setPainting] = useState(initialMap !== null)
  const [mapReset, setMapReset] = useState(0)
  const [theme, setTheme] = useState(readTheme)
  const [sidebarOpen, setSidebarOpen] = useState(() => !window.matchMedia?.(mobileQuery).matches)
  const [jump, setJump] = useState<{ id: string } | null>(null)
  const [filtersOpen, setFiltersOpen] = useState(false)
  const [effects, setEffects] = useState(readEffects)
  const [appearance, setAppearance] = useState(initialAsset?.appearance ?? defaultAppearance)
  const appearanceRef = useRef(appearance)
  const [brandColor, setBrandColor] = useState(initialAsset?.official ?? true)
  const [open, setOpen] = useState<Asset | null>(initialAsset?.asset ?? null)
  const [requestName, setRequestName] = useState<string | null>(null)
  const [selection, setSelection] = useState<ReadonlySet<string>>(() => new Set())
  const [toast, setToast] = useState<Feedback | null>(null)
  const search = useRef<HTMLInputElement>(null)
  const catalogControls = useRef<HTMLElement>(null)
  const catalogColors = useRef<HTMLStyleElement>(null)
  const appliedColor = useRef('')
  const colorFrame = useRef<number | null>(null)
  const pendingColor = useRef('')
  const feedbackId = useRef(0)
  const sidebarToggle = useRef<HTMLButtonElement>(null)
  const kitsView = tab === 'kits'
  const wantsBrands = tab === 'all' || tab === 'brands' || kitsView

  useEffect(() => {
    if (!wantsBrands || brandCatalog) return
    let active = true
    void loadBrandCatalog().then((catalog) => {
      if (active) setBrandCatalog(catalog)
    }, () => {
      if (active) setBrandFailed(true)
    })
    return () => { active = false }
  }, [wantsBrands, brandCatalog, brandAttempt])

  useEffect(() => {
    if (!brandCatalog) return
    const shared = readSharedAsset(sharedHash)
    if (shared?.kind === 'brand' && shared.asset) setOpen(shared.asset)
  }, [brandCatalog, sharedHash])

  useLayoutEffect(() => {
    document.documentElement.dataset.boot = 'ready'
  }, [])

  useLayoutEffect(() => {
    appearanceRef.current = appearance
  }, [appearance])
  const getAppearance = useCallback(() => appearanceRef.current, [])

  const writeCatalogColor = useCallback((color: string) => {
    if (appliedColor.current === color) return
    const rule = catalogColors.current?.sheet?.cssRules[0] as CSSStyleRule | undefined
    if (!rule) return
    rule.style.color = color
    appliedColor.current = color
  }, [])

  const cancelColorFrame = useCallback(() => {
    if (colorFrame.current === null) return
    cancelAnimationFrame(colorFrame.current)
    colorFrame.current = null
  }, [])

  const onPreviewColor = useCallback((color: string) => {
    pendingColor.current = color
    if (colorFrame.current !== null) return
    colorFrame.current = requestAnimationFrame(() => {
      colorFrame.current = null
      writeCatalogColor(pendingColor.current)
    })
  }, [writeCatalogColor])

  const syncCatalogColor = useCallback((color: string) => {
    cancelColorFrame()
    writeCatalogColor(color)
  }, [cancelColorFrame, writeCatalogColor])

  useLayoutEffect(() => {
    syncCatalogColor(appearance.color)
    return cancelColorFrame
  }, [appearance.color, cancelColorFrame, syncCatalogColor])

  const commitColor = useCallback((color: string) => {
    syncCatalogColor(color)
    setAppearance((previous) => previous.color === color ? previous : { ...previous, color })
  }, [syncCatalogColor])

  const focusSearch = useCallback(() => {
    if (window.matchMedia?.(mobileQuery).matches) setSidebarOpen(false)
    search.current?.focus()
  }, [])

  useEffect(() => {
    document.documentElement.dataset.theme = theme
    saveTheme(theme)
  }, [theme])

  useEffect(() => {
    if (!toast) return
    const timer = setTimeout(() => setToast(null), 2400)
    return () => clearTimeout(timer)
  }, [toast])

  useEffect(() => {
    if (collection || decodeMapHash(sharedHash)) catalogControls.current?.scrollIntoView?.()
  }, [collection, sharedHash])

  useEffect(() => {
    const target = jump && document.getElementById(jump.id)
    if (!target) return
    // headings rise in on tab change, and scrollIntoView would aim at where they start
    const head = target.closest('.section-head')
    const rise = Number(head && getComputedStyle(head).transform.split(',')[5]?.replace(')', '')) || 0
    target.style.scrollMarginTop = `calc(var(--header-h) + ${(catalogControls.current?.offsetHeight ?? 0) + 18 + rise}px)`
    target.focus({ preventScroll: true })
    target.scrollIntoView?.({
      behavior: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
    })
  }, [jump])

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const command = (event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k'
      if ((event.key !== '/' && !command) || event.defaultPrevented || document.querySelector('dialog[open]')) return
      if (!command && (event.ctrlKey || event.metaKey
        || (event.target instanceof HTMLElement && event.target.closest('input, textarea, select, [contenteditable]')))) return
      event.preventDefault()
      focusSearch()
    }
    const onHash = () => {
      const sharedAsset = readSharedAsset()
      if (sharedAsset) {
        setTab('all')
        setCollection(null)
        setVertical('')
        setQuery('')
        setSharedHash(location.hash)
        setAppearance(sharedAsset.appearance)
        if (sharedAsset.kind === 'brand') setBrandColor(sharedAsset.official)
        setOpen(sharedAsset.asset ?? null)
        return
      }
      const { tab: next, collection } = readCatalog()
      if (next || !location.hash) {
        setOpen(null)
        setTab(next ?? 'all')
        setCollection(collection)
        setVertical(next === 'maps' && collection ? mapVertical : '')
        if (collection || next === 'kits') setQuery('')
        setSharedHash(location.hash)
        const shared = decodeMapHash(location.hash)
        if (shared) {
          setQuery('')
          setPainting(true)
          setMapState(shared)
        }
      }
    }
    window.addEventListener('keydown', onKey)
    window.addEventListener('hashchange', onHash)
    return () => {
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('hashchange', onHash)
    }
  }, [focusSearch])

  const select = (next: Tab, { clearCollection = false } = {}) => {
    if (tab === 'maps' && next === 'maps' && location.hash.startsWith(mapHashPrefix)) return
    const leavingMapCollection = (next === 'icons' || next === 'brands')
      && collection && [...collection].every((key) => key.startsWith('map:'))
    const nextCollection = clearCollection || leavingMapCollection || next === 'kits' || (next === 'maps' && tab !== 'maps') ? null : collection
    setTab(next)
    setCollection(nextCollection)
    if (leavingMapCollection || next === 'kits' || (next === 'maps' && vertical !== mapVertical)) setVertical('')
    if (next === 'kits') setQuery('')
    setSharedHash('')
    history.replaceState(null, '', `#${next}${nextCollection ? `?assets=${[...nextCollection].join(',')}` : ''}`)
  }
  const jumpTo = (view: CatalogView) => {
    if (window.matchMedia?.(mobileQuery).matches) setSidebarOpen(false)
    setQuery('')
    setVertical('')
    if (view === 'all') setArea(null)
    select(view, { clearCollection: true })
    setJump({ id: view === 'all' ? 'results' : `${view}-title` })
  }
  const returnHome = () => {
    setTab('all')
    setQuery('')
    setVertical('')
    setCollection(null)
    setArea(null)
    setPainting(false)
    setMapState(blankMap)
    setMapReset((previous) => previous + 1)
    setOpen(null)
    setRequestName(null)
    setSelection(new Set())
    setSharedHash('')
    setToast(null)
    setJump(null)
    setFiltersOpen(false)
    setSidebarOpen(!window.matchMedia?.(mobileQuery).matches)
    syncCatalogColor(defaultAppearance.color)
    setAppearance(defaultAppearance)
    setBrandColor(true)
    const url = new URL(location.href)
    url.searchParams.delete('tab')
    url.hash = 'all'
    history.replaceState(null, '', url)
    window.scrollTo(0, 0)
  }
  const clearCollection = () => {
    setVertical('')
    select(tab, { clearCollection: true })
  }
  const closeSidebar = () => {
    setSidebarOpen(false)
    sidebarToggle.current?.focus()
  }
  const selectVertical = (next: Vertical) => {
    setVertical((previous) => previous === next ? '' : next)
    if (window.matchMedia?.(mobileQuery).matches) closeSidebar()
    setJump({ id: 'results' })
  }
  const changeEffects = (next: Effects) => {
    setEffects(next)
    saveEffects(next)
  }
  const feedback = useCallback((message: string) => setToast({ message, id: ++feedbackId.current }), [])

  const toggleSelection = useCallback((key: string) => setSelection((previous) => {
    const next = new Set(previous)
    if (!next.delete(key)) next.add(key)
    return next
  }), [])
  const downloadZip = async (assets: readonly Asset[], mapRegions: readonly Region[], name: string) => {
    try {
      const rasters = assets.some((asset) => asset.format === 'png') ? await loadRasterFiles(assets) : undefined
      downloadBlob(buildAssetZip(assets, mapRegions, appearance, rasters), `${name}.zip`)
      feedback('Download ZIP avviato')
    } catch {
      feedback('Impossibile scaricare lo ZIP')
    }
  }

  const brands = (brandColor ? brandCatalog?.official : brandCatalog?.monochrome) ?? noBrands
  const collectionIcons = useMemo(() => collection ? iconAssets.filter((asset) => collection.has(assetKey(asset))) : iconAssets, [collection])
  const collectionBrands = useMemo(() => collection ? brandSummaries.filter((asset) => collection.has(assetKey(asset))) : brandSummaries, [collection])
  const { matchedIcons, matchedBrands, foundRegions, foundProvinces, foundIslands } = useMemo(() => {
    const describe = (asset: AssetSummary) => ({ ...asset, tags: [...asset.tags, ...extraVerticals(asset)] })
    return {
      matchedIcons: rankSearch(query, collectionIcons, describe),
      matchedBrands: rankSearch(query, collectionBrands, describe),
      foundProvinces: collection ? [] : rankSearch(query, provinceAssets, (asset) => asset).map(({ metadata }) => metadata),
      foundIslands: collection ? [] : rankSearch(query, islandAssets, (asset) => asset).map(({ metadata }) => metadata),
      foundRegions: rankSearch(query, collection ? regions.filter((region) => collection.has(`map:${region.slug}`)) : regions, (region) => ({
        name: region.slug,
        title: region.name,
        aliases: [region.capital.name, region.istatCode, region.id],
        tags: [region.macroArea, 'regione mappa'],
        category: macroAreas.find(({ id }) => id === region.macroArea)?.name ?? '',
      })),
    }
  }, [collection, collectionBrands, collectionIcons, query])
  const { visibleRegions, visibleProvinces, visibleIslands } = useMemo(() => {
    const includes = (code: string) => !area || painting || area.regionCodes.includes(code)
    return {
      visibleRegions: foundRegions.filter(({ istatCode }) => includes(istatCode)),
      visibleProvinces: foundProvinces.filter(({ regionCode }) => includes(regionCode)),
      visibleIslands: foundIslands.filter(({ regionCode }) => includes(regionCode)),
    }
  }, [area, foundRegions, foundProvinces, foundIslands, painting])
  const matchingMapCount = visibleRegions.length + visibleProvinces.length + visibleIslands.length
  const verticalCounts = useMemo(() => {
    const scopedAssets = tab === 'all' ? [...collectionIcons, ...collectionBrands]
      : tab === 'icons' ? collectionIcons : tab === 'brands' ? collectionBrands : []
    const scopedMatches = tab === 'all' ? [...matchedIcons, ...matchedBrands] : tab === 'icons' ? matchedIcons : tab === 'brands' ? matchedBrands : []
    const verticalCounts = new Map<Vertical, number>(scopedAssets.flatMap(assetVerticals).map((name) => [name, 0]))
    if (tab === 'maps' || tab === 'all') verticalCounts.set(mapVertical, matchingMapCount)
    for (const group of scopedMatches.flatMap(assetVerticals)) {
      verticalCounts.set(group, (verticalCounts.get(group) ?? 0) + 1)
    }
    return verticalCounts
  }, [collectionBrands, collectionIcons, matchingMapCount, matchedBrands, matchedIcons, tab])
  const { iconsShown, matchedBrandSummaries } = useMemo(() => {
    const inVertical = (asset: AssetSummary) => !vertical || assetVerticals(asset).includes(vertical)
    return {
      iconsShown: (query.trim() ? matchedIcons
        : [...featured.filter((asset) => matchedIcons.includes(asset)), ...matchedIcons.filter((asset) => !featured.includes(asset))]).filter(inVertical),
      matchedBrandSummaries: matchedBrands.filter(inVertical),
    }
  }, [matchedBrands, matchedIcons, query, vertical])
  const brandsShown = useMemo(() => {
    const byName = new Map(brands.map((brand) => [brand.name, brand]))
    return matchedBrandSummaries.flatMap(({ name }) => {
      const brand = byName.get(name)
      return brand ? [brand] : []
    })
  }, [brands, matchedBrandSummaries])
  const rasterOnly = (tab === 'brands' || (tab === 'all' && !iconsShown.length))
    && matchedBrandSummaries.length > 0 && matchedBrandSummaries.every((asset) => asset.format === 'png')
  const mapCount = !vertical || vertical === mapVertical ? matchingMapCount : 0
  const counts = {
    all: iconsShown.length + matchedBrandSummaries.length + mapCount,
    icons: iconsShown.length,
    brands: matchedBrandSummaries.length,
    maps: mapCount,
  }
  const viewCounts = {
    all: iconAssets.length + brandSummaries.length + catalogMapCount,
    icons: iconAssets.length,
    brands: brandSummaries.length,
    maps: area && !painting ? regions.filter(({ istatCode }) => area.regionCodes.includes(istatCode)).length
      + provinceAssets.filter(({ metadata }) => area.regionCodes.includes(metadata.regionCode)).length
      + islandAssets.filter(({ metadata }) => area.regionCodes.includes(metadata.regionCode)).length : catalogMapCount,
  }
  const showIcons = (tab === 'all' || tab === 'icons') && iconsShown.length > 0
  const showBrands = (tab === 'all' || tab === 'brands') && matchedBrandSummaries.length > 0
  const showKits = kitsView || (tab === 'all' && !query.trim() && !vertical && !collection && brandCatalog)
  const mapSection = (tab === 'maps' || tab === 'all') && (!vertical || vertical === mapVertical)
  const showMaps = mapSection && (tab === 'maps' || mapCount > 0 || painting || area !== null)
  const brandLoading = (
    <div className="actions">
      <p className="meta" role="status">{brandFailed ? 'Impossibile caricare i loghi.' : 'Caricamento loghi…'}</p>
      {brandFailed && <button className="button" type="button" onClick={() => {
        setBrandFailed(false)
        setBrandAttempt((attempt) => attempt + 1)
      }}>Riprova</button>}
    </div>
  )

  return (
    <div className="showcase" data-fx-i={effects.i} data-fx-g={effects.g} data-fx-r={effects.r}
      data-fx-c={effects.c} data-fx-m={effects.m} data-fx-b={effects.b}
      onPointerMove={({ clientX, clientY, currentTarget, pointerType }) => {
        if (effects.g !== 'a' || pointerType !== 'mouse' || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return
        currentTarget.style.setProperty('--lamp-x', `${clientX}px`)
        currentTarget.style.setProperty('--lamp-y', `${clientY}px`)
        currentTarget.style.setProperty('--lamp-on', '1')
      }}
      onPointerLeave={({ currentTarget }) => currentTarget.style.removeProperty('--lamp-on')}
      style={open ? {
        '--icon-color': appearance.color || 'currentColor',
      } as CSSProperties : undefined}>
      <style ref={catalogColors}>{catalogColorRule}</style>
      <header className="topbar">
        <div className="topbar-inner">
          <button ref={sidebarToggle} className="button sidebar-toggle" type="button" aria-label="Mostra o nascondi categorie"
            aria-controls="catalog-categories" aria-expanded={sidebarOpen} onClick={() => setSidebarOpen(!sidebarOpen)}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
              <rect x="3" y="4" width="18" height="16" rx="3" /><path d="M9 4v16" />
            </svg>
          </button>
          <a className="logo" href="./" aria-label="icone.dev" onClick={(event) => {
            if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return
            event.preventDefault()
            returnHome()
          }}>
            <picture>
              <source media="(max-width: 640px)"
                srcSet={theme === 'graphite' ? './brand/icone-dev-simbolo-colore-dark.svg' : './brand/icone-dev-simbolo-colore.svg'}
                width="24" height="24" />
              <img src={theme === 'graphite' ? './brand/icone-dev-lockup-orizzontale-dark.svg' : './brand/icone-dev-lockup-orizzontale-colore.svg'}
                alt="" width="144" height="30" />
            </picture>
          </a>
          <nav className="header-nav" aria-label="Collegamenti">
            <a href="#catalog" onClick={(event) => {
              event.preventDefault()
              catalogControls.current?.focus()
              catalogControls.current?.scrollIntoView?.()
            }}>Catalogo</a>
            <a href={repository} target="_blank" rel="noreferrer">GitHub ↗</a>
            <button className="button header-request" type="button" aria-haspopup="dialog"
              onClick={() => setRequestName('')}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                <path d="M12 5v14M5 12h14" />
              </svg>
              <span>Richiedi icona</span>
            </button>
          </nav>
          <div className="header-actions">
            <button className="button map-jump" type="button" aria-current={tab === 'maps' ? 'page' : undefined}
              onClick={() => jumpTo('maps')}>Mappa</button>
            <button className="button search-trigger" type="button" aria-label="Apri ricerca" onClick={focusSearch}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                <circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" />
              </svg>
              <span>Cerca</span><kbd>Ctrl/⌘ K</kbd>
            </button>
            <ThemeSwitch theme={theme} onChange={setTheme} />
            {showEffectsButton && <EffectsPanel effects={effects} onChange={changeEffects} />}
          </div>
        </div>
      </header>
      <main className="shell" id="top" data-sidebar={sidebarOpen}>
        {sidebarOpen && <button className="sidebar-backdrop" type="button" tabIndex={-1}
          aria-label="Chiudi categorie" onClick={closeSidebar} />}
        <Sidebar open={sidebarOpen} tab={tab} vertical={vertical} counts={verticalCounts} viewCounts={viewCounts}
          onJump={jumpTo} onSelect={selectVertical} onClose={closeSidebar} />
        <div className="workspace">
          <Hero onOpen={setOpen} />
          <section className="controls" id="catalog" aria-label="Controlli catalogo" tabIndex={-1} ref={catalogControls}>
            <div className="filter-row">
              <div className="search-wrap">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                  <circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" />
                </svg>
                <input ref={search} type="search" className="search" placeholder="Cerca icone, brand, mappe…"
                  aria-label="Cerca" value={query} onChange={(event) => {
                    if (kitsView) select('all')
                    setQuery(event.target.value)
                  }} />
                <kbd>/</kbd>
              </div>
              {tab !== 'maps' && !kitsView && <button className="button filters-toggle" type="button" aria-expanded={filtersOpen}
                aria-controls="appearance-controls" onClick={() => setFiltersOpen(!filtersOpen)}>Filtri</button>}
              <nav className="tabs" aria-label="Sezioni catalogo">
                {tabs.map(([id, label]) => (
                  <button key={id} type="button" aria-current={tab === id ? 'page' : undefined} onClick={() => select(id)}>
                    {label}{id !== 'kits' && <> <span className="count">{counts[id]}</span></>}
                  </button>
                ))}
              </nav>
              {collection && <button className="button" type="button" onClick={clearCollection}>Rimuovi filtro raccolta</button>}
            </div>
            {tab !== 'maps' && !kitsView && <div className="control-row" id="appearance-controls" data-expanded={filtersOpen}>
              {([['size', 'Size', 16, 64, 1], ['stroke', 'Stroke', 1, 2.5, 0.25]] as const).map(([key, label, min, max, step]) => (
                <label className="ctrl-group" key={key}>
                  <span>{label}</span>
                  <input type="range" aria-label={label} min={min} max={max} step={step} value={appearance[key]}
                    onChange={(event) => setAppearance({ ...appearance, [key]: event.target.valueAsNumber })} />
                  <span>{appearance[key]}px</span>
                </label>
              ))}
              {!rasterOnly && <ColorPicker color={appearance.color} presets={palette} onPreviewColor={onPreviewColor} onCommitColor={commitColor} />}
              {!rasterOnly && (tab === 'all' || tab === 'brands') && <label className="ctrl-group brand-toggle">
                <input type="checkbox" checked={brandColor} onChange={(event) => setBrandColor(event.target.checked)} />
                Colori ufficiali
              </label>}
              <button className="button reset-appearance" type="button" aria-label="Reimposta anteprima"
                onClick={() => { syncCatalogColor(defaultAppearance.color); setAppearance(defaultAppearance) }}>↺</button>
            </div>}
          </section>
          <div className="catalog-content" id="results" data-tab={tab} tabIndex={-1} style={{
            '--preview-size': `${appearance.size}px`,
            '--preview-stroke': appearance.stroke,
          } as CSSProperties}>
            {showKits && <section aria-labelledby="kits-title">
              <div className="section-head">
                <h2 id="kits-title" tabIndex={-1}>Kits</h2>
              </div>
              <p className="kit-intro">Copia tutte le icone del kit o scaricale in un unico file SVG.</p>
              {brandCatalog ? <KitsStrip officialBrands={brandCatalog.official} onFeedback={feedback} /> : brandLoading}
            </section>}
            {!showKits && !showIcons && !showBrands && !showMaps && (
              <section className="empty">
                <h2>Nessun risultato</h2>
                <p>{query ? `Nessun asset corrisponde a “${query}”.` : 'Nessun asset corrisponde ai filtri attivi.'}</p>
                <div className="actions empty-actions">
                  <button className="button primary" type="button" onClick={() => { setQuery(''); setVertical(''); select('all', { clearCollection: true }) }}>Reimposta filtri</button>
                  <button className="button" type="button" aria-haspopup="dialog" onClick={() => setRequestName(query)}>Richiedi icona</button>
                </div>
              </section>
            )}
            {showIcons && <section aria-labelledby="icons-title">
              <div className="section-head">
                <h2 id="icons-title" tabIndex={-1}>Icone</h2><code>@italia-svg/icons</code><span className="meta">Originali, licenza MIT</span>
                <button className="button" type="button" aria-label="Scarica ZIP icone"
                  onClick={() => downloadZip(iconsShown, [], 'italia-svg-icone')}>Scarica ZIP</button>
              </div>
              <AssetGrid effects={effects} assets={iconsShown} getAppearance={getAppearance} featured={featured}
                selection={selection} onToggleSelection={toggleSelection}
                selected={open?.kind === 'icon' ? open.name : undefined} onOpen={setOpen} onFeedback={feedback} />
            </section>}
            {showBrands && <section aria-labelledby="brands-title">
              <div className="section-head">
                <h2 id="brands-title" tabIndex={-1}>Brand</h2><code>@italia-svg/brands</code>
                <button className="button" type="button" aria-label="Scarica ZIP brand" disabled={!brandCatalog}
                  onClick={() => downloadZip(brandsShown, [], 'italia-svg-brand')}>Scarica ZIP</button>
              </div>
              <p className="notice catalog-notice">
                I loghi sono marchi dei rispettivi titolari, non coperti dalla licenza MIT. Nessuna affiliazione o
                approvazione è implicita.
              </p>
              {brandCatalog ? <div className={brandColor ? 'official' : undefined}>
                <AssetGrid effects={effects} assets={brandsShown} getAppearance={getAppearance} selected={open?.kind === 'brand' ? open.name : undefined}
                  selection={selection} onToggleSelection={toggleSelection}
                  onOpen={setOpen} onFeedback={feedback} />
              </div> : brandLoading}
            </section>}
            {mapSection && <section aria-labelledby="maps-title" hidden={!showMaps}>
              <MapExplorer key={mapReset} visibleRegions={visibleRegions} matchingProvinces={visibleProvinces} matchingIslands={visibleIslands}
                onDownloadRegions={() => downloadZip([], visibleRegions, 'italia-svg-mappe')}
                area={area} onAreaChange={setArea}
                onClearSearch={() => { setQuery(''); focusSearch() }}
                onClearCollection={collection ? clearCollection : undefined}
                query={query} onFeedback={feedback} painting={painting} onPaintingChange={setPainting}
                selection={selection} onToggleSelection={toggleSelection}
                theme={theme} state={mapState} onStateChange={setMapState} />
            </section>}
          </div>
          <footer className="site-footer">
            <div><strong>Italia SVG</strong><span>Icone, brand e mappe italiane.</span></div>
            <div>
              <a href="./loghi-banche-italiane/">Loghi banche</a>
              <a href="./mappa-italia-regioni-svg/">Mappa regioni</a>
              <a href="./icone-pagopa-spid/">Icone PagoPA e SPID</a>
              <a href="./bandiera-italia-svg/">Bandiera italiana</a>
              <a href="./loghi-serie-a-svg/">Loghi Serie A</a>
              <a href="./loghi-moda-motori-italiani-svg/">Loghi di moda e motori</a>
              <a href="./icone-shadcn-italia/">Registry shadcn</a>
            </div>
            <div>
              <button className="button" type="button" aria-haspopup="dialog" onClick={() => setRequestName('')}>Richiedi icona</button>
              <a href={repository}>GitHub ↗</a><a href={`${repository}/blob/main/LICENSE`}>Licenza MIT ↗</a>
            </div>
          </footer>
        </div>
      </main>
      {selection.size > 0 && (
        <aside className="selection-bar" aria-label="Selezione per ZIP">
          <span className="count" aria-live="polite">{selection.size === 1 ? '1 selezionato' : `${selection.size} selezionati`}</span>
          <button className="button primary" type="button" onClick={() => downloadZip(
            [...iconAssets, ...brands].filter((asset) => selection.has(assetKey(asset))),
            regions.filter((region) => selection.has(regionKey(region))), 'italia-svg-selezione',
          )}>Scarica ZIP ({selection.size})</button>
          <button className="button" type="button" onClick={() => setSelection(new Set())}>Deseleziona</button>
        </aside>
      )}
      {requestName !== null
        ? <RequestModal initialName={requestName} toast={toast} onFeedback={feedback} onClose={() => { setRequestName(null); setToast(null) }} />
        : open ? <Inspector key={assetKey(open)} asset={open} appearance={appearance} official={brandColor} toast={toast}
          onFeedback={feedback} onClose={() => setOpen(null)} /> : <Toast feedback={toast} />}
    </div>
  )
}
