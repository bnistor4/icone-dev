import { italySvg, regions } from '@italia-svg/maps'
import { downloadBlob, svgBlob } from './download'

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

export function paintPoster({ title, fills, legend }: MapState) {
  const width = 720
  const safeFills = Object.fromEntries(regions.flatMap(({ id }) => isColor(fills[id]) ? [[id, fills[id]]] : []))
  const colors = usedColors(safeFills)
  const height = 686 + Math.ceil(colors.length / 2) * 28
  const safeTitle = cleanText(title, titleLimit).trim() || 'La mia mappa d’Italia'
  const headingSize = 34
  const headingWidth = width - 72
  const estimatedWidth = Array.from(safeTitle).reduce((total, char) =>
    total + (/^[\x20-\x7e]$/.test(char) ? headingSize : headingSize * 1.25), 0)
  const fitHeading = estimatedWidth > headingWidth ? ` textLength="${headingWidth}" lengthAdjust="spacingAndGlyphs"` : ''
  const map = italySvg({ fill: '#dee2ed', stroke: '#ffffff', fills: safeFills })
    .replace('<svg ', '<svg x="36" y="80" width="648" height="536" ')
  const rows = colors.map((color, index) => {
    const x = index % 2 ? 376 : 36
    const y = 624 + Math.floor(index / 2) * 28
    const label = cleanText(legend[color] ?? '', labelLimit).trim() || color
    return `<rect x="${x}" y="${y}" width="16" height="16" rx="2" fill="${color}" stroke="#9aa4b8"/>`
      + `<text x="${x + 24}" y="${y + 13}" font-size="${Math.min(14, 280 / label.length)}">${escapeXml(label)}</text>`
  }).join('')
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img">
  <title>${escapeXml(safeTitle)}</title>
  <rect width="100%" height="100%" fill="#faf8f3"/>
  <g font-family="system-ui, sans-serif" fill="#17233b">
    <text x="360" y="54" text-anchor="middle" font-size="${headingSize}" font-weight="700"${fitHeading}>${escapeXml(safeTitle)}</text>
    ${map}
    ${rows}
    <path d="M36 ${height - 48}h648" stroke="#d5dbe6"/>
    <g font-size="12" fill="#53617a">
      <a href="https://github.com/bnistor4/italia-svg"><text x="36" y="${height - 26}">italia-svg</text></a>
      <a href="https://creativecommons.org/licenses/by/4.0/"><text x="684" y="${height - 26}" text-anchor="end">Confini: ISTAT / openpolis · CC BY 4.0</text></a>
    </g>
  </g>
</svg>`
  return { svg, width, height }
}

export async function downloadPaintPng(state: MapState) {
  const { svg, width, height } = paintPoster(state)
  const url = URL.createObjectURL(svgBlob(svg))
  try {
    const picture = new Image()
    await new Promise<void>((resolve, reject) => {
      picture.onload = () => resolve()
      picture.onerror = () => reject(new Error('Unable to render SVG'))
      picture.src = url
    })
    const canvas = document.createElement('canvas')
    canvas.width = width * 2
    canvas.height = height * 2
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('Canvas unavailable')
    ctx.drawImage(picture, 0, 0, canvas.width, canvas.height)
    const png = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error('Unable to create PNG')), 'image/png')
    })
    downloadBlob(png, 'mappa-italia.png')
  } finally {
    URL.revokeObjectURL(url)
  }
}
