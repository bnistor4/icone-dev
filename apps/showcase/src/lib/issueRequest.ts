export const CONTACT_EMAIL = 'bnistor4@gmail.com'
export const CONTACT_LINKEDIN = 'https://www.linkedin.com/in/bnistordev/'

const issuePage = 'https://github.com/bnistor4/italia-svg/issues/new'

export type IssueRequest = { name: string; description: string } & (
  | { kind: 'icon'; category: string; reference: string }
  | { kind: 'category'; examples: string }
)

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
  const { title, fields } = requestDetails(request)
  const params = new URLSearchParams({ template: `new-${request.kind}.yml`, title })
  for (const [id, , value] of fields) {
    if (value) params.set(id, value)
  }
  return `${issuePage}?${params}`
}

export function emailRequestUrl(request: IssueRequest): string {
  const { title, fields } = requestDetails(request)
  const body = ['Ciao, vorrei fare una proposta per Italia SVG.', '', ...fields.map(([, label, value]) =>
    value ? `${label}: ${value}` : `${label}:`,
  )].join('\n').replace(/\r?\n/g, '\r\n')
  return `mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent(title)}&body=${encodeURIComponent(body)}`
}
