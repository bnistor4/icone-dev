const camel = (s: string) => s.replace(/[-:]([a-z])/g, (_, c: string) => c.toUpperCase())

export const componentName = (name: string, suffix: string) => {
  const c = name.split('-').map((part) => part.charAt(0).toUpperCase() + part.slice(1)).join('')
  return `${/^\d/.test(c) ? 'Svg' : ''}${c}${suffix}`
}

/** Wraps an SVG string in a React component that forwards its props to the root element */
export function svgToJsx(svg: string, name: string): string {
  const markup = svg
    .replace(/ class=/g, ' className=')
    .replace(/ (?!data-|aria-)([a-z]+(?:[-:][a-z]+)+)=/g, (_, attr: string) => ` ${camel(attr)}=`)
    .replace(/^(<svg\b[^>]*?) stroke="[^"]*" style="stroke:var\(--italia-svg-map-stroke,\s*#fff\)"/,
      '$1 stroke="var(--italia-svg-map-stroke, #fff)"')
    .replace(/^(<svg[^>]*)>/, '$1 {...props}>')
    .replace(/></g, '>\n<')
    .split('\n')
    .map((line, i, all) => (i === 0 || i === all.length - 1 ? `    ${line}` : `      ${line}`))
    .join('\n')

  return `export function ${name}(props) {\n  return (\n${markup}\n  )\n}\n`
}
