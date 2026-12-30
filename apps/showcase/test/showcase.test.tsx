// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, onTestFinished, vi } from 'vitest'
import { App } from '../src/App'
import { ColorPicker } from '../src/components/ColorPicker'
import { blankMap, paintPoster } from '../src/lib/mapShare'

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

const trigger = () => screen.getByRole('button', { name: 'Colore personalizzato' })
const panel = () => screen.getByRole('dialog', { name: 'Selettore colore' })
const hexField = () => screen.getByRole<HTMLInputElement>('textbox', { name: 'Colore HEX' })
const cssColor = (hex: string) => {
  const sample = document.createElement('span')
  sample.style.color = hex
  return sample.style.color
}
const renderColorCatalog = () => {
  const url = location.href
  const { state } = history
  history.replaceState(state, '', '#icons?assets=icon:acquedotto')
  onTestFinished(() => history.replaceState(state, '', url))
  return render(<App />)
}

describe('Painted map posters', () => {
  it('wraps and exports titles without Intl.Segmenter', async () => {
    vi.resetModules()
    vi.stubGlobal('Intl', new Proxy(Intl, {
      has: (target, property) => property !== 'Segmenter' && Reflect.has(target, property),
    }))
    const { blankMap, paintPoster } = await import('../src/lib/mapShare')
    const title = `${'地図'.repeat(24)}🗺`
    const { svg } = paintPoster({ ...blankMap, title })
    const doc = new DOMParser().parseFromString(svg, 'image/svg+xml')
    const lines = doc.querySelectorAll('text > tspan')
    expect(doc.querySelector('parsererror')).toBeNull()
    expect(lines.length).toBeGreaterThan(1)
    expect(Array.from(lines, (line) => line.textContent).join('')).toBe(title)
  })

  it.each([
    ['light', '#f4f4fa', '#1b1b1c', '#1650E0'],
    ['dark', '#0e0e0f', '#f4f4fa', '#5B93FF'],
  ] as const)('lays out an unwarped title and readable legend in the %s theme', (theme, background, ink, brandDot) => {
    const title = 'Regioni che abbiamo visitato durante il nostro viaggio attraverso tutta Italia'
    const label = 'W'.repeat(36)
    const { svg } = paintPoster({
      title,
      fills: { 'IT-62': '#123456', 'IT-52': '#abc123', 'IT-72': 'invalid' },
      legend: { '#123456': label },
    }, theme)
    const doc = new DOMParser().parseFromString(svg, 'image/svg+xml')
    expect(doc.querySelector('parsererror')).toBeNull()
    expect(doc.documentElement.querySelector('rect')?.getAttribute('fill')).toBe(background)
    expect(doc.documentElement.querySelector('g')?.getAttribute('fill')).toBe(ink)
    expect(doc.querySelector('[textLength], [lengthAdjust]')).toBeNull()
    const [heading, ...legend] = doc.querySelectorAll('svg > g > text')
    const lines = Array.from(heading.children)
    expect(lines.length).toBeGreaterThan(1)
    expect(lines.length).toBeLessThanOrEqual(3)
    expect(lines.map((line) => line.textContent).join(' ')).toBe(title)
    expect(legend.map((entry) => entry.textContent)).toEqual(['#abc123', label])
    expect(legend.every((entry) => Number(entry.getAttribute('font-size')) >= 12)).toBe(true)
    expect(legend[1].children.length).toBeGreaterThan(1)
    expect(doc.getElementById('IT-72')?.hasAttribute('fill')).toBe(false)
    const logo = doc.querySelector('a[href="https://icone.dev"]')
    expect(logo?.getAttribute('aria-label')).toBe('icone.dev')
    expect(logo?.querySelector('svg circle')?.getAttribute('fill')).toBe(brandDot)
    expect(logo?.querySelectorAll('svg path').length).toBeGreaterThan(1)
    expect(doc.querySelector('a:last-child')?.textContent).toBe('Confini: ISTAT / openpolis · CC BY 4.0')
  })

  it('embeds the fonts used by the poster text as two standalone WOFF2 faces', () => {
    const doc = new DOMParser().parseFromString(paintPoster(blankMap).svg, 'image/svg+xml')
    const css = doc.querySelector('defs > style')?.textContent ?? ''
    const faces = Array.from(css.matchAll(/@font-face\s*{\s*font-family: "([^"]+)"; src: url\("data:font\/woff2;base64,([A-Za-z0-9+/=]+)"\) format\("woff2"\); font-weight: ([\d ]+);/g))
    expect(faces.map(([, family, , weights]) => [family, weights])).toEqual([
      ['Poster Manrope', '400 800'],
      ['Poster Geist Mono', '400'],
    ])
    expect(faces.map(([, , data]) => atob(data).slice(0, 4))).toEqual(['wOF2', 'wOF2'])
    expect(doc.querySelector('svg > g')?.getAttribute('font-family')).toContain('"Poster Manrope"')
    expect(doc.querySelector('a[href*="creativecommons"]')?.parentElement?.getAttribute('font-family')).toContain('"Poster Geist Mono"')
  })

  it('keeps the empty poster in light mode with a natural single-line title and no legend', () => {
    const { svg } = paintPoster(blankMap)
    const doc = new DOMParser().parseFromString(svg, 'image/svg+xml')
    expect(doc.documentElement.querySelector('rect')?.getAttribute('fill')).toBe('#f4f4fa')
    expect(doc.querySelectorAll('svg > g > text')).toHaveLength(1)
    expect(doc.querySelector('text')?.children).toHaveLength(1)
    expect(doc.querySelector('text')?.textContent).toBe('La mia mappa d’Italia')
  })

  it('expands the poster to preserve all four lines of a wide 80-character title', () => {
    const title = [...['地', '図', '旅'].map((word) => word.repeat(19)), '島'.repeat(20)].join(' ')
    const { svg, height } = paintPoster({ ...blankMap, title })
    const doc = new DOMParser().parseFromString(svg, 'image/svg+xml')
    const lines = Array.from(doc.querySelectorAll('text > tspan'))
    expect(lines).toHaveLength(4)
    expect(lines.map((line) => line.textContent).join(' ')).toBe(title)
    expect(Number(doc.querySelector('g > svg')?.getAttribute('y'))).toBeGreaterThan(Number(lines[3].getAttribute('y')))
    expect(height).toBeGreaterThan(paintPoster(blankMap).height)
  })

  it('reserves title width for SVG viewers with a wider fallback font', async () => {
    vi.resetModules()
    const measureManrope = (text: string) => Array.from(text).reduce((width, letter) => width + (letter === 'M' ? 24.078125 : 27.6875), 0)
    const measureDejaVu = (text: string) => Array.from(text).reduce((width, letter) => width + (letter === 'M' ? 27.859375 : 30.890625), 0)
    const add = vi.fn()
    vi.stubGlobal('FontFace', class {
      async load() { return this }
    })
    vi.stubGlobal('OffscreenCanvas', class {
      getContext() {
        return { measureText: (text: string) => ({ width: measureManrope(text) }) }
      }
    })
    vi.stubGlobal('document', { fonts: { add } })
    const { preparePaintPoster } = await import('../src/lib/mapShare')
    const title = `${'W'.repeat(21)}M`
    const { svg, width } = await preparePaintPoster({ ...blankMap, title })
    const doc = new DOMParser().parseFromString(svg, 'image/svg+xml')
    const lines = Array.from(doc.querySelectorAll('text > tspan'), (line) => line.textContent ?? '')
    expect(add).toHaveBeenCalledOnce()
    expect(measureManrope(title)).toBeLessThan(width - 64)
    expect(measureDejaVu(title)).toBeGreaterThan(width)
    expect(lines).toHaveLength(2)
    expect(lines.join('')).toBe(title)
    expect(lines.every((line) => measureDejaVu(line) < width)).toBe(true)
  })
})

describe('National map gestures', () => {
  it('treats a two-finger pinch as one history entry without selecting a territory', () => {
    const url = location.href
    history.replaceState(null, '', '#maps')
    onTestFinished(() => history.replaceState(null, '', url))
    render(<App />)
    const map = screen.getByRole('group', { name: 'Mappa delle regioni italiane' })
    vi.spyOn(map, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 600, 780))
    const capture = vi.spyOn(map, 'setPointerCapture').mockImplementation(() => {})
    const path = within(map).getByRole('button', { name: 'Lazio' })
    const touch = (pointerId: number, clientX: number) => ({ pointerId, pointerType: 'touch', clientX, clientY: 390 })
    fireEvent.pointerDown(path, touch(1, 250))
    fireEvent.pointerDown(path, touch(2, 350))
    expect(capture.mock.calls).toEqual([[1], [2]])
    fireEvent.pointerMove(path, touch(2, 450))
    expect(screen.getByText('200%')).toBeDefined()
    fireEvent.pointerUp(path, touch(2, 450))
    fireEvent.pointerUp(path, touch(1, 250))
    fireEvent.click(path)
    expect(path.getAttribute('aria-pressed')).toBe('false')
    const back = screen.getByRole('button', { name: 'Indietro' })
    fireEvent.click(back)
    expect(screen.getByText('100%')).toBeDefined()
    expect(back).toHaveProperty('disabled', true)
    fireEvent.click(screen.getByRole('button', { name: 'Avanti' }))
    expect(screen.getByText('200%')).toBeDefined()
  })
})

