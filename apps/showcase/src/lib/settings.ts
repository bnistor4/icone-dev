export const themes = [['cream', 'Crema'], ['obsidian', 'Dark'], ['stone', 'Pietra']] as const
export type Theme = (typeof themes)[number][0]

export function readTheme(): Theme {
  try {
    const saved = localStorage.getItem('theme')
    if (saved === 'obsidian' || saved === 'dark') return 'obsidian'
    if (saved === 'stone') return 'stone'
  } catch {}
  return 'cream'
}

export function saveTheme(theme: Theme) {
  try {
    localStorage.setItem('theme', theme)
  } catch {}
}

export const fxSlots = [
  ['i', 'Hover icona', ['Stroke Draw-On', 'Pixel Dissolve', 'Boing Semantico', 'Duotone Split']],
  ['g', 'Griglia & Cursore', ['Spotlight Reticolare', 'Tessere Magnetiche', 'Scia Pixel', 'Onda Risonanza']],
  ['r', 'Ricerca & Filtro', ['FLIP Reflow', 'Cascata Pixel', 'Serranda', 'Pop Elastico']],
  ['c', 'Feedback Copia', ['Burst Pixel', 'Morph Check', 'Flash Cobalto', 'Timbro SVG']],
  ['h', 'Campo Icone Hero', ['Diagonale Pixel', 'Spirale Fibonacci', 'Orbita 3D Tilt', 'Pioggia Glifi']],
  ['m', 'Marquee Icone', ['Velocity Scroll', 'Doppio Nastro', 'Stepped Ticker', 'Statico / Pausa']],
] as const
type Slot = (typeof fxSlots)[number][0]
export const variants = ['a', 'b', 'c', 'd'] as const
type Variant = (typeof variants)[number]
export type Effects = Record<Slot, Variant>
export const defaultEffects: Effects = { i: 'a', g: 'a', r: 'a', c: 'a', h: 'a', m: 'a' }
const fxKey = 'italia-svg-fx-v1'
const parseVariant = (value: unknown) => variants.find((variant) => variant === value)

export function readEffects(): Effects {
  const effects = { ...defaultEffects }
  try {
    const saved = JSON.parse(localStorage.getItem(fxKey) ?? '{}')
    for (const [slot] of fxSlots) effects[slot] = parseVariant(saved?.[slot]) ?? effects[slot]
  } catch {}
  for (const pair of (new URLSearchParams(location.search).get('fx') ?? '').split(',')) {
    const slot = fxSlots.find(([key]) => key === pair[0])?.[0]
    const variant = pair.length === 2 ? parseVariant(pair[1]) : undefined
    if (slot && variant) effects[slot] = variant
  }
  return effects
}

export const effectsQuery = (effects: Effects) => fxSlots.map(([slot]) => slot + effects[slot]).join(',')

export function saveEffects(effects: Effects) {
  try {
    localStorage.setItem(fxKey, JSON.stringify(effects))
  } catch {}
  const url = new URL(location.href)
  url.searchParams.set('fx', effectsQuery(effects))
  history.replaceState(null, '', url)
}
