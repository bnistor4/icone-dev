import { italySvg, regions, viewBox } from '@italia-svg/maps'
import lightLockup from '../../public/brand/icone-dev-lockup-orizzontale-colore.svg?raw'
import darkLockup from '../../public/brand/icone-dev-lockup-orizzontale-dark.svg?raw'
import { downloadSvgPng } from './download'
import geistMonoLicense from './poster-fonts/GeistMono-OFL.txt?raw'
import geistMonoUrl from './poster-fonts/GeistMono-Latin.woff2?inline'
import manropeLicense from './poster-fonts/Manrope-OFL.txt?raw'
import manropeUrl from './poster-fonts/Manrope.woff2?inline'

export interface MapState {
  title: string
  fills: Record<string, string>
  legend: Record<string, string>
}

export const blankMap: MapState = { title: '', fills: {}, legend: {} }
export const mapHashPrefix = '#maps?s='
export const titleLimit = 80
export const labelLimit = 36

const isObject = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value)
const isColor = (value: unknown): value is string => typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value)
const cleanText = (text: string, limit: number) =>
  text.slice(0, limit).replace(/[\u0000-\u001f\ud800-\udfff\ufffe\uffff]/gu, ' ')

export const usedColors = (fills: MapState['fills']) => [...new Set(Object.values(fills))]

export function encodeMapHash({ title, fills, legend }: MapState): string {
  const data = JSON.stringify({ title, fills, legend: Object.fromEntries(
    usedColors(fills).filter((color) => legend[color]).map((color) => [color, legend[color]]),
  ) })
  const bytes = new TextEncoder().encode(data)
  const payload = btoa(Array.from(bytes, (byte) => String.fromCharCode(byte)).join(''))
    .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
  return mapHashPrefix + payload
}

export function decodeMapHash(hash: string): MapState | null {
  if (!hash.startsWith(mapHashPrefix)) return null
  const payload = hash.slice(mapHashPrefix.length)
  if (payload.length > 12000 || !/^[a-z0-9_-]+$/i.test(payload)) return null
  try {
    const binary = atob(payload.replace(/-/g, '+').replace(/_/g, '/'))
    const data: unknown = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(
      Uint8Array.from(binary, (char) => char.charCodeAt(0)),
    ))
    if (!isObject(data) || typeof data.title !== 'string' || !isObject(data.fills) || !isObject(data.legend)) return null
    const { fills: inputFills, legend: inputLegend } = data
    const fills = Object.fromEntries(regions.flatMap(({ id }) => {
      const color = inputFills[id]
      return isColor(color) ? [[id, color.toLowerCase()]] : []
    }))
    const labels = new Set(usedColors(fills))
    const legend = Object.fromEntries(Object.entries(inputLegend).flatMap(([color, label]) =>
      labels.has(color.toLowerCase()) && typeof label === 'string' ? [[color.toLowerCase(), cleanText(label, labelLimit)]] : [],
    ))
    return { title: cleanText(data.title, titleLimit), fills, legend }
  } catch {
    return null
  }
}

const escapeXml = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

type PosterTheme = 'light' | 'dark'

const posterPalettes = {
  light: { bg: '#f4f4fa', ink: '#1b1b1c', muted: '#575759', divider: '#dfdfe3', land: '#dfdfe3', outline: '#cacacd' },
  dark: { bg: '#0e0e0f', ink: '#f4f4fa', muted: '#9b9b9e', divider: '#2d2d2e', land: '#373738', outline: '#7b7b7d' },
}
const manrope = 'Poster Manrope'
const geistMono = 'Poster Geist Mono'
const sans = `"${manrope}", sans-serif`
const mono = `"${geistMono}", monospace`
const fontSource = (url: string) => `url("${url}") format("woff2")`
const fontCss = `
  @font-face { font-family: "${manrope}"; src: ${fontSource(manropeUrl)}; font-weight: 400 800; }
  @font-face { font-family: "${geistMono}"; src: ${fontSource(geistMonoUrl)}; font-weight: 400; }
`
const fontLicenses = escapeXml(`${manropeLicense.trim()}\n\n${geistMonoLicense.trim()}`)
let posterManrope: Promise<void> | undefined
let hasPosterManrope = false

function loadPosterManrope() {
  if (typeof FontFace === 'undefined' || typeof document === 'undefined' || !document.fonts) return
  return posterManrope ??= new FontFace(manrope, fontSource(manropeUrl), { weight: '400 800' }).load()
    .then((font) => {
      document.fonts.add(font)
      hasPosterManrope = true
    })
    .catch(() => {})
}

const graphemes = typeof Intl !== 'undefined' && 'Segmenter' in Intl
  ? new Intl.Segmenter(undefined, { granularity: 'grapheme' }) : null
const letters = (text: string) => graphemes
  ? Array.from(graphemes.segment(text), ({ segment }) => segment) : Array.from(text)

