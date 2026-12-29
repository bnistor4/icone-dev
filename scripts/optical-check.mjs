import { Resvg } from '@resvg/resvg-js'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

const gridSize = 24
const smallSize = 16
const largeSize = 48
const sizes = [smallSize, gridSize, largeSize]
const similarityLimit = 0.94
const inkAlpha = 32
const rasterOptions = { font: { loadSystemFonts: false } }

export function readIconSources(directory) {
  return readdirSync(directory)
    .filter((file) => file.endsWith('.svg'))
    .sort()
    .map((file) => ({ slug: file.slice(0, -4), svg: readFileSync(join(directory, file), 'utf8') }))
}

function measureOverflow(renderer) {
  const source = renderer.toString()
  const root = source.slice(0, source.indexOf('>'))
  const viewBox = root.match(/\bviewBox="([^"]+)"/)?.[1].split(/\s+/).map(Number)
  const [x, y, width, height] = viewBox ?? [0, 0, renderer.width, renderer.height]
  const size = 3 * largeSize
  const bounds = renderer.getBBox()
  // The approximate bounds locate the scan area; only rasterized ink counts as overflow.
  const left = Math.min(x - width, bounds?.x ?? x)
  const top = Math.min(y - height, bounds?.y ?? y)
  const right = Math.max(x + 2 * width, bounds ? bounds.x + bounds.width : x + width)
  const bottom = Math.max(y + 2 * height, bounds ? bounds.y + bounds.height : y + height)
  const expanded = [left, top, right - left, bottom - top].join(' ')
  const attributes = root.replace(/ (?:viewBox|width|height|preserveAspectRatio)="[^"]*"/g, '')
  const padded = `${attributes} viewBox="${expanded}" width="${size}" height="${size}" preserveAspectRatio="none"${source.slice(root.length)}`
  const { pixels } = new Resvg(padded, rasterOptions).render()

  const stepX = (right - left) / size
  const stepY = (bottom - top) / size
  let overflow = 0
  for (let row = 0; row < size; row++) {
    const pixelTop = top + row * stepY
    for (let col = 0; col < size; col++) {
      if (pixels[(row * size + col) * 4 + 3] < inkAlpha) continue
      const pixelLeft = left + col * stepX
      if (pixelLeft + stepX <= x) overflow = Math.max(overflow, (x - pixelLeft) / width)
      if (pixelLeft >= x + width) overflow = Math.max(overflow, (pixelLeft + stepX - x - width) / width)
      if (pixelTop + stepY <= y) overflow = Math.max(overflow, (y - pixelTop) / height)
      if (pixelTop >= y + height) overflow = Math.max(overflow, (pixelTop + stepY - y - height) / height)
    }
  }
  return Math.round(overflow * gridSize * 1000) / 1000
}

function rasterize(svg) {
  const source = svg.replace(/\bcurrentColor\b/gi, '#000000')
  const masks = new Map()
  let overflow = 0
  for (const size of sizes) {
    const renderer = new Resvg(source, {
      ...rasterOptions,
      fitTo: { mode: 'width', value: size },
    })
    const { width, height, pixels } = renderer.render()
    if (width !== size || height !== size || renderer.width !== renderer.height) {
      throw new Error('Expected a square SVG viewport')
    }
    if (size === gridSize) overflow = measureOverflow(renderer)
    const mask = new Uint8Array(size * size)
    for (let i = 0; i < mask.length; i++) mask[i] = pixels[i * 4 + 3]
    masks.set(size, mask)
  }
  if (!masks.get(largeSize).some((alpha) => alpha > 0) && !overflow) {
    throw new Error('SVG has no visible ink')
  }
  return { masks, overflow }
}

function edgePixels(mask, size) {
  let count = 0
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if ((x === 0 || y === 0 || x === size - 1 || y === size - 1) && mask[y * size + x] >= inkAlpha) count++
    }
  }
  return count
}

function solidBlocks(mask, size) {
  let count = 0
  for (let y = 0; y <= size - 3; y++) {
    for (let x = 0; x <= size - 3; x++) {
      let solid = true
      for (let dy = 0; dy < 3 && solid; dy++) {
        for (let dx = 0; dx < 3 && solid; dx++) solid = mask[(y + dy) * size + x + dx] >= 224
      }
      if (solid) count++
    }
  }
  return count
}

