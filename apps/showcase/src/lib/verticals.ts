import type { AssetSummary } from './assets'

export const verticals = [
  'Pagamenti & PA', 'Trasporti', 'Food & DOP', 'Sport', 'Territorio',
  'Media & Cultura', 'Sanità', 'Finanza', 'Startup italiane', 'Marchi & Lifestyle',
] as const
export type Vertical = (typeof verticals)[number]

const iconCategories: Readonly<Record<string, Vertical>> = {
  'Food & DOP': 'Food & DOP',
  'Landmarks & Architettura': 'Territorio',
  'Fintech & PA': 'Pagamenti & PA',
  'Pubblica Amministrazione': 'Pagamenti & PA',
  'Trasporti & Segnaletica stradale': 'Trasporti',
  'Trasporti Locali': 'Trasporti',
  'Cultura & Sport': 'Sport',
  'Natura & Territorio': 'Territorio',
  'Vita quotidiana & E-commerce': 'Marchi & Lifestyle',
  'Sanità & Farmacia': 'Sanità',
  'Università & Scuola': 'Media & Cultura',
  'Turismo & Balneare': 'Territorio',
  'Agricoltura & Vino DOP': 'Food & DOP',
  'Artigianato & Moda': 'Marchi & Lifestyle',
  'Casa & Ufficio': 'Marchi & Lifestyle',
  'Segnaletica Stradale & Ferroviaria': 'Trasporti',
  'Enogastronomia Regionale': 'Food & DOP',
  'Festività & Tradizioni': 'Media & Cultura',
  'Meteo & Ambiente': 'Territorio',
  'Pagamenti & E-commerce': 'Pagamenti & PA',
  'Energia & Utenze': 'Territorio',
  'Sanità Digitale': 'Sanità',
  'Lavoro & Previdenza': 'Pagamenti & PA',
  'Accessibilità': 'Pagamenti & PA',
}

const brandCategories: Readonly<Record<string, Vertical>> = {
  Energia: 'Marchi & Lifestyle',
  Sport: 'Sport',
  Alimentari: 'Food & DOP',
  Trasporti: 'Trasporti',
  Media: 'Media & Cultura',
  Turismo: 'Territorio',
  Design: 'Marchi & Lifestyle',
  Sanità: 'Sanità',
  'Digital Health': 'Sanità',
  Medtech: 'Sanità',
  Biotech: 'Sanità',
  Motori: 'Trasporti',
  Tech: 'Marchi & Lifestyle',
  Moda: 'Marchi & Lifestyle',
  PA: 'Pagamenti & PA',
  GDO: 'Food & DOP',
  Finanza: 'Finanza',
  Pagamenti: 'Pagamenti & PA',
  Università: 'Media & Cultura',
  Corrieri: 'Trasporti',
  Telco: 'Marchi & Lifestyle',
}

const iconOverrides: Readonly<Record<string, Vertical>> = {
  iban: 'Finanza', assegno: 'Finanza', 'busta-paga': 'Finanza',
  gondola: 'Trasporti', 'valigia-viaggio': 'Trasporti',
  'pacco-spedizione': 'Trasporti', 'corriere-espresso': 'Trasporti',
  passaporto: 'Pagamenti & PA', 'cassetta-postale': 'Pagamenti & PA',
  'carrello-spesa': 'Pagamenti & PA',
  flag: 'Territorio', agriturismo: 'Territorio',
  'menu-ristorante': 'Food & DOP', 'mercato-rionale': 'Food & DOP',
  'bici-da-corsa': 'Sport',
}

const cultureIcons = new Set([
  'teatro-opera', 'mandolino', 'violino', 'cinema-pellicola', 'scultura-classica', 'tavolozza-arte',
  'libro-antico', 'carnival-mask', 'ciak-cinema', 'proiettore-cinema', 'maschere-teatro', 'palco-opera',
  'spartito-musicale', 'bacchetta-direttore', 'pianoforte-coda', 'fisarmonica',
])

const brandOverrides: Readonly<Record<string, Vertical>> = {
  spid: 'Pagamenti & PA', namirial: 'Pagamenti & PA', 'poste-italiane': 'Pagamenti & PA',
  mooneygo: 'Trasporti', 'costa-crociere': 'Trasporti', enav: 'Trasporti',
  amplifon: 'Sanità', dedalus: 'Sanità',
  'biennale-venezia': 'Media & Cultura', 'museo-egizio': 'Media & Cultura',
  ambrosiana: 'Media & Cultura', 'teatro-ariston': 'Media & Cultura',
  'cappella-sansevero': 'Media & Cultura', uffizi: 'Media & Cultura',
  musixmatch: 'Media & Cultura', ticketone: 'Media & Cultura', siae: 'Media & Cultura',
  delonghi: 'Food & DOP', saeco: 'Food & DOP', ovs: 'Marchi & Lifestyle',
}

export const mapVertical: Vertical = 'Territorio'

/** Categories an asset belongs to besides its sector */
export function extraVerticals({ kind, tags }: AssetSummary): Vertical[] {
  return kind === 'brand' && tags.includes('startup italiana') ? ['Startup italiane'] : []
}

export const assetVerticals = (asset: AssetSummary): Vertical[] => [assetVertical(asset), ...extraVerticals(asset)]

export function assetVertical({ kind, name, category }: AssetSummary): Vertical {
  if (kind === 'icon') {
    if (cultureIcons.has(name)) return 'Media & Cultura'
    return iconOverrides[name] ?? iconCategories[category] ?? 'Marchi & Lifestyle'
  }
  if (category === 'Turismo' && name.endsWith('-airport')) return 'Trasporti'
  return brandOverrides[name] ?? brandCategories[category] ?? 'Marchi & Lifestyle'
}
