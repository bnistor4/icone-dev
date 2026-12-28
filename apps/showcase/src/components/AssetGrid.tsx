import type { Asset } from '../lib/assets'
import { svgToJsx } from '../lib/jsx'
import { CopyButton } from './CopyButton'
import { Svg } from './Svg'

interface Props {
  assets: Asset[]
  onOpen: (asset: Asset) => void
}

export function AssetGrid({ assets, onOpen }: Props) {
  return (
    <ul className="grid">
      {assets.map((asset) => (
        <li key={`${asset.kind}-${asset.name}`} className={`card ${asset.kind}`}>
          <button type="button" className="preview" onClick={() => onOpen(asset)} aria-label={`Anteprima ${asset.title}`}>
            <Svg svg={asset.svg} className="glyph" />
          </button>
          <p className="title">{asset.title}</p>
          <p className="meta">{asset.category}</p>
          <div className="actions">
            <CopyButton label="SVG" text={asset.svg} describe={`Copia SVG ${asset.title}`} />
            <CopyButton label="JSX" text={svgToJsx(asset.svg, asset.component)} describe={`Copia JSX ${asset.title}`} />
          </div>
        </li>
      ))}
    </ul>
  )
}
