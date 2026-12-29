import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { checkIcons, withoutBaseline } from '../scripts/optical-check.mjs'

const icon = (slug: string, content: string) => ({
  slug,
  svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none">${content}</svg>`,
})
const circle = '<circle cx="12" cy="12" r="6" stroke="currentColor" stroke-width="2"/>'

describe('icon optical check', () => {
  it('accepts a clean outline icon', () => {
    expect(checkIcons([icon('clean', circle)])).toEqual([])
  })

  it('flags clipped ink and actual overflow outside the optical grid', () => {
    const findings = checkIcons([icon('clipped', '<path d="M0 4V20" stroke="currentColor" stroke-width="2"/>')])
    expect(findings).toEqual(expect.arrayContaining([
      expect.objectContaining({ check: 'grid', slugs: ['clipped'], metric: 'edge24' }),
      expect.objectContaining({ check: 'grid', slugs: ['clipped'], metric: 'edge48' }),
      expect.objectContaining({ check: 'grid', slugs: ['clipped'], metric: 'overflow', value: 1 }),
    ]))
  })

  it('accepts an in-bounds Bézier with an out-of-bounds control point', () => {
    const curve = '<path d="M8 4Q-3 12 8 20" stroke="currentColor" stroke-width="2"/>'
    expect(checkIcons([icon('curve', curve)])).toEqual([])
  })

  it('measures overflow against the viewBox, not the declared dimensions', () => {
    const line = '<path d="M20 4V20" stroke="currentColor" stroke-width="2"/>'
    const source = icon('smaller-viewport', line)
    source.svg = source.svg.replace('<svg ', '<svg width="16" height="16" ')
    expect(checkIcons([source])).toEqual([])
  })

  it('flags ink entirely outside a shifted viewBox', () => {
    const source = icon('outside', '<path d="M0 4V20" stroke="currentColor" stroke-width="2"/>')
    source.svg = source.svg.replace('viewBox="0 0 24 24"', 'viewBox="2 2 24 24"')
    expect(checkIcons([source])).toEqual([
      expect.objectContaining({ check: 'grid', slugs: ['outside'], metric: 'overflow', value: 3 }),
    ])
  })

  it('flags a detached stroke far outside the viewBox alongside in-bounds ink', () => {
    const strokes = '<path d="M12 4V20 M100 4V20" stroke="currentColor" stroke-width="2"/>'
    const findings = checkIcons([icon('distant-stroke', strokes)])
    expect(findings).toEqual([
      expect.objectContaining({ check: 'grid', slugs: ['distant-stroke'], metric: 'overflow', value: expect.any(Number) }),
    ])
    expect(findings[0].value).toBeGreaterThan(0)
  })

  it('flags dense strokes forming a solid block at 16px', () => {
    const dense = '<path d="M6 5.5H18 M6 7H18 M6 8.5H18 M6 10H18 M6 11.5H18" stroke="currentColor" stroke-width="2"/>'
    expect(checkIcons([icon('dense', dense)])).toContainEqual(
      expect.objectContaining({ check: 'clogging', slugs: ['dense'], metric: 'solidBlocks' }),
    )
  })

  it('flags a counter visible at 48px that disappears at 16px', () => {
    const counter = '<path d="M6 6H18V18H6Z M10.625 12L12 10.625L13.375 12L12 13.375Z" fill="currentColor" fill-rule="evenodd"/>'
    expect(checkIcons([icon('counter', counter)])).toContainEqual(
      expect.objectContaining({ check: 'clogging', slugs: ['counter'], metric: 'collapsedCounters', value: 1 }),
    )
  })

  it('flags near-duplicates at 16 and 24px but not a different glyph', () => {
    const near = circle.replace('r="6"', 'r="6.1"')
    const line = '<path d="M5 12H19" stroke="currentColor" stroke-width="2"/>'
    expect(checkIcons([icon('near', near), icon('different', line), icon('clean', circle)])).toEqual([
      expect.objectContaining({ check: 'similarity', slugs: ['clean', 'near'], metric: 'cosine16' }),
      expect.objectContaining({ check: 'similarity', slugs: ['clean', 'near'], metric: 'cosine24' }),
    ])
  })

  it('does not baseline unrelated findings or regressions in accepted metrics', () => {
    const [finding] = checkIcons([icon('clipped', '<path d="M0 4V20" stroke="currentColor" stroke-width="2"/>')])
    const worsened = { ...finding, value: finding.value + 1 }
    const newSlug = { ...finding, slugs: ['another'] }
    expect(withoutBaseline([finding, worsened, newSlug], [finding])).toEqual([worsened, newSlug])
  })

  it('reports empty input and a malformed or blank icon instead of skipping them', () => {
    expect(() => checkIcons([])).toThrow('No SVG icons found')
    expect(() => checkIcons([{ slug: 'broken', svg: '<svg' }])).toThrow('broken:')
    expect(() => checkIcons([icon('empty', '')])).toThrow('empty: SVG has no visible ink')
  })

  it('passes the full package against the current baseline', () => {
    const script = fileURLToPath(new URL('../scripts/check-icons-optical.mjs', import.meta.url))
    expect(execFileSync(process.execPath, [script], { encoding: 'utf8' }))
      .toMatch(/Optical check passed: \d+ icons at 16\/24\/48px/)
  })
})
