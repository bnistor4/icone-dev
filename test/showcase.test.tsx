// @vitest-environment jsdom
import { brands } from '@italia-svg/brands'
import { icons } from '@italia-svg/icons'
import { italySvg } from '@italia-svg/maps'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createElement, isValidElement, type FC, type ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import ts from 'typescript'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { App } from '../apps/showcase/src/App'
import { componentName, svgToJsx } from '../apps/showcase/src/lib/jsx'
import { matches } from '../apps/showcase/src/lib/search'

afterEach(cleanup)
beforeEach(() => {
  localStorage.clear()
  history.replaceState(null, '', '#all')
  document.documentElement.dataset.theme = 'light'
})

const compile = (jsx: string, name: string) => {
  const { outputText, diagnostics } = ts.transpileModule(jsx, {
    reportDiagnostics: true,
    compilerOptions: { jsx: ts.JsxEmit.React, module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
  })
  expect(diagnostics).toEqual([])
  return new Function('React', `${outputText.replace('export function', 'function')}; return ${name}`)({
    createElement,
  }) as (props: object) => ReactNode
}

describe('svgToJsx', () => {
  const all = [...icons, ...brands, { name: 'italy', svg: italySvg() }]

  it.each(all)('$name compiles to a component that renders and forwards props', ({ name, svg }) => {
    const component = componentName(name, 'Icon')
    const Component = compile(svgToJsx(svg, component), component)
    expect(isValidElement(Component({}))).toBe(true)
    const html = renderToStaticMarkup(createElement(Component as FC<{ className: string }>, { className: 'x' }))
    expect(html).toMatch(/^<svg [^>]*class="x"/)
  })

  it('camel-cases presentation attributes', () => {
    const jsx = svgToJsx(icons[0].svg, 'A')
    expect(jsx).toContain('strokeWidth="2"')
    expect(jsx).not.toContain('stroke-width')
  })

  it('keeps data attributes', () => {
    expect(svgToJsx(italySvg(), 'A')).toContain('data-name=')
  })
})

describe('search', () => {
  it('ignores case, accents and word order', () => {
    expect(matches('CITTA alta', ['Alta velocità', 'Città'])).toBe(true)
    expect(matches('pizza roma', ['pizza'])).toBe(false)
    expect(matches('', ['anything'])).toBe(true)
  })
})

describe('showcase', () => {
  const user = () => userEvent.setup()

  it('filters instantly across icons, brands and regions', async () => {
    const u = user()
    render(<App />)
    await u.type(screen.getByLabelText('Cerca'), 'ferrari')
    expect(screen.getByLabelText('Anteprima Ferrari')).toBeDefined()
    expect(screen.queryByLabelText('Anteprima Pizza')).toBeNull()
    expect(screen.queryByText('Mappa delle regioni')).toBeNull()

    await u.clear(screen.getByLabelText('Cerca'))
    await u.type(screen.getByLabelText('Cerca'), 'toscana')
    expect(screen.getByRole('button', { name: 'Toscana', pressed: false })).toBeDefined()

    await u.clear(screen.getByLabelText('Cerca'))
    await u.type(screen.getByLabelText('Cerca'), 'zzzz')
    expect(screen.getByText(/Nessun risultato/)).toBeDefined()
  })

  it('copies SVG and JSX in one click', async () => {
    const u = user()
    render(<App />)
    Object.defineProperty(window, 'isSecureContext', { value: true, configurable: true })
    await u.click(screen.getByLabelText('Copia SVG Pizza'))
    expect(await navigator.clipboard.readText()).toBe(icons.find((i) => i.name === 'pizza')!.svg)
    await u.click(screen.getByLabelText('Copia JSX Pizza'))
    expect(await navigator.clipboard.readText()).toContain('export function PizzaIcon(props)')
  })

  it('copies brands in the official colour unless turned off', async () => {
    const u = user()
    render(<App />)
    await u.click(screen.getByLabelText('Copia SVG Ferrari'))
    expect(await navigator.clipboard.readText()).toContain('fill="#D40000"')
    await u.click(screen.getByLabelText('Colori ufficiali'))
    await u.click(screen.getByLabelText(/Copia SVG Ferrari/))
    expect(await navigator.clipboard.readText()).toContain('fill="currentColor"')
  })

  it('toggles and remembers the theme', async () => {
    render(<App />)
    await user().click(screen.getByRole('button', { name: /Scuro/ }))
    expect(document.documentElement.dataset.theme).toBe('dark')
    expect(localStorage.getItem('theme')).toBe('dark')
  })

  it('selects a region on the map by click and keyboard', () => {
    const { container } = render(<App />)
    const map = within(screen.getByRole('group', { name: 'Mappa delle regioni italiane' }))
    fireEvent.click(map.getByRole('button', { name: 'Lazio' }))
    expect(screen.getByRole('heading', { name: 'Lazio' })).toBeDefined()
    fireEvent.keyDown(map.getByRole('button', { name: 'Veneto' }), { key: 'Enter' })
    expect(screen.getByText(/ISO IT-34/)).toBeDefined()
    expect(container.querySelector('path[data-region="IT-34"]')?.classList).toContain('is-selected')
  })

  it('shows light and dark previews in the detail dialog', async () => {
    render(<App />)
    await user().click(screen.getByLabelText('Anteprima Moka'))
    expect(screen.getByText('Chiaro')).toBeDefined()
    expect(screen.getByText('Scuro')).toBeDefined()
  })
})
