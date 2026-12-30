import { downloadBlob, svgBlob } from '../lib/download'
import { svgToJsx } from '../lib/jsx'
import { CopyButton } from './CopyButton'

interface Props {
  label: string
  svg: string
  component: string
  filename: string
  onFeedback: (message: string) => void
}

export function MapSvgActions({ label, svg, component, filename, onFeedback }: Props) {
  return (
    <div className="actions map-shape-actions">
      <CopyButton label={`SVG ${label}`} text={svg} onFeedback={onFeedback} />
      <CopyButton label={`JSX ${label}`} text={() => svgToJsx(svg, component)} onFeedback={onFeedback} />
      <button type="button" className="button" onClick={() => {
        try {
          downloadBlob(svgBlob(svg), filename)
        } catch {
          onFeedback('Impossibile scaricare la mappa SVG')
        }
      }}>Scarica SVG</button>
    </div>
  )
}
