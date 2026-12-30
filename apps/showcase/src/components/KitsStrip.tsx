import { useEffect, useMemo, useState } from 'react'
import type { Asset } from '../lib/assets'
import { downloadBlob, svgBlob } from '../lib/download'
import { createKits, kitSprite, type Kit } from '../lib/kits'
import { CopyButton } from './CopyButton'
import { Svg } from './Svg'
import { Toast, type Feedback } from './Toast'

function KitCard({ kit, sprite, previews }: {
  kit: Kit
  sprite: string
  previews: readonly { id: string; svg: string }[]
}) {
  const [status, setStatus] = useState<'idle' | 'copied' | 'failed'>('idle')
  const [feedback, setFeedback] = useState<Feedback | null>(null)
  const filename = `${kit.id}.svg`
  const iconCount = `${kit.assets.length} icone`
  const onFeedback = (message: string) => setFeedback((previous) => ({ message, id: (previous?.id ?? 0) + 1 }))

  useEffect(() => {
    if (status === 'idle') return
    const timer = setTimeout(() => setStatus('idle'), 1500)
    return () => clearTimeout(timer)
  }, [status])

  useEffect(() => {
    if (!feedback) return
    const timer = setTimeout(() => setFeedback(null), 2400)
    return () => clearTimeout(timer)
  }, [feedback])

  const download = () => {
    try {
      downloadBlob(svgBlob(sprite), filename)
    } catch {
      setStatus('failed')
      onFeedback(`Impossibile scaricare ${filename}`)
      return
    }
    setStatus('copied')
    onFeedback(`Scaricato ${filename} (${iconCount})`)
  }

  return (
    <article className="kit">
      <div className="kit-previews">
        {previews.map(({ id, svg }) => <Svg key={id} svg={svg} />)}
      </div>
      <p className="kit-meta">{iconCount} · {filename}</p>
      <h3>{kit.title}</h3>
      <p>{kit.description}</p>
      <div className="actions">
        <CopyButton label="Copia SVG" describe={`Copia SVG ${kit.title}`} text={sprite}
          onFeedback={onFeedback} feedbackMessage={`Copiato ${kit.title} (${iconCount} SVG)`} />
        <button className={`button ${status}`} type="button" aria-label={`Scarica .svg (${filename}, ${kit.title})`} onClick={download}>
          <span>{status === 'idle' ? 'Scarica .svg' : status === 'copied' ? 'Scaricato ✓' : 'Errore'}</span>
        </button>
      </div>
      <Toast feedback={feedback} inline />
    </article>
  )
}

export function KitsStrip({ officialBrands }: { officialBrands: readonly Asset[] }) {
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
      <div className="kits-grid">
        {preparedKits.map(({ kit, sprite, previews }) => (
          <KitCard key={kit.id} {...{ kit, sprite, previews }} />
        ))}
      </div>
      <p className="notice catalog-notice">
        I loghi restano marchi dei rispettivi titolari. Confini: ISTAT via openpolis/geojson-italy, CC BY 4.0.
      </p>
    </>
  )
}
