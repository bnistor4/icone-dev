export const themes = [['porcelain', 'Porcelain'], ['graphite', 'Graphite']] as const
export type Theme = (typeof themes)[number][0]

export function readTheme(): Theme {
  try {
    const saved = localStorage.getItem('theme')
    if (saved === 'graphite' || saved === 'obsidian' || saved === 'dark') return 'graphite'
  } catch {}
  return 'porcelain'
}

export function saveTheme(theme: Theme) {
  try {
    localStorage.setItem('theme', theme)
  } catch {}
}

export const fxSlots = [
  ['i', 'Tile Hover', ['Chroma Lift', 'Line-Draw', 'Wiggle', 'Chip Tag']],
  ['g', 'Cursor Field', ['AI Lamp', 'Spotlight', 'Magnetic', 'Dot Reveal']],
  ['r', 'Grid Reflow', ['FLIP Glide', 'Spring Pop', 'Blur Reveal', 'Hero Rise']],
  ['c', 'Copy Feedback', ['Scallop Toast', 'Particles', 'Check Draw', 'Ring Pulse']],
  ['m', 'Inspector Open', ['Spring Up', 'Blur In', 'Crisp Rise', 'Instant']],
  ['b', 'Canvas Surface', ['Clean', 'Dot Matrix', 'Micro Grid', 'Top Glow']],
] as const
type Slot = (typeof fxSlots)[number][0]
export const variants = ['a', 'b', 'c', 'd'] as const
type Variant = (typeof variants)[number]
export type Effects = Record<Slot, Variant>
export const defaultEffects: Effects = { i: 'a', g: 'b', r: 'd', c: 'b', m: 'a', b: 'b' }
const fxKey = 'italia-svg-fx-v2'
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
