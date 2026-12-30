// A selector is an ISTAT municipality code, optionally with a bounding box
// for the centers of its separate polygon components: west, south, east, north.
const elba = ['049003', '049004', '049010', '049011', '049013', '049014', '049021']
const ischia = ['063007', '063019', '063031', '063037', '063038', '063078']
const procida = ['063061']

export const islandSources = [
  {
    slug: 'elba', name: "Isola d'Elba", kind: 'island',
    members: elba.map((code) => [code, [10, 42.68, 10.6, 42.91]]),
    aliases: ['Elba', 'Portoferraio', "Campo nell'Elba", 'Capoliveri', 'Marciana', 'Marciana Marina', 'Porto Azzurro', 'Rio'],
  },
  {
    slug: 'arcipelago-toscano', name: 'Arcipelago Toscano', kind: 'archipelago',
    members: [
      ...elba, '049005', '053012',
      ['049009', [9.85, 43.40, 9.95, 43.46]],
      ['049012', [10.48, 42.92, 10.51, 42.95]],
      ['053011', [10.87, 42.55, 10.91, 42.59]],
      ['053016', [11.19, 42.37, 11.23, 42.39]],
    ],
    aliases: ['Elba', 'Capraia', 'Isola del Giglio', 'Giglio', 'Montecristo', 'Pianosa', 'Giannutri', 'Gorgona', 'Palmaiola', 'Scoglietto di Portoferraio'],
  },
  {
    slug: 'ischia', name: 'Ischia', kind: 'island', members: ischia,
    aliases: ['Isola di Ischia', "Barano d'Ischia", 'Casamicciola Terme', 'Forio', 'Lacco Ameno', 'Serrara Fontana'],
  },
  { slug: 'capri', name: 'Capri', kind: 'island', members: ['063004', '063014'], aliases: ['Isola di Capri', 'Anacapri', 'Faraglioni di Capri'] },
  { slug: 'procida', name: 'Procida', kind: 'island', members: procida, aliases: ['Isola di Procida', 'Vivara'] },
  {
    slug: 'isole-flegree', name: 'Isole Flegree', kind: 'archipelago', members: [...ischia, ...procida, 'nisida'],
    aliases: ['Arcipelago Flegreo', 'Ischia', 'Procida', 'Vivara', 'Nisida'],
  },
  {
    slug: 'isole-eolie', name: 'Isole Eolie', kind: 'archipelago', members: ['083037', '083041', '083043', '083087'],
    aliases: ['Arcipelago delle Eolie', 'Isole Lipari', 'Lipari', 'Salina', 'Vulcano', 'Stromboli', 'Filicudi', 'Alicudi', 'Panarea', 'Leni', 'Malfa', 'Santa Marina Salina'],
  },
  {
    slug: 'isole-egadi', name: 'Isole Egadi', kind: 'archipelago', members: ['081009'],
    aliases: ['Arcipelago delle Egadi', 'Favignana', 'Levanzo', 'Marettimo', 'Formica', 'Maraone'],
  },
  {
    slug: 'isole-pelagie', name: 'Isole Pelagie', kind: 'archipelago', members: ['084020'],
    aliases: ['Arcipelago delle Pelagie', 'Lampedusa', 'Linosa', 'Lampione', 'Lampedusa e Linosa'],
  },
  { slug: 'pantelleria', name: 'Pantelleria', kind: 'island', members: ['081014'], aliases: ['Isola di Pantelleria'] },
  { slug: 'ustica', name: 'Ustica', kind: 'island', members: ['082075'], aliases: ['Isola di Ustica'] },
  {
    slug: 'isole-pontine', name: 'Isole Pontine', kind: 'archipelago', members: ['059018', '059033'],
    aliases: ['Isole Ponziane', 'Arcipelago Pontino', 'Ponza', 'Ventotene', 'Palmarola', 'Zannone', 'Santo Stefano', 'Gavi'],
  },
  {
    slug: 'isole-tremiti', name: 'Isole Tremiti', kind: 'archipelago', members: ['071026'],
    aliases: ['Arcipelago delle Tremiti', 'San Domino', 'San Nicola', 'Capraia di Tremiti', 'Pianosa delle Tremiti', 'Cretaccio'],
  },
  {
    slug: 'la-maddalena', name: 'Arcipelago della Maddalena', kind: 'archipelago',
    members: [['113012', [9.31, 41.15, 9.54, 41.34]]],
    aliases: ['La Maddalena', 'Isole della Maddalena', 'Caprera', 'Spargi', 'Spargiotto', 'Budelli', 'Razzoli', 'Santa Maria', 'Santo Stefano'],
  },
  {
    slug: 'sant-antioco', name: "Sant'Antioco", kind: 'island',
    members: ['119002', ['sant-antioco', [8.34, 38.95, 8.47, 39.12]]],
    aliases: ["Isola di Sant'Antioco", 'Calasetta'],
  },
  { slug: 'san-pietro', name: 'Isola di San Pietro', kind: 'island', members: ['119004'], aliases: ['San Pietro', 'Carloforte'] },
  {
    slug: 'asinara', name: 'Asinara', kind: 'island', members: [['112045', [8.19, 40.96, 8.37, 41.14]]],
    aliases: ["Isola dell'Asinara", 'Cala Reale', 'Cala d’Oliva'],
  },
]
