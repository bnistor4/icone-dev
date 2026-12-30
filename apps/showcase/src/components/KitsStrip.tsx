import { useEffect, useMemo, useState } from 'react'
import type { Asset } from '../lib/assets'
import { downloadBlob, svgBlob } from '../lib/download'
import { createKits, kitSprite, type Kit } from '../lib/kits'
import { CopyButton } from './CopyButton'
import { Svg } from './Svg'

function KitCard({ kit, sprite, previews, onFeedback }: {
  kit: Kit
  sprite: string
  previews: readonly { id: string; svg: string }[]
  onFeedback: (message: string) => void
}) {
  const [status, setStatus] = useState<'idle' | 'copied' | 'failed'>('idle')
  const filename = `${kit.id}.svg`
  const symbolCount = `${kit.assets.length} simboli`

  useEffect(() => {
    if (status === 'idle') return
    const timer = setTimeout(() => setStatus('idle'), 1500)
    return () => clearTimeout(timer)
  }, [status])

  const download = () => {
    try {
      downloadBlob(svgBlob(sprite), filename)
    } catch {
      setStatus('failed')
      onFeedback(`Impossibile scaricare ${filename}`)
      return
    }
    setStatus('copied')
    onFeedback(`Scaricato ${filename} (${symbolCount})`)
  }

  return (
    <article className="kit">
      <div className="kit-previews">
        {previews.map(({ id, svg }) => <Svg key={id} svg={svg} />)}
      </div>
      <span className="meta">{symbolCount} · {filename}</span>
      <h3>{kit.title}</h3>
      <p>{kit.description}</p>
      {kit.assets[0] && <p className="kit-example"><code>{`<use href="#${kit.assets[0].id}" />`}</code></p>}
      <div className="actions">
        <CopyButton label="Copia sprite" describe={`Copia sprite SVG ${kit.title}`} text={sprite}
          onFeedback={onFeedback} feedbackMessage={`Copiato sprite ${kit.title} (${symbolCount})`} />
        <button className={`button ${status}`} type="button" aria-label={`Scarica .svg (${filename}, ${kit.title})`} onClick={download}>
          <span>{status === 'idle' ? 'Scarica .svg' : status === 'copied' ? 'Scaricato ✓' : 'Errore'}</span>
        </button>
      </div>
    </article>
  )
}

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
    <>
      <p className="notice catalog-notice">
        Ogni kit è uno sprite SVG (<code>{'<defs><symbol>'}</code>): incollalo nell’HTML o salvalo come <code>.svg</code>.
        {' '}Aperto da solo appare vuoto: usa <code>{'<use href="#id" />'}</code> dentro un elemento <code>{'<svg>'}</code> per mostrare un simbolo
        {' '}(se hai salvato il file, usa <code>nome-kit.svg#id</code> come riferimento).
      </p>
      <div className="kits-grid">
        {preparedKits.map(({ kit, sprite, previews }) => (
          <KitCard key={kit.id} {...{ kit, sprite, previews, onFeedback }} />
        ))}
      </div>
      <p className="notice catalog-notice">
        I loghi restano marchi dei rispettivi titolari. Confini: ISTAT via openpolis/geojson-italy, CC BY 4.0.
      </p>
    </>
  )
}
