import type { RasterAsset } from '../lib/assets'

export function RasterLogo({ asset }: { asset: RasterAsset }) {
  return (
    <span className="raster-logo" data-backing={asset.raster.backdrop ?? 'light'}>
      <img src={asset.pngUrl} alt={asset.title} />
    </span>
  )
}
