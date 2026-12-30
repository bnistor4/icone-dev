export interface SvgOptions {
  fill?: string
  stroke?: string
  /** Unique prefix for path IDs when inlining multiple maps */
  idPrefix?: string
  /** Per-region fill, e.g. for choropleth maps */
  fills?: Readonly<Record<string, string>>
}

export interface MapVariantOptions extends SvgOptions {
  /** Use the simplified silhouette for small, standalone maps */
  variant?: 'detailed' | 'small'
}

interface Shape {
  readonly id: string
  readonly name: string
  readonly istatCode?: string
  readonly path: string
}

const escape = (value: string) =>
  value.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

export const renderMapSvg = (
  box: string,
  name: string,
  list: readonly Shape[],
  { fill = 'currentColor', stroke, fills, idPrefix }: SvgOptions,
  small = false,
  attribution?: string,
) => {
  const paths = list.map((r) => {
    const own = fills?.[r.id]
    const attr = own ? ` fill="${escape(own)}"` : ''
    const id = idPrefix ? `${idPrefix}-${r.id}` : r.id
    const istat = r.istatCode === undefined ? '' : ` data-istat-code="${escape(r.istatCode)}"`
    const iso = r.id.startsWith('IT-') ? ` data-iso="${escape(r.id)}"` : ''
    return `<path id="${escape(id)}" data-name="${escape(r.name)}"${istat}${iso}${attr} d="${escape(r.path)}"/>`
  })
  const outline = stroke === undefined && !small
    ? ' stroke="#fff" style="stroke:var(--italia-svg-map-stroke,#fff)"'
    : stroke === undefined ? '' : ` stroke="${escape(stroke)}"`
  const border = outline ? `${outline} stroke-width="${small ? 1 : 0.35}" stroke-linejoin="round"` : ''
  const title = escape(name)
  const metadata = attribution ? `<metadata>${escape(attribution)}</metadata>` : ''
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${escape(box)}" role="img" aria-label="${title}" fill="${escape(fill)}" fill-rule="evenodd"${border}><title>${title}</title>${metadata}${paths.join('')}</svg>`
}
