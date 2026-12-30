import { italySvg } from '@italia-svg/maps'
import { iconAssets, type Asset } from './assets'

interface KitAsset {
  id: string
  svg: string
}

export interface Kit {
  id: string
  title: string
  description: string
  assets: readonly KitAsset[]
}

const mapAttribution = 'Region geometry © ISTAT (https://www.istat.it/), published by openpolis/geojson-italy '
  + '(https://github.com/openpolis/geojson-italy), licensed CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/). '
  + 'Modified: simplified, small islands removed, reprojected to Web Mercator.'

export function createKits(officialBrands: readonly Asset[]): readonly Kit[] {
  function pick(kind: 'icon' | 'brand', ...names: string[]): KitAsset[] {
    const catalog = kind === 'icon' ? iconAssets : officialBrands
    return names.map((name) => {
      const asset = catalog.find((entry) => entry.name === name)
      if (!asset) throw new Error(`Missing kit asset: ${kind}/${name}`)
      return { id: `${kind}-${name}`, svg: asset.svg }
    })
  }

  return [
  {
    id: 'checkout-italia',
    title: 'Checkout Italia',
    description: 'Metodi di pagamento, carrello e ricevuta per il checkout.',
    assets: [
      ...pick('brand', 'bancomat', 'nexi', 'satispay', 'postepay'),
      ...pick('icon', 'carrello-spesa', 'carta-di-credito', 'pos-terminale', 'scontrino'),
    ],
  },
  {
    id: 'pa-spid',
    title: 'PA & SPID',
    description: 'Identità digitale, accesso e pagamenti per i servizi pubblici.',
    assets: [
      ...pick('brand', 'spid'),
      ...pick('icon', 'cie', 'pagopa', 'spid-access', 'pec', 'firma-digitale', 'codice-fiscale'),
    ],
  },
  {
    id: 'serie-a',
    title: 'Serie A',
    description: 'Una selezione di club e icone per raccontare il calcio italiano.',
    assets: [
      ...pick('brand', 'ac-milan', 'inter', 'juventus', 'napoli-calcio'),
      ...pick('icon', 'football', 'stadio-calcio', 'scudetto', 'tabellone-calcio'),
    ],
  },
  {
    id: 'regioni-italia',
    title: "Regioni d’Italia",
    description: 'La mappa delle 20 regioni con simboli del territorio.',
    assets: [{ id: 'map-italia', svg: italySvg() }, ...pick('icon', 'flag', 'dolomiti', 'vesuvio', 'trullo', 'nuraghe')],
  },
  ]
}

export function kitSprite(kit: Kit): string {
  const symbols = kit.assets.map(({ id, svg }) => svg
    .replace(/^<svg\b([^>]*)>/, (_, attributes: string) =>
      `<symbol id="${id}"${attributes.replace(/ (?:xmlns|width|height|role)="[^"]*"/g, '')}>`)
    .replace(/<\/svg>$/, '</symbol>'))
  const attribution = kit.assets.some(({ id }) => id.startsWith('map-')) ? `<!-- ${mapAttribution} -->` : ''
  return `<svg xmlns="http://www.w3.org/2000/svg">${attribution}<defs>${symbols.join('')}</defs></svg>`
}
