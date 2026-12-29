export type MacroAreaId = 'nord-ovest' | 'nord-est' | 'centro' | 'sud' | 'isole'

export interface RegionalCapital {
  readonly name: string
  /** Six-digit ISTAT municipality code, including leading zeroes */
  readonly istatCode: string
  /** WGS84 latitude in decimal degrees */
  readonly latitude: number
  /** WGS84 longitude in decimal degrees */
  readonly longitude: number
}

export const macroAreaData = [
  { id: 'nord-ovest', istatCode: '1', name: 'Nord-Ovest' },
  { id: 'nord-est', istatCode: '2', name: 'Nord-Est' },
  { id: 'centro', istatCode: '3', name: 'Centro' },
  { id: 'sud', istatCode: '4', name: 'Sud' },
  { id: 'isole', istatCode: '5', name: 'Isole' },
] as const satisfies readonly { id: MacroAreaId; istatCode: string; name: string }[]

export const territoryByRegionCode = {
  '01': { macroArea: 'nord-ovest', capital: { name: 'Torino', istatCode: '001272', latitude: 45.06911, longitude: 7.67251 } },
  '02': { macroArea: 'nord-ovest', capital: { name: 'Aosta', istatCode: '007003', latitude: 45.73768, longitude: 7.31721 } },
  '03': { macroArea: 'nord-ovest', capital: { name: 'Milano', istatCode: '015146', latitude: 45.47407, longitude: 9.17946 } },
  '04': { macroArea: 'nord-est', capital: { name: 'Trento', istatCode: '022205', latitude: 46.06913, longitude: 11.12513 } },
  '05': { macroArea: 'nord-est', capital: { name: 'Venezia', istatCode: '027042', latitude: 45.43713, longitude: 12.33262 } },
  '06': { macroArea: 'nord-est', capital: { name: 'Trieste', istatCode: '032006', latitude: 45.64309, longitude: 13.79025 } },
  '07': { macroArea: 'nord-ovest', capital: { name: 'Genova', istatCode: '010025', latitude: 44.40385, longitude: 8.97815 } },
  '08': { macroArea: 'nord-est', capital: { name: 'Bologna', istatCode: '037006', latitude: 44.50219, longitude: 11.34992 } },
  '09': { macroArea: 'centro', capital: { name: 'Firenze', istatCode: '048017', latitude: 43.77985, longitude: 11.24568 } },
  '10': { macroArea: 'centro', capital: { name: 'Perugia', istatCode: '054039', latitude: 43.10638, longitude: 12.37085 } },
  '11': { macroArea: 'centro', capital: { name: 'Ancona', istatCode: '042002', latitude: 43.56738, longitude: 13.51492 } },
  '12': { macroArea: 'centro', capital: { name: 'Roma', istatCode: '058091', latitude: 41.89092, longitude: 12.51052 } },
  '13': { macroArea: 'sud', capital: { name: "L'Aquila", istatCode: '066049', latitude: 42.35771, longitude: 13.39295 } },
  '14': { macroArea: 'sud', capital: { name: 'Campobasso', istatCode: '070006', latitude: 41.55927, longitude: 14.66806 } },
  '15': { macroArea: 'sud', capital: { name: 'Napoli', istatCode: '063049', latitude: 40.85538, longitude: 14.24459 } },
  '16': { macroArea: 'sud', capital: { name: 'Bari', istatCode: '072006', latitude: 41.11176, longitude: 16.85742 } },
  '17': { macroArea: 'sud', capital: { name: 'Potenza', istatCode: '076063', latitude: 40.64169, longitude: 15.80802 } },
  '18': { macroArea: 'sud', capital: { name: 'Catanzaro', istatCode: '079023', latitude: 38.82759, longitude: 16.62196 } },
  '19': { macroArea: 'isole', capital: { name: 'Palermo', istatCode: '082053', latitude: 38.13122, longitude: 13.33588 } },
  '20': { macroArea: 'isole', capital: { name: 'Cagliari', istatCode: '092009', latitude: 39.23042, longitude: 9.11929 } },
} as const satisfies Record<string, { macroArea: MacroAreaId; capital: RegionalCapital }>
