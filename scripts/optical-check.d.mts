export interface IconSource {
  slug: string
  svg: string
}

export interface OpticalFinding {
  check: 'grid' | 'clogging' | 'similarity'
  slugs: string[]
  metric: string
  value: number
  detail: string
}

export function readIconSources(directory: string): IconSource[]
export function checkIcons(sources: IconSource[]): OpticalFinding[]
export function withoutBaseline(findings: OpticalFinding[], baseline: Omit<OpticalFinding, 'detail'>[]): OpticalFinding[]
