import { useEffect, useRef } from 'react'
import type { Asset } from '../lib/assets'
import { svgToJsx } from '../lib/jsx'
import { CopyButton } from './CopyButton'
import { Svg } from './Svg'

const download = (name: string, svg: string) =>
  `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}#${name}`

export function AssetDialog({ asset, onClose }: { asset: Asset; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    ref.current?.showModal?.()
  }, [])

  const jsx = svgToJsx(asset.svg, asset.component)

  return (
    <dialog
      ref={ref}
      className="dialog"
      aria-label={asset.title}
      onClose={onClose}
      onClick={(event) => event.target === event.currentTarget && onClose()}
    >
      <div className="dialog-body">
        <header>
          <h2>{asset.title}</h2>
          <button type="button" className="button" onClick={onClose}>
            Chiudi
          </button>
        </header>
        <div className={`previews ${asset.kind}`}>
          <figure className="swatch light">
            <Svg svg={asset.svg} className="glyph" />
            <figcaption>Chiaro</figcaption>
          </figure>
          <figure className="swatch dark">
            <Svg svg={asset.svg} className="glyph" />
            <figcaption>Scuro</figcaption>
          </figure>
        </div>
        <div className="actions">
          <CopyButton label="Copia SVG" text={asset.svg} />
          <CopyButton label="Copia JSX" text={jsx} />
          <CopyButton label="Copia import" text={asset.importLine} />
          <a className="button" href={download(asset.name, asset.svg)} download={`${asset.name}.svg`}>
            Scarica
          </a>
        </div>
        <pre>
          <code>{jsx}</code>
        </pre>
        {asset.brand && (
          <p className="notice">
            {asset.title} è un marchio del rispettivo titolare. Geometria da Simple Icons (CC0); fonte:{' '}
            <a href={asset.brand.source} target="_blank" rel="noreferrer">
              sito di riferimento
            </a>
            {asset.brand.guidelines && (
              <>
                {' · '}
                <a href={asset.brand.guidelines} target="_blank" rel="noreferrer">
                  linee guida
                </a>
              </>
            )}
          </p>
        )}
      </div>
    </dialog>
  )
}
