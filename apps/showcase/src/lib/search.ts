export const normalize = (s: string) =>
  s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')

const groups = [
  'bank banks banca banche banking bancario',
  'train trains treno treni rail railway ferrovia ferrovie ferroviario',
  'football soccer calcio pallone calciatore',
  'health healthcare salute sanita sanitario sanitaria',
  'hospital ospedale ospedali emergenza triage',
  'coffee caffe moka espresso cappuccino',
  'payment payments pagamento pagamenti checkout pos pagopa',
  'food alimentari cibo cucina gastronomia',
  'wine vino vini enologia',
  'pizza pizzeria',
  'car cars auto automobile automobili',
  'flag bandiera bandiere tricolore',
  'church chiesa cattedrale duomo basilica',
  'mountain mountains montagna montagne alpi dolomiti',
  'sea mare marittimo mediterraneo',
  'tax taxes tasse tributi imposta fiscale',
  'post mail postal posta postale',
  'ticket tickets biglietto biglietti',
  'shield shields scudo scudetto',
  'map maps mappa mappe cartina',
  'region regions regione regioni',
  'shopping spesa acquisti carrello',
  'media stampa press giornale quotidiano',
  'tv television televisione televisivo',
  'energy energia energetico',
  'telecom telecommunications telecomunicazioni telco telefonia',
  'fashion moda sartoria abbigliamento',
  'luxury lusso',
  'insurance assicurazione assicurazioni',
  'airport aeroporto aeroporti',
  'university universita ateneo',
  'pharmacy farmacia farmacie',
  'sports sport sportivo',
]

const synonyms = new Map(groups.flatMap((group) => {
  const words = group.split(' ')
  return words.map((word) => [word, words] as const)
}))

/** True when every query word or one of its equivalents appears in the fields */
export function matches(query: string, fields: readonly string[]): boolean {
  const haystack = normalize(fields.join(' '))
  const words = new Set(haystack.split(/[^\p{L}\p{N}]+/u))
  return normalize(query)
    .split(/\s+/)
    .every((word) => haystack.includes(word) || synonyms.get(word)?.some((alias) => words.has(alias)))
}
