import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { assetSvg, drawableSvg, type Appearance } from '../lib/appearance'
import { encodeAssetHash } from '../lib/assetShare'
import type { Asset } from '../lib/assets'
import { downloadSvgPng } from '../lib/download'
import { svgToJsx } from '../lib/jsx'
import { CopyButton } from './CopyButton'
import { Svg } from './Svg'
import { Toast, type Feedback } from './Toast'

const formats = ['SVG', 'React JSX', 'Vue', 'CSS URI'] as const
type Format = (typeof formats)[number]
const stages = [['light', 'Chiaro'], ['dark', 'Scuro'], ['checker', 'Scacchiera']] as const
const ruler = [16, 24, 32, 48]
// Masks and clip paths must not resolve to the grid card's copy, which is not rendered while offscreen
const ownIds = (svg: string) => svg.replace(/(\sid="|url\(#|href="#)/g, '$1inspector-')

export function Inspector({ asset, appearance, official, toast, onFeedback, onClose }: {
  asset: Asset
  appearance: Appearance
  official: boolean
  toast: Feedback | null
  onFeedback: (message: string) => void
  onClose: () => void
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const previewRef = useRef<HTMLDivElement>(null)
  const [format, setFormat] = useState<Format>('SVG')
  const [replay, setReplay] = useState(0)
  const [stage, setStage] = useState<(typeof stages)[number][0]>('light')
  const [sampleSize, setSampleSize] = useState<{ from: Appearance; size: number }>()
  const [exportingPng, setExportingPng] = useState(false)
  const size = sampleSize?.from === appearance ? sampleSize.size : appearance.size
  const preview = { ...appearance, size }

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
  const command = `npx shadcn@latest add https://raw.githubusercontent.com/bnistor4/italia-svg/main/registry/${asset.kind}-${asset.name}.json`
  const prompt = [
    `Integra «${asset.title}» (${brand ? 'brand' : 'icona'}) nel progetto con le impostazioni seguenti.`,
    `Registry shadcn: ${command}`,
    `Import npm: ${asset.importLine}`,
    `Dimensione: ${size}px${asset.kind === 'icon' ? ` · Spessore: ${appearance.stroke}` : ''} · Colore: ${brand && official ? brand.hex : appearance.color || 'currentColor'}`,
    ...(brand ? [`${asset.title} è un marchio del rispettivo titolare. Licenza della geometria: ${license}. Fonte: ${brand.source}.`] : []),
    `SVG di riferimento:\n${assetSvg(asset, preview)}`,
  ].join('\n')
  const shareUrl = `${location.origin}${location.pathname}${encodeAssetHash(asset, preview, official)}`

  const downloadPng = async () => {
    setExportingPng(true)
    try {
      const checkerInk = stage === 'checker' && previewRef.current
        ? getComputedStyle(previewRef.current).color : ''
      const color = appearance.color || checkerInk || (stage === 'dark' ? '#FFFFFF' : '#07080F')
      await downloadSvgPng(assetSvg(asset, { ...preview, color }), size, size, `${asset.name}.png`)
      onFeedback('Download PNG avviato')
    } catch {
      onFeedback('Impossibile scaricare il PNG')
    } finally {
      setExportingPng(false)
    }
  }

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
        <div className="inspector-columns">
          <div className="inspector-preview" data-stage={stage} ref={previewRef}>
            <div className="stage-switch" role="group" aria-label="Sfondo anteprima">
              {stages.map(([id, label]) => (
                <button className="button" key={id} type="button" aria-pressed={stage === id} onClick={() => setStage(id)}>{label}</button>
              ))}
            </div>
            <div className={`preview-sizes ${asset.kind}`} data-replay={replay > 0} key={replay}
              style={{ '--preview-size': `${size}px` } as CSSProperties}>
              <Svg svg={ownIds(drawableSvg(asset, preview))} className="glyph" crop={asset.kind === 'brand'} />
            </div>
            <div className="ruler" role="group" aria-label="Dimensione anteprima">
              {ruler.map((sample) => (
                <button className="button" key={sample} type="button" aria-pressed={size === sample}
                  onClick={() => setSampleSize({ from: appearance, size: sample })}>{sample}px</button>
              ))}
            </div>
            {asset.kind === 'icon' && (
              <button className="button replay" type="button" onClick={() => setReplay(replay + 1)}>Riproduci stroke-draw</button>
            )}
          </div>
          <div className="inspector-body">
            <div className="format-tabs" role="group" aria-label="Formato codice">
              {formats.map((item) => (
                <button key={item} type="button" aria-pressed={format === item} onClick={() => setFormat(item)}>{item}</button>
              ))}
            </div>
            <pre aria-label={`Codice ${format}`} tabIndex={0}><code>{source.split(/(<\/?[A-Za-z][\w:-]*|\b(?:export|function|return)\b)/g)
              .map((part, index) => index % 2 === 0 ? part
                : <span key={index} className={part.startsWith('<') ? 'code-tag' : 'code-keyword'}>{part}</span>)}</code></pre>
            <div className="actions">
              <CopyButton label={`Copia ${format}`} text={source} onFeedback={onFeedback} />
              <CopyButton label="Copia import" text={asset.importLine} onFeedback={onFeedback} />
              <a className="button" href={uri} download={`${asset.name}.svg`} onClick={() => onFeedback('Download SVG avviato')}>
                Scarica .svg
              </a>
              <button className="button" type="button" disabled={exportingPng} onClick={downloadPng}>Scarica .png</button>
              <CopyButton label="Copia link" text={shareUrl} onFeedback={onFeedback} />
            </div>
            <div className="registry-install">
              <h3 className="eyebrow">Registry shadcn</h3>
              <code>{command}</code>
              <div className="actions">
                <CopyButton label="Copia comando shadcn" text={command} onFeedback={onFeedback} />
                <CopyButton label="Copia prompt AI" describe="Copia prompt per agenti AI" text={prompt} onFeedback={onFeedback} />
              </div>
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
      </div>
      <Toast feedback={toast} />
    </dialog>
  )
}
