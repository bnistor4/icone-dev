/** Puts every tag on its own indented line, only adding whitespace between tags */
export function indentSvg(svg: string): string {
  let depth = 0
  return svg.replace(/>\s*</g, '>\n<').split('\n').map((raw) => {
    const line = raw.trim()
    if (line.startsWith('</')) depth = Math.max(0, depth - 1)
    const indented = `${'  '.repeat(depth)}${line}`
    if (/^<[^/!?]/.test(line) && !line.endsWith('/>') && !line.includes('</')) depth++
    return indented
  }).join('\n')
}

const token = /(<\/?[A-Za-z][\w:-]*|\/?>)|("[^"]*"|(?<=from )'[^']*')|((?<![\w:-])[A-Za-z_][\w:-]*(?==["{])|(?<=^\s*)[a-z-]+(?=: ))|(\b(?:export|function|return|import|from)\b)/g
const kinds = ['code-tag', 'code-string', 'code-attr', 'code-keyword']

export function highlight(line: string): { text: string; kind?: string }[] {
  const parts: { text: string; kind?: string }[] = []
  let end = 0
  for (const match of line.matchAll(token)) {
    if (match.index > end) parts.push({ text: line.slice(end, match.index) })
    parts.push({ text: match[0], kind: kinds[match.slice(1).findIndex(Boolean)] })
    end = match.index + match[0].length
  }
  if (end < line.length) parts.push({ text: line.slice(end) })
  return parts
}
