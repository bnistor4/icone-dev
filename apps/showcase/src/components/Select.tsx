import { useId, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react'

interface Props {
  labelId: string
  value: string
  options: readonly { value: string; label: string }[]
  onChange: (value: string) => void
}

const typeaheadTimeout = 500

export function Select({ labelId, value, options, onChange }: Props) {
  const id = useId()
  const root = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const list = useRef<HTMLUListElement>(null)
  const typeahead = useRef<{ prefix: string; time: number } | null>(null)
  const [active, setActive] = useState<number | null>(null)
  const selected = options.findIndex((option) => option.value === value)
  const open = active !== null && options.length > 0

  useLayoutEffect(() => {
    if (!open) return
    list.current?.focus({ preventScroll: true })
    const outside = (event: PointerEvent) => {
      if (event.target instanceof Node && !root.current?.contains(event.target)) {
        typeahead.current = null
        setActive(null)
      }
    }
    document.addEventListener('pointerdown', outside)
    return () => document.removeEventListener('pointerdown', outside)
  }, [open])

  useLayoutEffect(() => {
    if (active !== null) list.current?.children[active]?.scrollIntoView?.({ block: 'nearest' })
  }, [active])

  function close(restoreFocus = false) {
    typeahead.current = null
    setActive(null)
    if (restoreFocus) trigger.current?.focus({ preventScroll: true })
  }

  function choose(index: number) {
    const option = options[index]
    if (option) onChange(option.value)
    close(true)
  }

  function jumpToOption(key: string) {
    const letter = key.toLowerCase()
    const time = Date.now()
    const last = typeahead.current
    const previous = last && time - last.time < typeaheadTimeout ? last.prefix : ''
    const prefix = previous === letter ? letter : previous + letter
    typeahead.current = { prefix, time }
    const start = Math.max(0, (active ?? selected) + (prefix === letter ? 1 : 0))
    for (let offset = 0; offset < options.length; offset++) {
      const index = (start + offset) % options.length
      if (options[index].label.toLowerCase().startsWith(prefix)) {
        setActive(index)
        return
      }
    }
  }

  function navigate(event: KeyboardEvent) {
    if (event.nativeEvent.isComposing || event.ctrlKey || event.metaKey || event.altKey) return
    switch (event.key) {
      case 'ArrowDown':
        setActive(active === null ? Math.max(0, selected) : Math.min(options.length - 1, active + 1))
        break
      case 'ArrowUp':
        setActive(active === null ? (selected < 0 ? options.length - 1 : selected) : Math.max(0, active - 1))
        break
      case 'Home':
        setActive(0)
        break
      case 'End':
        setActive(options.length - 1)
        break
      case ' ':
      case 'Enter':
        if (active === null) return
        choose(active)
        break
      case 'Escape':
        if (active === null) return
        event.stopPropagation()
        close(true)
        break
      default:
        if ([...event.key].length !== 1) return
        jumpToOption(event.key)
        event.preventDefault()
        return
    }
    typeahead.current = null
    event.preventDefault()
  }

  return (
    <div className="workbench-select" ref={root} onBlur={(event) => {
      if (!(event.relatedTarget instanceof Node) || !event.currentTarget.contains(event.relatedTarget)) close()
    }}>
      <button className="select-trigger" ref={trigger} type="button" disabled={options.length === 0}
        aria-labelledby={`${labelId} ${id}-value`} aria-haspopup="listbox" aria-expanded={open}
        aria-controls={open ? id : undefined} onKeyDown={navigate}
        onClick={() => open ? close() : setActive(Math.max(0, selected))}>
        <span id={`${id}-value`}>{options[selected]?.label}</span>
        <svg className="picker-chevron" viewBox="0 0 16 16" aria-hidden="true"><path d="m4 6 4 4 4-4" /></svg>
      </button>
      {open && <ul className="select-options" id={id} ref={list} role="listbox" tabIndex={-1}
        aria-labelledby={labelId} aria-activedescendant={`${id}-${active}`} onKeyDown={navigate}>
        {options.map((option, index) => (
          <li key={option.value} id={`${id}-${index}`} role="option" aria-selected={index === selected}
            data-active={index === active} onMouseDown={(event) => event.preventDefault()} onClick={() => choose(index)}>
            {option.label}
          </li>
        ))}
      </ul>}
    </div>
  )
}