function textMeasure(context: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D | null, size: number, weight: number) {
  return (text: string) => {
    if (context) {
      context.font = `${weight} ${size}px ${sans}`
      return context.measureText(text).width
    }
    return letters(text).reduce((width, letter) => width + size * (
      /^[ ilI.,'’!:;]$/u.test(letter) ? 0.35 : /^[MW@]$/u.test(letter) ? 1 : /^[\x20-\x7e]$/u.test(letter) ? 0.67 : 1.1
    ), 0)
  }
}

function wrapWords(text: string, width: number, measure: (text: string) => number) {
  const lines: string[] = []
  let line = ''
  for (const word of text.split(/\s+/u)) {
    const next = line ? `${line} ${word}` : word
    if (measure(next) <= width) {
      line = next
      continue
    }
    if (line) lines.push(line)
    line = ''
    for (const letter of letters(word)) {
      if (line && measure(line + letter) > width) {
        lines.push(line)
        line = ''
      }
      line += letter
    }
  }
  if (line) lines.push(line)
  return lines
}

const textLines = (lines: string[], x: number, y: number, leading: number) => lines
  .map((line, index) => `<tspan x="${x}" y="${y + index * leading}">${escapeXml(line)}</tspan>`).join('')

export function paintPoster({ title, fills, legend }: MapState, theme: PosterTheme = 'light') {
  const { bg, ink, muted, divider, land, outline } = posterPalettes[theme]
  const context = hasPosterManrope
    ? (typeof OffscreenCanvas === 'undefined' ? document.createElement('canvas') : new OffscreenCanvas(1, 1)).getContext('2d')
    : null
  const width = 672
  const margin = 32
  const contentWidth = width - margin * 2
  const titleWidthWithFallback = contentWidth * 0.88
  const safeFills = Object.fromEntries(regions.flatMap(({ id }) => isColor(fills[id]) ? [[id, fills[id]]] : []))
  const colors = usedColors(safeFills)
  const safeTitle = cleanText(title, titleLimit).trim() || 'La mia mappa d’Italia'
  let headingSize = 28
  let titleLines = wrapWords(safeTitle, titleWidthWithFallback, textMeasure(context, headingSize, 800))
  if (titleLines.length === 3) {
    const smallerHeading = textMeasure(context, headingSize - 2, 800)
    const compactLines = wrapWords(safeTitle, titleWidthWithFallback, smallerHeading)
    if (compactLines.length === 2) {
      headingSize -= 2
      titleLines = compactLines
    }
  }
  while (titleLines.length > 3 && headingSize > 20) {
    headingSize -= 2
    titleLines = wrapWords(safeTitle, titleWidthWithFallback, textMeasure(context, headingSize, 800))
  }
  const titleY = margin + headingSize
  const titleLeading = Math.ceil(headingSize * 1.25)
  const mapY = titleY + (titleLines.length - 1) * titleLeading + 24
  const mapWidth = 468
  const [, , geographicWidth, geographicHeight] = viewBox.split(' ').map(Number)
  const mapHeight = mapWidth * geographicHeight / geographicWidth
  const map = italySvg({ fill: land, stroke: bg, fills: safeFills })
    .replace('<svg ', `<svg x="${(width - mapWidth) / 2}" y="${mapY}" width="${mapWidth}" height="${mapHeight}" `)
    .replace('stroke-width="0.35"', 'stroke-width="0.9"')

  const legendSize = 14
  const legendLeading = 19
  const columnGap = 24
  const columnWidth = (contentWidth - columnGap) / 2
  const measureLabel = textMeasure(context, legendSize, 400)
  const entries = colors.map((color) => {
    const label = cleanText(legend[color] ?? '', labelLimit).trim() || color
    return { color, lines: wrapWords(label, columnWidth - 24, measureLabel) }
  })
  const rows = []
  let legendY = Math.ceil(mapY + mapHeight) + (entries.length ? 24 : 0)
  for (let i = 0; i < entries.length; i += 2) {
    const row = entries.slice(i, i + 2)
    rows.push(row.map(({ color, lines }, column) => {
      const x = margin + column * (columnWidth + columnGap)
      return `<rect x="${x + 0.5}" y="${legendY + 1.5}" width="15" height="15" rx="4" fill="${color}" stroke="${outline}"/>`
        + `<text font-size="${legendSize}">${textLines(lines, x + 24, legendY + 14, legendLeading)}</text>`
    }).join(''))
    legendY += Math.max(...row.map(({ lines }) => lines.length)) * legendLeading + 8
  }
  const dividerY = legendY + (entries.length ? 12 : 24)
  const height = dividerY + 50
  const lockup = (theme === 'dark' ? darkLockup : lightLockup)
    .trim().replace('<svg ', `<svg x="${margin}" y="${dividerY + 16}" width="86" height="18" `)
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img">
  <title>${escapeXml(safeTitle)}</title>
  <metadata>${fontLicenses}</metadata>
  <defs><style>${fontCss}</style></defs>
  <rect width="100%" height="100%" fill="${bg}"/>
  <g font-family='${sans}' fill="${ink}">
    <text text-anchor="middle" font-size="${headingSize}" font-weight="800">${textLines(titleLines, width / 2, titleY, titleLeading)}</text>
    ${map}
    ${rows.join('\n    ')}
    <path d="M${margin} ${dividerY + 0.5}h${contentWidth}" stroke="${divider}"/>
    <g font-family='${mono}' font-size="12" fill="${muted}">
      <a href="https://icone.dev" aria-label="icone.dev">${lockup}</a>
      <a href="https://creativecommons.org/licenses/by/4.0/"><text x="${width - margin}" y="${dividerY + 28}" text-anchor="end">Confini: ISTAT / openpolis · CC BY 4.0</text></a>
    </g>
  </g>
</svg>`
  return { svg, width, height }
}

export async function preparePaintPoster(state: MapState, theme?: PosterTheme) {
  await loadPosterManrope()
  return paintPoster(state, theme)
}

export async function downloadPaintPng(state: MapState, theme?: PosterTheme) {
  const { svg, width, height } = await preparePaintPoster(state, theme)
  return downloadSvgPng(svg, width * 2, height * 2, 'mappa-italia.png')
}
