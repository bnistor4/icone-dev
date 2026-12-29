import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { assetSvg, drawableSvg, type Appearance } from '../lib/appearance'
import type { Asset } from '../lib/assets'
import { svgToJsx } from '../lib/jsx'
import { CopyButton } from './CopyButton'
import { Svg } from './Svg'
import { Toast, type Feedback } from './Toast'

const formats = ['SVG', 'React JSX', 'Vue', 'CSS URI'] as const
type Format = (typeof formats)[number]

export function Inspector({ asset, appearance, official, toast, onFeedback, onClose }: {
  asset: Asset
  appearance: Appearance
  official: boolean
  toast: Feedback | null
  onFeedback: (message: string) => void
  onClose: () => void
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const [format, setFormat] = useState<Format>('SVG')
  const [replay, setReplay] = useState(0)

  useEffect(() => {
    const dialog = ref.current
    const opener = document.activeElement
    if (dialog?.showModal) dialog.showModal()
    else dialog?.setAttribute('open', '')
    return () => {
      dialog?.close?.()
      if (opener instanceof HTMLElement) opener.focus()
    }
  }, [])

  const svg = assetSvg(asset, appearance)
  const uri = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
  const source = format === 'React JSX' ? svgToJsx(svg, asset.component)
    : format === 'Vue' ? `<template>\n  ${svg}\n</template>`
    : format === 'CSS URI' ? `.icon-${asset.name} {\n  background: center / contain no-repeat url("${uri}");\n  width: ${appearance.size}px;\n  height: ${appearance.size}px;\n}`
    : svg
  const brand = asset.brand
  const fromCommons = brand?.source.startsWith('https://commons.wikimedia.org/')
  const license = brand?.license ?? (fromCommons ? 'non indicata' : 'CC0-1.0')

  return (
    <dialog
      ref={ref}
      className="inspector"
      aria-label={asset.title}
      onCancel={(event) => { event.preventDefault(); onClose() }}
      onKeyDown={(event) => { if (event.key === 'Escape') { event.preventDefault(); onClose() } }}
      onClick={(event) => event.target === event.currentTarget && onClose()}
    >
      <div className="inspector-inner">
        <header className="inspector-head">
          <div><div className="eyebrow">Inspector / {asset.category}</div><h2>{asset.title}</h2></div>
          <button type="button" className="button" onClick={onClose}>
            Chiudi
          </button>
        </header>
        <div className={`inspector-preview dots${official ? ' official' : ''}`}>
          <div className="preview-sizes" data-replay={replay > 0} key={replay}>
            {[16, 24, 48].map((size) => (
              <figure key={size} style={{ '--sample-size': `${size}px` } as CSSProperties}>
                <Svg svg={drawableSvg(asset, appearance)} className="glyph" />
                <figcaption>{size}px</figcaption>
              </figure>
            ))}
          </div>
          {asset.kind === 'icon' && (
            <button className="button" type="button" onClick={() => setReplay(replay + 1)}>Riproduci stroke-draw</button>
          )}
        </div>
        <div className="inspector-body">
          <div className="format-tabs" role="group" aria-label="Formato codice">
            {formats.map((item) => (
              <button key={item} type="button" aria-pressed={format === item} onClick={() => setFormat(item)}>{item}</button>
            ))}
          </div>
          <pre aria-label={`Codice ${format}`} tabIndex={0}><code>{source}</code></pre>
          <div className="actions">
            <CopyButton label={`Copia ${format}`} text={source} onFeedback={onFeedback} />
            <CopyButton label="Copia import" text={asset.importLine} onFeedback={onFeedback} />
            <a className="button" href={uri} download={`${asset.name}.svg`} onClick={() => onFeedback('Download SVG avviato')}>
              Scarica .svg
            </a>
          </div>
          {brand && (
            <p className="notice">
              {asset.title} è un marchio del rispettivo titolare. Licenza della geometria: {license}; fonte:{' '}
              {fromCommons ? (
                <a href={brand.source} target="_blank" rel="noreferrer">Wikimedia Commons</a>
              ) : (
                <>
                  Simple Icons
                  {brand.source && (
                    <> (<a href={brand.source} target="_blank" rel="noreferrer">sito di riferimento</a>)</>
                  )}
                </>
              )}
              {brand.guidelines && (
                <>
                  {' · '}
                  <a href={brand.guidelines} target="_blank" rel="noreferrer">
                    linee guida
                  </a>
                </>
              )}
            </p>
          )}
        </div>
      </div>
      <Toast feedback={toast} />
    </dialog>
  )
}
