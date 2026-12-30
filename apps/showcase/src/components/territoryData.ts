import { regions, type Region } from '@italia-svg/maps'
import { loadMunicipalities, type Municipality, type RegionMunicipalities } from '@italia-svg/maps/municipalities'
import { loadProvinces, type Province, type ProvinceMap } from '@italia-svg/maps/provinces'
import { useEffect, useState } from 'react'
import { municipalityPlacements, provincePlacements, type Placement } from './territoryPlacements'

export const levels = [['regions', 'Regioni'], ['provinces', 'Province'], ['municipalities', 'Comuni']] as const
export type Level = (typeof levels)[number][0]
export type Box = readonly [x: number, y: number, width: number, height: number]
export type Viewport = { x: number; y: number; zoom: number }
export type MapView = { level: Level; selected: string | null; viewport: Viewport }
export const italyBox: Box = [0, 0, 600, 780]
export const fullItaly: Viewport = { x: 0, y: 0, zoom: 1 }
export const initialView: MapView = { level: 'regions', selected: null, viewport: fullItaly }
export const toBox = (value: string) => value.split(' ').map(Number) as unknown as Box

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(value, max))
export function boundedViewport(x: number, y: number, zoom: number): Viewport {
  return { x: clamp(x, 0, italyBox[2] * (1 - 1 / zoom)), y: clamp(y, 0, italyBox[3] * (1 - 1 / zoom)), zoom }
}

export function zoomViewport(view: Viewport, factor: number, from: readonly number[], to = from): Viewport {
  const zoom = clamp(view.zoom * factor, 1, 24)
  return boundedViewport(view.x + from[0] / view.zoom - to[0] / zoom, view.y + from[1] / view.zoom - to[1] / zoom, zoom)
}

export function frameTerritory([x, y, width, height]: Box): Viewport {
  const zoom = clamp(Math.min(italyBox[2] / width, italyBox[3] / height) * .72, 1, 24)
  return boundedViewport(x + (width - italyBox[2] / zoom) / 2, y + (height - italyBox[3] / zoom) / 2, zoom)
}

const apply = ([x, y, scale]: Placement, box: Box): Box =>
  [x + box[0] * scale, y + box[1] * scale, box[2] * scale, box[3] * scale]
export const svgTransform = ([x, y, scale]: Placement) => `translate(${x} ${y}) scale(${scale})`

export type ProvinceLayer = { province: Province; box: Box; municipalities: readonly Municipality[]; transform?: Placement }
export type RegionLayer = { region: Region; transform: Placement; provinces: readonly ProvinceLayer[] }
export type Territory =
  | { level: 'regions'; region: Region; box: Box }
  | { level: 'provinces'; region: Region; province: Province; box: Box }
  | { level: 'municipalities'; region: Region; province: Province; municipality: Municipality; box: Box }

function makeLayer(region: Region, map: ProvinceMap, data?: RegionMunicipalities): RegionLayer {
  const transform = provincePlacements[region.istatCode]
  return { region, transform, provinces: map.provinces.map((province) => {
    const box = apply(transform, toBox(province.viewBox))
    const chunk = data?.provinces[province.istatCode]
    return {
      province, box, municipalities: chunk?.municipalities ?? [],
      transform: chunk && municipalityPlacements[province.istatCode],
    }
  }) }
}

export const regionTerritories: readonly Territory[] = regions.map((region) => ({ level: 'regions', region, box: toBox(region.viewBox) }))
export function layerTerritories(layer: RegionLayer, level: 'provinces' | 'municipalities'): Territory[] {
  const { region, transform } = layer
  if (level === 'provinces') return layer.provinces.map(({ province, box }) => ({ level, region, province, box }))
  return layer.provinces.flatMap(({ province, municipalities, transform: local }) => local
    ? municipalities.map((municipality) => ({ level, region, province, municipality, box: apply(transform, apply(local, toBox(municipality.viewBox))) }))
    : [])
}

export const territoryShape = (territory: Territory) => territory.level === 'regions' ? territory.region
  : territory.level === 'provinces' ? territory.province : territory.municipality

function cachedLoader<T>(load: (code: string) => Promise<T | undefined>) {
  const cache = new Map<string, Promise<T>>()
  return (code: string) => {
    const cached = cache.get(code)
    if (cached) return cached
    const promise = load(code).then((result) => {
      if (!result) throw new Error(`Geometria mancante: ${code}`)
      return result
    }).catch((error: unknown) => {
      cache.delete(code)
      throw error
    })
    cache.set(code, promise)
    return promise
  }
}
const provinceMap = cachedLoader((code) => loadProvinces(code))
const municipalityMap = cachedLoader((code) => loadMunicipalities(code))

type Layers = Readonly<Record<string, RegionLayer>>
type LoadState = { layers: Layers; failed: readonly string[] }
const empty: LoadState = { layers: {}, failed: [] }
export function useTerritoryLayers(level: Level) {
  const [provinces, setProvinces] = useState<LoadState>(empty)
  const [municipalities, setMunicipalities] = useState<LoadState>(empty)
  const [attempt, setAttempt] = useState(0)
  const current = level === 'provinces' ? provinces : level === 'municipalities' ? municipalities : empty
  useEffect(() => {
    if (level === 'regions') return
    let active = true
    const setter = level === 'provinces' ? setProvinces : setMunicipalities
    setter((old) => old.failed.length ? { ...old, failed: [] } : old)
    for (const region of regions) {
      const code = region.istatCode
      void Promise.all([provinceMap(code), level === 'municipalities' ? municipalityMap(code) : undefined])
        .then(([map, data]) => {
          if (!active) return
          setter((old) => old.layers[code] ? old : { ...old, layers: { ...old.layers, [code]: makeLayer(region, map, data) } })
        }, () => {
          if (active) setter((old) => ({ ...old, failed: [...old.failed, code] }))
        })
    }
    return () => { active = false }
  }, [level, attempt])
  return {
    ...current,
    loading: level !== 'regions' && Object.keys(current.layers).length + current.failed.length < regions.length,
    retry: () => setAttempt((n) => n + 1),
  }
}
