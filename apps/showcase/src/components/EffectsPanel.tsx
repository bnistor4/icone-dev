import { useEffect, useRef } from 'react'
import { defaultEffects, effectsQuery, fxSlots, variants, type Effects } from '../lib/settings'

export function EffectsPanel({ effects, onChange }: { effects: Effects; onChange: (effects: Effects) => void }) {
  const ref = useRef<HTMLDetailsElement>(null)

  useEffect(() => {
    const dismiss = (event: PointerEvent) => {
      if (event.target instanceof Node && !ref.current?.contains(event.target)) ref.current?.removeAttribute('open')
    }
    document.addEventListener('pointerdown', dismiss)
    return () => document.removeEventListener('pointerdown', dismiss)
  }, [])

  return (
    <details ref={ref} className="effects" onKeyDown={(event) => {
      if (event.key !== 'Escape' || !ref.current?.open) return
      ref.current.open = false
      ref.current.querySelector('summary')?.focus()
    }}>
      <summary className="button"><i aria-hidden="true" />Effetti</summary>
      <section className="fx-panel" aria-label="Pannello Effetti">
        <h2>Effetti</h2>
        <div className="fx-list">
          {fxSlots.map(([slot, label, names]) => (
            <fieldset key={slot}>
              <legend>{label}</legend>
              <div className="fx-options">
                {variants.map((variant, index) => (
                  <button key={variant} type="button" aria-pressed={effects[slot] === variant}
                    onClick={() => onChange({ ...effects, [slot]: variant })}>
                    <b>{variant.toUpperCase()}</b> {names[index]}
                  </button>
                ))}
              </div>
            </fieldset>
          ))}
        </div>
        <footer>
          <code>?fx={effectsQuery(effects)}</code>
          <button className="button" type="button" onClick={() => onChange(defaultEffects)}>Reimposta effetti</button>
        </footer>
      </section>
    </details>
  )
}