describe('ColorPicker', () => {
  it('selects a preset and resets to the theme default', async () => {
    const user = userEvent.setup()
    const { container } = renderColorCatalog()
    const glyph = container.querySelector('.catalog-content .card .glyph')!
    const defaultColor = getComputedStyle(glyph).color
    const colors = within(container.querySelector<HTMLElement>('.color-picker')!)
    const preset = colors.getByRole('button', { name: '#FF8F2B' })
    const pickerTrigger = colors.getByRole('button', { name: 'Colore personalizzato' })

    await user.click(preset)
    expect(preset.getAttribute('aria-pressed')).toBe('true')
    expect(pickerTrigger.textContent).toBe('#FF8F2B')
    expect(getComputedStyle(glyph).color).toBe('rgb(255, 143, 43)')

    await user.click(pickerTrigger)
    expect(pickerTrigger.getAttribute('aria-expanded')).toBe('true')
    const pickerPanel = within(colors.getByRole('dialog', { name: 'Selettore colore' }))
    const hex = pickerPanel.getByRole<HTMLInputElement>('textbox', { name: 'Colore HEX' })
    expect(hex.value).toBe('#FF8F2B')
    await user.click(pickerPanel.getByRole('button', { name: 'Predefinito' }))

    expect(preset.getAttribute('aria-pressed')).toBe('false')
    expect(pickerTrigger.textContent).toBe('Personalizza')
    expect(hex.value).toBe('')
    expect(getComputedStyle(glyph).color).toBe(defaultColor)
  })

  it('previews valid HEX locally, commits normalized HEX, and rejects malformed HEX', async () => {
    const user = userEvent.setup()
    const onCommitColor = vi.fn()
    const onPreviewColor = vi.fn()
    render(<ColorPicker color="" presets={['#1F4BFF']} {...{ onCommitColor, onPreviewColor }} />)

    await user.click(trigger())
    await user.type(hexField(), '#aB3')
    expect(trigger().textContent).toBe('#AABB33')
    expect(onCommitColor).not.toHaveBeenCalled()
    await user.keyboard('{Enter}')
    expect(hexField().value).toBe('#AABB33')
    expect(onCommitColor).toHaveBeenLastCalledWith('#AABB33')

    await user.clear(hexField())
    await user.type(hexField(), '#123456{Enter}')
    expect(onCommitColor).toHaveBeenLastCalledWith('#123456')
    await user.clear(hexField())
    await user.type(hexField(), '#oops{Enter}')
    expect(hexField().getAttribute('aria-invalid')).toBe('true')
    expect(onCommitColor).toHaveBeenCalledTimes(2)
    expect(onPreviewColor).not.toHaveBeenCalled()
  })

  it.each(['Enter', 'blur'])('restores the committed color when %s rejects a HEX draft with a valid prefix', async (submission) => {
    const user = userEvent.setup()
    const onCommitColor = vi.fn()
    render(<ColorPicker color="#FF0000" presets={[]} onCommitColor={onCommitColor} onPreviewColor={vi.fn()} />)

    await user.click(trigger())
    const input = hexField()
    await user.clear(input)
    await user.type(input, '#123')
    expect(trigger().textContent).toBe('#112233')
    await user.type(input, '4')
    if (submission === 'Enter') await user.keyboard('{Enter}')
    else await user.tab()

    expect(input.value).toBe('#1234')
    expect(input.getAttribute('aria-invalid')).toBe('true')
    expect(trigger().textContent).toBe('#FF0000')
    expect(onCommitColor).not.toHaveBeenCalled()
    const hue = within(panel()).getByRole('slider', { name: 'Tonalità' })
    expect(hue.getAttribute('aria-valuenow')).toBe('0')
    hue.focus()
    await user.keyboard('{End}')
    expect(onCommitColor).toHaveBeenLastCalledWith('#FF0000')
  })

  it('dismisses on Escape and outside clicks, returning focus without committing a draft', async () => {
    const user = userEvent.setup()
    const onCommitColor = vi.fn()
    render(<><button type="button">Esterno</button>
      <ColorPicker color="" presets={[]} onCommitColor={onCommitColor} onPreviewColor={vi.fn()} /></>)

    await user.click(trigger())
    expect(document.activeElement).toBe(within(panel()).getByRole('slider', { name: 'Saturazione e luminosità' }))
    await user.type(hexField(), 'abc{Escape}')
    expect(screen.queryByRole('dialog', { name: 'Selettore colore' })).toBeNull()
    expect(trigger().getAttribute('aria-expanded')).toBe('false')
    expect(document.activeElement).toBe(trigger())
    expect(onCommitColor).not.toHaveBeenCalled()

    await user.click(trigger())
    await user.click(screen.getByRole('button', { name: 'Esterno' }))
    expect(screen.queryByRole('dialog', { name: 'Selettore colore' })).toBeNull()
    expect(document.activeElement).toBe(trigger())
  })

  it('coalesces drag previews, keeps them uncommitted, and commits immediately on release', async () => {
    const user = userEvent.setup()
    let frame: FrameRequestCallback | undefined
    const schedule = vi.fn((callback: FrameRequestCallback) => { frame = callback; return 1 })
    vi.stubGlobal('requestAnimationFrame', schedule)
    vi.stubGlobal('cancelAnimationFrame', () => { frame = undefined })
    const { container } = renderColorCatalog()
    const catalog = container.querySelector<HTMLElement>('.catalog-content')!
    const glyph = catalog.querySelector('.card .glyph')!
    const root = container.querySelector<HTMLElement>('.showcase')!
    const preset = screen.getByRole('button', { name: '#1F4BFF' })
    await user.click(preset)
    await user.click(trigger())
    const area = within(panel()).getByRole('slider', { name: 'Saturazione e luminosità' })
    vi.spyOn(area, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 100, 100))

    fireEvent.pointerDown(area, { pointerId: 1, button: 0, clientX: 10, clientY: 20 })
    fireEvent.pointerMove(area, { pointerId: 1, clientX: 30, clientY: 40 })
    expect(schedule).toHaveBeenCalledTimes(1)
    expect(getComputedStyle(glyph).color).toBe('rgb(31, 75, 255)')
    const live = hexField().value
    act(() => frame?.(0))
    expect(getComputedStyle(glyph).color).toBe(cssColor(live))
    expect(catalog.style.getPropertyValue('--icon-color')).toBe('')
    expect(catalog.style.getPropertyValue('--preview-color')).toBe('')
    expect(root.style.getPropertyValue('--icon-color')).toBe('')
    expect(preset.getAttribute('aria-pressed')).toBe('true')

    fireEvent.pointerMove(area, { pointerId: 1, clientX: 60, clientY: 60 })
    fireEvent.pointerUp(area, { pointerId: 1, clientX: 65, clientY: 65 })
    expect(frame).toBeUndefined()
    expect(getComputedStyle(glyph).color).toBe(cssColor(hexField().value))
    expect(preset.getAttribute('aria-pressed')).toBe('false')
  })

  it('supports keyboard adjustment of both color sliders', async () => {
    const user = userEvent.setup()
    const onCommitColor = vi.fn()
    render(<ColorPicker color="#FF0000" presets={[]} onCommitColor={onCommitColor} onPreviewColor={vi.fn()} />)
    await user.click(trigger())
    await user.keyboard('{ArrowDown}')
    expect(onCommitColor).toHaveBeenLastCalledWith('#FC0000')

    const hue = within(panel()).getByRole('slider', { name: 'Tonalità' })
    hue.focus()
    await user.keyboard('{End}')
    expect(hue.getAttribute('aria-valuenow')).toBe('360')
    await user.keyboard('{ArrowLeft}')
    expect(hue.getAttribute('aria-valuenow')).toBe('359')
    expect(onCommitColor).toHaveBeenLastCalledWith('#FC0004')
  })
})
