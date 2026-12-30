import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react'

interface Props {
  color: string
  presets: readonly string[]
  customLabel?: string
  defaultColor?: string
  onPreviewColor: (color: string) => void
  onCommitColor: (color: string) => void
}

type Channel = 'sv' | 'hue'
type Hsv = { hue: number; saturation: number; value: number }

const extraColors = ['#0E7490', '#197447', '#744BB2', '#C2366B', '#8C563D']
const clamp = (value: number, max = 1) => Math.max(0, Math.min(value, max))

function normalizeHex(text: string) {
  const hex = text.trim().replace(/^#/, '').toUpperCase()
  if (!/^(?:[0-9A-F]{3}|[0-9A-F]{6})$/.test(hex)) return
  return '#' + (hex.length === 3 ? [...hex].map((digit) => digit.repeat(2)).join('') : hex)
}

function toHsv(hex: string): Hsv {
  const [red, green, blue] = [1, 3, 5].map((start) => parseInt(hex.slice(start, start + 2), 16) / 255)
  const value = Math.max(red, green, blue)
  const delta = value - Math.min(red, green, blue)
  const sector = !delta ? 0 : value === red ? (green - blue) / delta
    : value === green ? 2 + (blue - red) / delta : 4 + (red - green) / delta
  return { hue: (sector * 60 + 360) % 360, saturation: value ? delta / value : 0, value }
}

function toHex({ hue, saturation, value }: Hsv) {
  return '#' + [5, 3, 1].map((offset) => {
    const sector = (offset + hue / 60) % 6
    const channel = value - value * saturation * Math.max(0, Math.min(sector, 4 - sector, 1))
    return Math.round(channel * 255).toString(16).padStart(2, '0')
  }).join('').toUpperCase()
}

export function ColorPicker({ color, presets, customLabel, defaultColor = '', onPreviewColor, onCommitColor }: Props) {
  const [open, setOpen] = useState(false)
  const id = useId()
  const root = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const triggerLabel = useRef<HTMLSpanElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLDivElement>(null)
  const hueTrack = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const drag = useRef<{ pointerId: number; channel: Channel; bounds: DOMRect } | null>(null)
  const seed = presets[0] ?? '#1F4BFF'
  const hsv = useRef(toHsv(normalizeHex(color) ?? seed))
  const committed = useRef(color)

  const paint = useCallback((next: Hsv, hex: string, updateInput = true) => {
    hsv.current = next
    const style = root.current?.style
    style?.setProperty('--picker-color', hex || 'var(--ink)')
    style?.setProperty('--picker-hue', String(next.hue))
    style?.setProperty('--picker-saturation', `${next.saturation * 100}%`)
    style?.setProperty('--picker-brightness', `${(1 - next.value) * 100}%`)
    style?.setProperty('--picker-hue-position', `${next.hue / 3.6}%`)
    if (triggerLabel.current) triggerLabel.current.textContent = hex || (customLabel ? '—' : 'Personalizza')
    if (input.current && updateInput) {
      input.current.value = hex
      input.current.removeAttribute('aria-invalid')
    }
    const saturation = Math.round(next.saturation * 100)
    canvas.current?.setAttribute('aria-valuenow', String(saturation))
    canvas.current?.setAttribute('aria-valuetext', `${saturation}% saturazione, ${Math.round(next.value * 100)}% luminosità`)
    hueTrack.current?.setAttribute('aria-valuenow', String(Math.round(next.hue)))
  }, [customLabel])

  useLayoutEffect(() => {
    if (committed.current !== color) {
      committed.current = color
      hsv.current = toHsv(normalizeHex(color) ?? seed)
    }
    paint(hsv.current, color)
  }, [color, open, paint, seed])

  const restore = useCallback(() => {
    const wasDragging = drag.current !== null
    drag.current = null
    paint(toHsv(normalizeHex(committed.current) ?? seed), committed.current)
    if (wasDragging) onPreviewColor(committed.current)
  }, [onPreviewColor, paint, seed])

  const close = useCallback(() => {
    restore()
    setOpen(false)
    trigger.current?.focus({ preventScroll: true })
  }, [restore])

  useLayoutEffect(() => {
    if (!open) return
    const position = () => {
      const anchor = trigger.current?.getBoundingClientRect()
      const popup = panel.current
      if (!anchor || !popup) return
      const gap = 8
      const { clientWidth, clientHeight } = document.documentElement
      const below = clientHeight - anchor.bottom - gap * 2
      const above = anchor.top - gap * 2
      const upward = popup.scrollHeight > below && above > below
      const maxHeight = Math.max(0, upward ? above : below)
      popup.style.maxHeight = `${maxHeight}px`
      popup.style.left = `${Math.max(gap, Math.min(anchor.left, clientWidth - popup.offsetWidth - gap))}px`
      popup.style.top = `${upward ? anchor.top - popup.offsetHeight - gap : anchor.bottom + gap}px`
    }
    position()
    canvas.current?.focus({ preventScroll: true })
    window.addEventListener('resize', position)
    window.addEventListener('scroll', position, true)
    return () => {
      window.removeEventListener('resize', position)
      window.removeEventListener('scroll', position, true)
    }
  }, [open])

  useEffect(() => {
    if (!open) return
    const outside = (event: MouseEvent) => {
      if (event.target instanceof Node && !root.current?.contains(event.target)) close()
    }
    const escape = (event: globalThis.KeyboardEvent) => {
      if (event.key !== 'Escape') return
      event.preventDefault()
      close()
    }
    document.addEventListener('click', outside, true)
    document.addEventListener('keydown', escape)
    return () => {
      document.removeEventListener('click', outside, true)
      document.removeEventListener('keydown', escape)
    }
  }, [close, open])

  const commit = (hex: string, next = toHsv(normalizeHex(hex) ?? seed)) => {
    paint(next, hex)
    committed.current = hex
    onCommitColor(hex)
  }

  const readPointer = (event: PointerEvent, channel: Channel, bounds: DOMRect) => {
    const x = clamp((event.clientX - bounds.left) / (bounds.width || 1))
    return channel === 'hue' ? { ...hsv.current, hue: 360 * x }
      : { ...hsv.current, saturation: x, value: 1 - clamp((event.clientY - bounds.top) / (bounds.height || 1)) }
  }

  const handleKey = (event: KeyboardEvent, channel: Channel) => {
    const { hue, saturation, value } = hsv.current
    const step = event.shiftKey ? 0.1 : 0.01
    const hueStep = event.shiftKey ? 10 : 1
    const key = event.key
    let next = hsv.current
    if (channel === 'hue') {
      if (key === 'ArrowRight' || key === 'ArrowUp') next = { ...next, hue: clamp(hue + hueStep, 360) }
      else if (key === 'ArrowLeft' || key === 'ArrowDown') next = { ...next, hue: clamp(hue - hueStep, 360) }
      else if (key === 'Home' || key === 'End') next = { ...next, hue: key === 'Home' ? 0 : 360 }
      else return
    } else {
      if (key === 'ArrowRight' || key === 'ArrowLeft') next = { ...next, saturation: clamp(saturation + (key === 'ArrowRight' ? step : -step)) }
      else if (key === 'ArrowUp' || key === 'ArrowDown') next = { ...next, value: clamp(value + (key === 'ArrowUp' ? step : -step)) }
      else return
    }
    event.preventDefault()
    commit(toHex(next), next)
  }

  const pickerEvents = (channel: Channel) => ({
    onPointerDown(event: PointerEvent<HTMLDivElement>) {
      if (event.button !== 0 || drag.current) return
      const bounds = event.currentTarget.getBoundingClientRect()
      event.currentTarget.setPointerCapture?.(event.pointerId)
      drag.current = { pointerId: event.pointerId, channel, bounds }
      const next = readPointer(event, channel, bounds)
      const hex = toHex(next)
      paint(next, hex)
      onPreviewColor(hex)
    },
    onPointerMove(event: PointerEvent<HTMLDivElement>) {
      const active = drag.current
      if (!active || active.pointerId !== event.pointerId || active.channel !== channel) return
      const next = readPointer(event, channel, active.bounds)
      const hex = toHex(next)
      paint(next, hex)
      onPreviewColor(hex)
    },
    onPointerUp(event: PointerEvent<HTMLDivElement>) {
      const active = drag.current
      if (!active || active.pointerId !== event.pointerId || active.channel !== channel) return
      drag.current = null
      const next = readPointer(event, channel, active.bounds)
      commit(toHex(next), next)
    },
    onPointerCancel(event: PointerEvent<HTMLDivElement>) {
      if (drag.current?.pointerId === event.pointerId) restore()
    },
    onLostPointerCapture(event: PointerEvent<HTMLDivElement>) {
      if (drag.current?.pointerId === event.pointerId) restore()
    },
    onKeyDown: (event: KeyboardEvent<HTMLDivElement>) => handleKey(event, channel),
  })

  const commitInput = (field: HTMLInputElement) => {
    if (drag.current || field.value === committed.current) return
    const hex = normalizeHex(field.value)
    if (hex) commit(hex)
    else {
      paint(toHsv(normalizeHex(committed.current) ?? seed), committed.current, false)
      field.setAttribute('aria-invalid', 'true')
    }
  }

  const swatch = (hex: string) => (
    <button key={hex} className="color-swatch" type="button" aria-label={hex} aria-pressed={color === hex}
      style={{ '--swatch': hex } as CSSProperties} onClick={() => commit(hex)}>
      {color === hex && <svg viewBox="0 0 16 16" aria-hidden="true"><path d="m4 8 3 3 5-6" /></svg>}
    </button>
  )

  return (
    <div className="ctrl-group color-picker" ref={root} role="group" aria-label="Colori">
      <span>Colori</span>
      <div className="picker-presets">{presets.map(swatch)}</div>
      <button className="picker-trigger" ref={trigger} type="button" aria-label="Colore personalizzato"
        aria-expanded={open} aria-haspopup="dialog" aria-controls={open ? id : undefined}
        onClick={() => open ? close() : setOpen(true)}>
        <span className="picker-indicator" aria-hidden="true" />
        {customLabel && <span className="picker-custom-label">{customLabel}</span>}
        <span className="picker-value" ref={triggerLabel} />
        <svg className="picker-chevron" viewBox="0 0 16 16" aria-hidden="true"><path d="m4 6 4 4 4-4" /></svg>
      </button>
      {open && <div className="picker-popover" id={id} ref={panel} role="dialog" aria-label="Selettore colore">
        <div className="picker-heading">
          <strong>Selettore colore</strong>
          <span>SV / HUE / HEX</span>
        </div>
        <div className="picker-canvas" role="slider" tabIndex={0} ref={canvas}
          aria-label="Saturazione e luminosità" aria-valuemin={0} aria-valuemax={100} {...pickerEvents('sv')}>
          <span aria-hidden="true" />
        </div>
        <div className="picker-hue" role="slider" tabIndex={0} ref={hueTrack}
          aria-label="Tonalità" aria-valuemin={0} aria-valuemax={360} {...pickerEvents('hue')}>
          <span aria-hidden="true" />
        </div>
        <label className="picker-hex">
          <span>HEX</span>
          <input ref={input} type="text" aria-label="Colore HEX" placeholder="#RRGGBB" autoComplete="off" spellCheck={false}
            onChange={({ currentTarget }) => {
              currentTarget.removeAttribute('aria-invalid')
              const hex = normalizeHex(currentTarget.value)
              if (hex) paint(toHsv(hex), hex, false)
            }}
            onBlur={({ currentTarget }) => commitInput(currentTarget)}
            onKeyDown={(event) => {
              if (event.key !== 'Enter') return
              event.preventDefault()
              commitInput(event.currentTarget)
            }} />
          <span className="picker-hex-preview" aria-hidden="true" />
        </label>
        <div className="picker-footer">
          <div className="picker-presets" role="group" aria-label="Altri colori">{extraColors.map(swatch)}</div>
          <button className="picker-default" type="button" aria-pressed={color === defaultColor} onClick={() => commit(defaultColor)}>Predefinito</button>
        </div>
      </div>}
    </div>
  )
}