function collapsedCounters(large, small) {
  const scale = largeSize / smallSize
  const visited = new Uint8Array(large.length)
  let count = 0

  // An enclosed clear region of at least one 16px pixel in area should retain some negative space.
  for (let i = 0; i < large.length; i++) {
    if (visited[i] || large[i] > 31) continue
    const region = [i]
    visited[i] = 1
    let enclosed = true
    let collapsed = true
    for (const index of region) {
      const x = index % largeSize
      const y = Math.floor(index / largeSize)
      if (small[Math.floor(y / scale) * smallSize + Math.floor(x / scale)] < 128) collapsed = false
      if (x === 0 || y === 0 || x === largeSize - 1 || y === largeSize - 1) enclosed = false
      for (const [nx, ny] of [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]]) {
        if (nx < 0 || ny < 0 || nx >= largeSize || ny >= largeSize) continue
        const neighbor = ny * largeSize + nx
        if (visited[neighbor] || large[neighbor] > 31) continue
        visited[neighbor] = 1
        region.push(neighbor)
      }
    }
    if (enclosed && collapsed && region.length >= scale ** 2) count++
  }
  return count
}

function squaredNorm(mask) {
  let norm = 0
  for (const alpha of mask) norm += alpha * alpha
  return norm
}

function cosine(left, right, leftNorm, rightNorm) {
  if (!leftNorm || !rightNorm) return 0
  let dot = 0
  for (let i = 0; i < left.length; i++) dot += left[i] * right[i]
  return Math.min(1, dot / Math.sqrt(leftNorm * rightNorm))
}

export function checkIcons(sources) {
  if (!sources.length) throw new Error('No SVG icons found')
  const findings = []
  const rendered = []
  const add = (check, slugs, metric, value, detail) =>
    findings.push({ check, slugs, metric, value, detail })

  for (const { slug, svg } of [...sources].sort((a, b) => a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0)) {
    let raster
    try {
      raster = rasterize(svg)
    } catch (error) {
      throw new Error(`${slug}: ${error.message}`, { cause: error })
    }
    const { masks, overflow } = raster
    for (const size of [gridSize, largeSize]) {
      const edge = edgePixels(masks.get(size), size)
      if (edge) add('grid', [slug], `edge${size}`, edge, `ink reaches the outer pixel ring at ${size}px`)
    }
    if (overflow) {
      add('grid', [slug], 'overflow', overflow, 'ink extends outside the 24×24 viewport (grid units)')
    }

    const small = masks.get(smallSize)
    const medium = masks.get(gridSize)
    const blocks = solidBlocks(small, smallSize)
    if (blocks) add('clogging', [slug], 'solidBlocks', blocks, 'near-opaque 3×3 blocks at 16px')
    const counters = collapsedCounters(masks.get(largeSize), small)
    if (counters) add('clogging', [slug], 'collapsedCounters', counters, 'enclosed gaps at 48px are lost at 16px')
    rendered.push({ slug, small, medium, smallNorm: squaredNorm(small), mediumNorm: squaredNorm(medium) })
  }

  for (let i = 0; i < rendered.length; i++) {
    const a = rendered[i]
    for (let j = i + 1; j < rendered.length; j++) {
      const b = rendered[j]
      const similarities = [
        [smallSize, cosine(a.small, b.small, a.smallNorm, b.smallNorm)],
        [gridSize, cosine(a.medium, b.medium, a.mediumNorm, b.mediumNorm)],
      ]
      for (const [size, similarity] of similarities) {
        if (similarity < similarityLimit) continue
        add('similarity', [a.slug, b.slug], `cosine${size}`, Math.round(similarity * 10000) / 10000,
          `alpha cosine at ${size}px (limit: ${similarityLimit})`)
      }
    }
  }
  return findings
}

function findingKey({ check, slugs, metric }) {
  return JSON.stringify([check, slugs, metric])
}

export function withoutBaseline(findings, baseline) {
  const existing = new Map(baseline.map((entry) => [findingKey(entry), entry.value]))
  return findings.filter((finding) => finding.value > (existing.get(findingKey(finding)) ?? 0))
}
