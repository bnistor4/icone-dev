import { islandData } from './island-data.js'
import { islandAttribution, smallIslandAttribution } from './island-source.js'
import { normalizeMapKey } from './map-key.js'
import { renderMapSvg, type MapVariantOptions } from './render.js'

export { islandLicense, islandSource } from './island-source.js'

export interface IslandMetadata {
  readonly id: string
  readonly slug: string
  readonly name: string
  readonly regionCode: string
  /** Province of the main landmass */
  readonly provinceCode: string
  /** All province codes represented in the map */
  readonly provinceCodes: readonly string[]
  readonly kind: 'island' | 'archipelago'
  readonly aliases: readonly string[]
}

interface Geometry {
  readonly viewBox: string
  readonly path: string
}

export interface Island extends IslandMetadata, Geometry {
  readonly small: Geometry
}

export const islands: readonly Island[] = islandData
export const islandMetadata: readonly IslandMetadata[] = islands.map(
  ({ id, slug, name, regionCode, provinceCode, provinceCodes, kind, aliases }) => ({
    id, slug, name, regionCode, provinceCode, provinceCodes, kind, aliases,
  }),
)

/** Looks an island up by ID, slug, name, then aliases. */
export function getIsland(key: string): Island | undefined {
  const normalized = normalizeMapKey(key)
  if (!normalized) return undefined
  const matches = (value: string) => normalizeMapKey(value) === normalized
  return islands.find((island) => [island.id, island.slug, island.name].some(matches))
    ?? islands.find((island) => island.aliases.some(matches))
}

/** Static SVG of a single island or archipelago. */
export function islandSvg(island: Island, options: MapVariantOptions = {}): string {
  const small = options.variant === 'small'
  const { viewBox, path } = small ? island.small : island
  return renderMapSvg(
    viewBox, island.name, [{ ...island, path }], options, small,
    small ? smallIslandAttribution : islandAttribution,
  )
}
