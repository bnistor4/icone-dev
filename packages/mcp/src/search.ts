export const normalize = (s: string) =>
  s.toLowerCase().normalize('NFD').replace(/\p{M}+/gu, '')
    .replace(/\b(?:[a-z]\.\s*)+[a-z]\b\.?/g, (initials) => initials.replace(/[.\s]/g, ''))
    .replace(/[’']/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ').trim()

const groups = [
  'bank banks banca banche banking bancario',
  'train trains treno treni rail railway ferrovia ferrovie ferroviario',
  'football soccer calcio pallone calciatore',
  'health healthcare salute sanita sanitario sanitaria',
  'hospital ospedale ospedali emergenza triage',
  'coffee caffe moka cappuccino',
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

const contains = (haystack: readonly string[], words: readonly string[], expand = false) =>
  words.every((word) => haystack.some((token) => token.startsWith(word))
    || (expand && synonyms.get(word)?.some((alias) => haystack.includes(alias))))

export function matches(query: string, fields: readonly string[]): boolean {
  const needle = normalize(query)
  return !needle || contains(fields.flatMap((field) => normalize(field).split(' ')), needle.split(' '), true)
}

interface SearchEntry {
  name: string
  title: string
  aliases?: readonly string[]
  tags: readonly string[]
  category: string
}

function searchRank(needle: string, words: readonly string[], entry: SearchEntry) {
  const names = [entry.name, entry.title].map(normalize)
  if (names.includes(needle)) return 0
  const aliases = (entry.aliases ?? []).map(normalize)
  if (aliases.includes(needle)) return 1
  const primary = [...names, ...aliases].flatMap((field) => field.split(' '))
  if (contains(primary, words)) return 2
  const secondary = [entry.category, ...entry.tags].flatMap((field) => normalize(field).split(' '))
  return contains([...primary, ...secondary], words, true) ? 3 : Infinity
}

export function rankSearch<T>(query: string, entries: readonly T[], describe: (entry: T) => SearchEntry): T[] {
  const needle = normalize(query)
  if (!needle) return [...entries]
  const words = needle.split(' ')
  return entries.map((entry) => ({ entry, rank: searchRank(needle, words, describe(entry)) }))
    .filter(({ rank }) => Number.isFinite(rank))
    .sort((a, b) => a.rank - b.rank)
    .map(({ entry }) => entry)
}
