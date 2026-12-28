export const normalize = (s: string) =>
  s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')

/** True when every word of the query appears somewhere in the fields */
export function matches(query: string, fields: readonly string[]): boolean {
  const haystack = normalize(fields.join(' '))
  return normalize(query)
    .split(/\s+/)
    .every((word) => haystack.includes(word))
}
