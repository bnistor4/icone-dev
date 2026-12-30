import type { AssetType } from './catalog.js'

const camel = (value: string) => value.replace(/[-:]([a-z0-9])/g, (_, c: string) => c.toUpperCase())

export function componentName(name: string, type: AssetType | 'italy'): string {
  const pascal = camel(`-${name}`)
  const suffix = { icon: 'Icon', brand: 'Logo', region: 'Region', 'macro-area': 'MacroArea', province: 'Province', island: 'Island', italy: 'Map' }[type]
  return `${/^\d/.test(pascal) ? 'Svg' : ''}${pascal}${suffix}`
}

const indent = (markup: string, pad: string) =>
  markup
    .replace(/></g, '>\n<')
    .split('\n')
    .map((line, i, all) => (i === 0 || i === all.length - 1 ? pad : `${pad}  `) + line)
    .join('\n')

const spreadOnRoot = (svg: string, spread: string) => svg.replace(/^(<svg[^>]*)>/, `$1 ${spread}>`)

/** A typed React component that forwards its props to the root element */
export function reactSnippet(svg: string, name: string): string {
  const jsx = svg
    .replace(/ class=/g, ' className=')
    .replace(/ (?!data-|aria-)([a-z]+(?:[-:][a-z]+)+)=/g, (_, attr: string) => ` ${camel(attr)}=`)
    .replace(/^(<svg\b[^>]*?) stroke="[^"]*" style="stroke:var\(--italia-svg-map-stroke,\s*#fff\)"/,
      '$1 stroke="var(--italia-svg-map-stroke, #fff)"')

  return `import type { SVGProps } from 'react'

export function ${name}(props: SVGProps<SVGSVGElement>) {
  return (
${indent(spreadOnRoot(jsx, '{...props}'), '    ')}
  )
}
`
}

/** A single-file component; Vue passes attributes on to the root element by itself */
export const vueSnippet = (svg: string): string => `<template>
${indent(svg, '  ')}
</template>
`

/** A Svelte 5 component that forwards its props to the root element */
export const svelteSnippet = (svg: string): string => `<script>
  let { ...props } = $props()
</script>

${indent(spreadOnRoot(svg, '{...props}'), '')}
`
