import type { VectorAsset } from './assets'

export interface Appearance {
  size: number
  stroke: number
  color: string
}

export const defaultAppearance: Appearance = { size: 40, stroke: 2, color: '' }

export function assetSvg(asset: VectorAsset, appearance: Appearance) {
  let svg = asset.svg.replace(/<svg\b[^>]*>/, (root) => {
    for (const dimension of ['width', 'height']) {
      const attribute = new RegExp(`(\\s)${dimension}="[^"]*"`)
      const value = `${dimension}="${appearance.size}"`
      root = attribute.test(root) ? root.replace(attribute, `$1${value}`) : root.replace('<svg', `<svg ${value}`)
    }
    return root
  })
  if (asset.kind === 'icon' && appearance.stroke !== defaultAppearance.stroke) {
    svg = svg.replace(/stroke-width="[^"]*"/g, `stroke-width="${appearance.stroke}"`)
  }
  return appearance.color ? svg.replace(/="currentColor"/g, `="${appearance.color}"`) : svg
}

export function drawableSvg(asset: VectorAsset, appearance: Appearance) {
  const svg = assetSvg(asset, appearance)
  return asset.kind === 'icon'
    ? svg.replace(/<(path|circle|ellipse|line|polygon|polyline|rect)(?=\s)/g, '<$1 pathLength="100"')
    : svg
}
