import { brandProvenance, type BrandProvenance } from '@italia-svg/brands'
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import { assetSvg, drawableSvg, type Appearance } from '../lib/appearance'
import { encodeAssetHash } from '../lib/assetShare'
import type { Asset, RasterAsset, VectorAsset } from '../lib/assets'
import { indentSvg } from '../lib/code'
import { downloadSvgPng } from '../lib/download'
import { svgToJsx } from '../lib/jsx'
import { Code } from './Code'
import { CopyButton } from './CopyButton'
import { RasterLogo } from './RasterLogo'
import { Svg } from './Svg'
import { Toast, type Feedback } from './Toast'

const formats = ['SVG', 'React JSX', 'Vue', 'CSS URI'] as const
type Format = (typeof formats)[number]
const stages = [['light', 'Chiaro'], ['dark', 'Scuro'], ['checker', 'Scacchiera']] as const
const ruler = [16, 24, 32, 48]
const geometryLicenses: Record<BrandProvenance['geometryLicense'], string> = {
  'Proprietary (no open license)': 'Nessuna licenza aperta (marchio proprietario)',
  'Public domain': 'Pubblico dominio',
  CC0: 'CC0',
  'CC0 1.0': 'CC0 1.0 (Simple Icons)',
  'Not specified': 'Non specificata',
}
const trademarkNotice = 'Marchio protetto del rispettivo titolare; solo uso nominativo.'
// Masks and clip paths must not resolve to the grid card's copy, which is not rendered while offscreen
const ownIds = (svg: string) => svg.replace(/(\sid="|url\(#|href="#)/g, '$1inspector-')
const downloadIcon = (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M12 4v11m-5-5 5 5 5-5M5 20h14" />
  </svg>
)

interface InspectorProps {
  asset: Asset
  appearance: Appearance
  official: boolean
  toast: Feedback | null
  onFeedback: (message: string) => void
  onClose: () => void
}

export function Inspector({ asset, ...props }: InspectorProps) {
  return asset.format === 'png'
    ? <RasterInspector asset={asset} onClose={props.onClose} />
    : <VectorInspector {...props} asset={asset} />
}

function useInspectorDialog() {
  const ref = useRef<HTMLDialogElement>(null)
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
  return ref
}

function RasterInspector({ asset, onClose }: { asset: RasterAsset; onClose: () => void }) {
  const ref = useInspectorDialog()
  return (
    <dialog ref={ref} className="inspector" aria-label={asset.title}
      onCancel={(event) => { event.preventDefault(); onClose() }}
      onKeyDown={(event) => { if (event.key === 'Escape') { event.preventDefault(); onClose() } }}
      onClick={(event) => event.target === event.currentTarget && onClose()}>
      <div className="inspector-inner">
        <header className="inspector-head">
          <div>
            <div className="eyebrow">Inspector / {asset.category}</div>
            <h2>{asset.title}</h2>
            <p className="meta">PNG ufficiale</p>
          </div>
          <button type="button" className="button" onClick={onClose}>Chiudi</button>
        </header>
        <div className="inspector-columns">
          <div className="inspector-preview raster-inspector-preview"><RasterLogo asset={asset} /></div>
          <div className="inspector-body">
            <p>{trademarkNotice}</p>
            <p>{geometryLicenses[brandProvenance(asset.raster).geometryLicense]}</p>
            <a href={asset.raster.source} target="_blank" rel="noreferrer">Fonte del logo</a>
            <a className="button" href={asset.pngUrl} download={`${asset.name}.png`}>{downloadIcon}Scarica PNG</a>
          </div>
        </div>
      </div>
    </dialog>
  )
}

function VectorInspector({ asset, appearance, official, toast, onFeedback, onClose }: Omit<InspectorProps, 'asset'> & { asset: VectorAsset }) {
  const ref = useInspectorDialog()
  const previewRef = useRef<HTMLDivElement>(null)
  const [format, setFormat] = useState<Format>('SVG')
  const [replay, setReplay] = useState(0)
  const [replaying, setReplaying] = useState(false)
  const [stage, setStage] = useState<(typeof stages)[number][0]>('light')
  const [sampleSize, setSampleSize] = useState<{ from: Appearance; size: number }>()
  const [exportingPng, setExportingPng] = useState(false)
  const [actualViewBox, setActualViewBox] = useState(false)
  const [monochrome, setMonochrome] = useState(false)
  const size = sampleSize?.from === appearance ? sampleSize.size : appearance.size
  const preview = { ...appearance, size }

  useLayoutEffect(() => {
    setReplaying(false)
  }, [asset, appearance, size])

  const svg = assetSvg(asset, preview)
  const uri = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
  const source = format === 'React JSX' ? svgToJsx(svg, asset.component)
    : format === 'Vue' ? `<template>\n${indentSvg(svg).replace(/^/gm, '  ')}\n</template>`
    : format === 'CSS URI' ? `.icon-${asset.name} {\n  background: center / contain no-repeat url("${uri}");\n  width: ${size}px;\n  height: ${size}px;\n}`
    : indentSvg(svg)
  const lines = source.replace(/\n$/, '').split('\n')
  const filename = format === 'React JSX' ? `${asset.component}.jsx`
    : format === 'Vue' ? `${asset.component}.vue`
    : `${asset.name}.${format === 'CSS URI' ? 'css' : 'svg'}`
  const bytes = new TextEncoder().encode(source).length
  const brand = asset.brand
  const monochromePreview = Boolean(brand && official && monochrome)
  const previewSvg = brand && monochromePreview
    ? drawableSvg({ ...asset, svg: brand.svg }, { ...preview, color: '' })
    : drawableSvg(asset, preview)
  const provenance = brand && brandProvenance(brand)
  const fromSimpleIcons = provenance?.provider === 'Simple Icons'
  const provider = provenance?.provider === 'Official brand asset'
    ? `Sito ufficiale (${new URL(provenance.source).hostname.replace(/^www\./, '')})`
    : provenance?.provider
  const geometryLicense = provenance && geometryLicenses[provenance.geometryLicense]
  const guidelines = brand?.guidelines
  const minWidthNote = brand?.minWidth === undefined ? null : `Larghezza minima consigliata: ${brand.minWidth}px`
  const command = `npx shadcn@latest add https://raw.githubusercontent.com/bnistor4/italia-svg/main/registry/${asset.kind}-${asset.name}.json`
  const prompt = [
    `Integra «${asset.title}» (${brand ? 'brand' : 'icona'}) nel progetto con le impostazioni seguenti.`,
    `Registry shadcn: ${command}`,
    `Import npm: ${asset.importLine}`,
    `Dimensione: ${size}px${asset.kind === 'icon' ? ` · Spessore: ${appearance.stroke}` : ''} · Colore: ${brand && official ? brand.hex : appearance.color || 'currentColor'}`,
    ...(provenance ? [
      `Fornitore geometria: ${provider}`,
      `Fonte: ${provenance.source}`,
      `Licenza geometria: ${geometryLicense}`,
      `Avviso marchio: ${trademarkNotice}`,
      ...(guidelines ? [`Linee guida: ${guidelines}`] : []),
      ...(minWidthNote ? [minWidthNote] : []),
    ] : []),
    `SVG di riferimento:\n${svg}`,
  ].join('\n')
  const shareUrl = `${location.origin}${location.pathname}${encodeAssetHash(asset, preview, official)}`

  const downloadPng = async () => {
    setExportingPng(true)
    try {
      const previewInk = previewRef.current
        ? getComputedStyle(previewRef.current).color : ''
      const color = appearance.color || previewInk || (stage === 'dark' ? '#FFFFFF' : '#07080F')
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
          <div>
            <div className="eyebrow">Inspector / {asset.category}</div>
            <h2>{asset.title}</h2>
            {minWidthNote && <p className="meta">{minWidthNote}</p>}
          </div>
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
            <div className={`preview-sizes ${asset.kind}`} data-replay={replaying} key={replay}
              onAnimationEnd={(event) => {
                if (event.animationName === 'inspectorStrokeDraw') setReplaying(false)
              }}
              data-actual-view-box={actualViewBox} data-monochrome={monochromePreview}
              style={{ '--preview-size': `${size}px` } as CSSProperties}>
              <Svg key={String(actualViewBox)} svg={ownIds(previewSvg)} className="glyph" crop={asset.kind === 'brand' && !actualViewBox} />
            </div>
            <div className="ruler" role="group" aria-label="Dimensione anteprima ed export">
              {[...new Set([...ruler, appearance.size])].sort((a, b) => a - b).map((sample) => (
                <button className="button" key={sample} type="button" aria-pressed={size === sample}
                  onClick={() => setSampleSize({ from: appearance, size: sample })}>{sample}px</button>
              ))}
            </div>
            {brand && <div className="stage-switch" role="group" aria-label="Opzioni solo anteprima">
              <button className="button" type="button" aria-pressed={actualViewBox} onClick={() => setActualViewBox(!actualViewBox)}>Vista 1:1</button>
              {official && <button className="button" type="button" aria-pressed={monochrome} onClick={() => setMonochrome(!monochrome)}>Anteprima monocromatica</button>}
            </div>}
            {asset.kind === 'icon' && (
              <button className="button replay" type="button" onClick={() => {
                setReplay((value) => value + 1)
                setReplaying(true)
              }}>Riproduci stroke-draw</button>
            )}
          </div>
          <div className="inspector-body">
            <section className="code-panel" aria-label="Codice">
              <div className="code-head">
                <div className="format-tabs" role="group" aria-label="Formato codice">
                  {formats.map((item) => (
                    <button key={item} type="button" aria-pressed={format === item} onClick={() => setFormat(item)}>{item}</button>
                  ))}
                </div>
                <CopyButton key={format} label={`Copia ${format}`} text={source} onFeedback={onFeedback} />
              </div>
              <pre key={format} aria-label={`Codice ${format}`} tabIndex={0}><code>{lines.map((line, index) => (
                <span key={index} className="code-line"><Code line={line} />{'\n'}</span>
              ))}</code></pre>
              <div className="code-meta">
                <span>{filename}</span>
                <span>{lines.length} {lines.length === 1 ? 'riga' : 'righe'} · {bytes < 1024 ? `${bytes} B` : `${(bytes / 1024).toFixed(1)} KB`}</span>
              </div>
            </section>
            <div className="snippets">
              <div className="snippet">
                <h3 className="eyebrow">Import npm</h3>
                <code tabIndex={0} title={asset.importLine}><Code line={asset.importLine} /></code>
                <CopyButton label="Copia" describe="Copia import" text={asset.importLine} onFeedback={onFeedback} />
              </div>
              <div className="snippet">
                <h3 className="eyebrow">Registry shadcn</h3>
                <code tabIndex={0} title={command}>{command}</code>
                <CopyButton label="Copia" describe="Copia comando shadcn" text={command} onFeedback={onFeedback} />
              </div>
            </div>
            <div className="export-actions">
              <a className="button download" href={uri} download={`${asset.name}.svg`} aria-label="Scarica .svg"
                onClick={() => onFeedback('Download SVG avviato')}>
                {downloadIcon}<span>Scarica .svg<small>Vettoriale</small></span>
              </a>
              <button className="button download" type="button" aria-label="Scarica .png" disabled={exportingPng} onClick={downloadPng}>
                {downloadIcon}<span>Scarica .png<small>{size} × {size} px</small></span>
              </button>
              <CopyButton label="Copia link" text={shareUrl} onFeedback={onFeedback} />
              <CopyButton label="Copia prompt AI" describe="Copia prompt per agenti AI" text={prompt} onFeedback={onFeedback} />
            </div>
            {provenance && (
              <p className="notice">
                Fornitore geometria:{' '}
                <a href={fromSimpleIcons ? 'https://simpleicons.org' : provenance.source} target="_blank" rel="noreferrer">{provider}</a>
                {fromSimpleIcons && (
                  <> (<a href={provenance.source} target="_blank" rel="noreferrer">sito di riferimento</a>)</>
                )}
                <br />
                Licenza geometria: {geometryLicense}
                <br />
                Avviso marchio: {trademarkNotice}
                {guidelines && (
                  <>
                    <br />
                    <a href={guidelines} target="_blank" rel="noreferrer">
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
