export const CONTACT_EMAIL = 'bnistor4@gmail.com'
export const CONTACT_LINKEDIN = 'https://www.linkedin.com/in/bnistordev/'

const issuePage = 'https://github.com/bnistor4/italia-svg/issues/new'
const maxIssueUrlLength = 3999
export const requestFieldLimits = { name: 120, description: 1500, examples: 500, reference: 500 } as const

export type IssueRequest = { name: string; description: string } & (
  | { kind: 'icon'; category: string; reference: string }
  | { kind: 'category'; examples: string }
)

export function limitRequestName(name: string): string {
  return name.trim().slice(0, requestFieldLimits.name).replace(/[\uD800-\uDBFF]$/, '')
}

function requestDetails(request: IssueRequest) {
  const name = request.name.trim().replace(/[\r\n]+/g, ' ')
  const icon = request.kind === 'icon'
  const title = `[${icon ? 'Icona' : 'Categoria'}] ${name || (icon ? 'Nuova icona' : 'Nuova categoria')}`
  const fields = [
    ['name', icon ? 'Nome icona o brand' : 'Nome categoria', name],
    icon ? ['category', 'Categoria', request.category.trim()] : ['examples', 'Icone di esempio', request.examples.trim()],
    ['description', "Descrizione o caso d'uso", request.description.trim()],
    ...(icon ? [['reference', 'Link di riferimento', request.reference.trim()]] : []),
  ]
  return { title, fields }
}

export function issueRequestUrl(request: IssueRequest): string {
  const { title, fields } = requestDetails({ ...request, name: limitRequestName(request.name) })
  const params = new URLSearchParams({ template: `new-${request.kind}.yml`, title })
  let length = issuePage.length + 1 + params.toString().length
  for (const [id, , text] of fields) {
    const budget = maxIssueUrlLength - length - id.length - 2
    if (!text || budget <= 0) continue
    const value = boundedField(text, budget, id === 'reference')
    if (value) {
      params.set(id, value)
      length += id.length + 2 + encodedLength(value)
    }
  }
  return `${issuePage}?${params}`
}

function encodedLength(value: string): number {
  return new URLSearchParams([['', value]]).toString().length - 1
}

function boundedField(value: string, budget: number, whole: boolean): string {
  if (value.length <= budget && encodedLength(value) <= budget) return value
  if (whole) return ''

  const characters = Array.from(value.slice(0, budget + 1))
  let low = 0
  let high = characters.length
  while (low < high) {
    const mid = Math.ceil((low + high) / 2)
    if (encodedLength(characters.slice(0, mid).join('')) <= budget) low = mid
    else high = mid - 1
  }
  return characters.slice(0, low).join('')
}

export function emailRequestUrl(request: IssueRequest): string {
  const { title, fields } = requestDetails(request)
  const body = ['Ciao, vorrei fare una proposta per Italia SVG.', '', ...fields.map(([, label, value]) =>
    value ? `${label}: ${value}` : `${label}:`,
  )].join('\n').replace(/\r?\n/g, '\r\n')
  return `mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent(title)}&body=${encodeURIComponent(body)}`
}
