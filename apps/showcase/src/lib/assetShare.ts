import type { Appearance } from './appearance'
import type { Asset } from './assets'

const prefix = '#asset?'

export function encodeAssetHash({ kind, name }: Pick<Asset, 'kind' | 'name'>, { size, stroke, color }: Appearance, official = true) {
  const params = new URLSearchParams({ kind, name, size: String(size), stroke: String(stroke), color })
  if (kind === 'brand' && !official) params.set('official', '0')
  return prefix + params
}

export function decodeAssetHash(hash: string) {
  if (!hash.startsWith(prefix)) return null
  const params = new URLSearchParams(hash.slice(prefix.length))
  const kind = params.get('kind')
  const name = params.get('name')
  const size = params.get('size') ?? ''
  const stroke = params.get('stroke') ?? ''
  const color = params.get('color') ?? ''
  const official = params.get('official')
  if ((kind !== 'icon' && kind !== 'brand') || !name || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(name)
    || !/^\d+$/.test(size) || Number(size) < 16 || Number(size) > 64
    || !/^\d+(?:\.\d+)?$/.test(stroke) || Number(stroke) < 1 || Number(stroke) > 2.5
    || (color !== '' && !/^#[0-9a-f]{6}$/i.test(color))
    || (official !== null && (kind !== 'brand' || official !== '0'))) return null
  return { kind, name, appearance: { size: Number(size), stroke: Number(stroke), color }, official: official !== '0' }
}
