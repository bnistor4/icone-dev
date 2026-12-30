import { useMemo } from 'react'
import type { Asset } from '../lib/assets'
import { downloadBlob, svgBlob } from '../lib/download'
import { createKits, kitSprite } from '../lib/kits'
import { CopyButton } from './CopyButton'
import { Svg } from './Svg'

export function KitsStrip({ officialBrands, onFeedback }: { officialBrands: readonly Asset[]; onFeedback: (message: string) => void }) {
  const preparedKits = useMemo(() => createKits(officialBrands).map((kit) => ({
    kit,
    sprite: kitSprite(kit),
    previews: kit.assets.slice(0, 4).map(({ id, svg }) => ({
      id,
      svg: svg.replace(/(\bid="|\bhref="#|url\(#)([^")]+)/g, `$1preview-${kit.id}-${id}-$2`),
    })),
  })), [officialBrands])
  return (
    <section aria-labelledby="kits-title">
      <div className="section-head">
        <h2 id="kits-title" tabIndex={-1}>Kits</h2><span className="meta">Raccolte pronte da usare · sprite SVG</span>
      </div>
      <div className="kits-grid">
        {preparedKits.map(({ kit, sprite, previews }) => {
          const download = () => {
            try {
              downloadBlob(svgBlob(sprite), `${kit.id}.svg`)
            } catch {
              onFeedback('Impossibile scaricare il kit')
            }
          }
          return (
            <article className="kit" key={kit.id}>
              <div className="kit-previews">
                {previews.map(({ id, svg }) => <Svg key={id} svg={svg} />)}
              </div>
              <span className="eyebrow">{kit.assets.length} asset</span>
              <h3>{kit.title}</h3>
              <p>{kit.description}</p>
              <div className="actions">
                <CopyButton label="Copia" describe={`Copia kit ${kit.title}`} text={sprite} onFeedback={onFeedback} />
                <button className="button" type="button" aria-label={`Scarica SVG kit ${kit.title}`} onClick={download}>
                  Scarica SVG
                </button>
              </div>
            </article>
          )
        })}
      </div>
      <p className="notice catalog-notice">
        I loghi restano marchi dei rispettivi titolari. Confini: ISTAT via openpolis/geojson-italy, CC BY 4.0.
      </p>
    </section>
  )
}
