// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { App } from '../apps/showcase/src/App'
import { emailRequestUrl, issueRequestUrl } from '../apps/showcase/src/lib/issueRequest'
import { verticals } from '../apps/showcase/src/lib/verticals'

beforeEach(() => {
  localStorage.clear()
  history.replaceState(null, '', '#all')
})
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

describe('request URLs', () => {
  it('prefills the matching fields for an icon without interpreting punctuation as URL parameters', () => {
    const link = new URL(issueRequestUrl({
      kind: 'icon', name: ' Caffè & città? ', category: 'Food & DOP', description: 'Prima riga\nSeconda riga',
      reference: 'https://example.org/?a=1&b=2',
    }))
    expect(link.origin + link.pathname).toBe('https://github.com/bnistor4/italia-svg/issues/new')
    expect(Object.fromEntries(link.searchParams)).toEqual({
      template: 'new-icon.yml', title: '[Icona] Caffè & città?', name: 'Caffè & città?', category: 'Food & DOP',
      description: 'Prima riga\nSeconda riga', reference: 'https://example.org/?a=1&b=2',
    })
  })

  it('prefills a category and omits blank optional fields', () => {
    const link = new URL(issueRequestUrl({ kind: 'category', name: 'Mestieri', examples: 'Fornaio, vetraio', description: ' ' }))
    expect(Object.fromEntries(link.searchParams)).toEqual({
      template: 'new-category.yml', title: '[Categoria] Mestieri', name: 'Mestieri', examples: 'Fornaio, vetraio',
    })
  })

  it('keeps even very long Unicode proposals under 4000 characters without cutting a character or a reference URL', () => {
    const name = 'A' + '🛶'.repeat(10_000)
    const description = '🗺 città & qualità? '.repeat(10_000)
    const raw = issueRequestUrl({
      kind: 'icon', name, category: 'Territorio', description, reference: 'https://example.org/' + 'a'.repeat(10_000),
    })
    const link = new URL(raw)
    const expectedName = 'A' + '🛶'.repeat(59)
    expect(raw.length).toBeLessThan(4000)
    expect(link.searchParams.get('title')).toBe(`[Icona] ${expectedName}`)
    expect(link.searchParams.get('name')).toBe(expectedName)
    expect(link.searchParams.get('category')).toBe('Territorio')
    const shortened = link.searchParams.get('description') ?? ''
    expect(shortened.length).toBeGreaterThan(0)
    expect(description.startsWith(shortened)).toBe(true)
    expect(shortened).not.toMatch(/[\uD800-\uDBFF]$/)
    expect(link.searchParams.has('reference')).toBe(false)
  })

  it('builds a useful email draft when the form is still empty', () => {
    const link = new URL(emailRequestUrl({ kind: 'category', name: '', examples: '', description: '' }))
    expect(link.protocol + link.pathname).toBe('mailto:bnistor4@gmail.com')
    expect(link.searchParams.get('subject')).toBe('[Categoria] Nuova categoria')
    expect(link.searchParams.get('body')).toContain('Ciao, vorrei fare una proposta per icone.dev.')
    expect(link.searchParams.get('body')).toContain('Nome categoria:\r\nIcone di esempio:')
  })
})

describe('showcase requests', () => {
  it('opens from the header and footer, and closes via cancel, backdrop, or the close button', async () => {
    const user = userEvent.setup()
    const { container } = render(<App />)
    const header = within(screen.getByRole('navigation', { name: 'Collegamenti' })).getByRole('button', { name: 'Richiedi icona' })
    const footer = within(container.querySelector<HTMLElement>('.site-footer')!).getByRole('button', { name: 'Richiedi icona' })
    await user.click(header)
    let dialog = screen.getByRole('dialog')
    expect((within(dialog).getByLabelText('Nome icona o brand') as HTMLInputElement).value).toBe('')
    fireEvent(dialog, new Event('cancel', { cancelable: true }))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(document.activeElement).toBe(header)
    await user.click(footer)
    dialog = screen.getByRole('dialog')
    fireEvent.click(dialog)
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(document.activeElement).toBe(footer)
    await user.click(header)
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Chiudi' }))
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('starts with the empty-search query and offers email and LinkedIn without requiring GitHub', async () => {
    const user = userEvent.setup()
    render(<App />)
    fireEvent.change(screen.getByRole('searchbox', { name: 'Cerca' }), { target: { value: 'Fontanella pubblica' } })
    expect(screen.getByRole('heading', { name: 'Nessun risultato' })).toBeDefined()
    await user.click(screen.getAllByRole('button', { name: 'Richiedi icona' }).find((button) => button.closest('.empty'))!)
    const dialog = within(screen.getByRole('dialog'))
    expect((dialog.getByLabelText('Nome icona o brand') as HTMLInputElement).value).toBe('Fontanella pubblica')
    const select = dialog.getByRole('button', { name: /^Categoria/ })
    await user.click(select)
    const listbox = dialog.getByRole('listbox', { name: /^Categoria/ })
    expect(within(listbox).getAllByRole('option').map((option) => option.textContent)).toEqual([
      'Seleziona una categoria', ...verticals, 'Altra / nuova',
    ])
    await user.click(within(listbox).getByRole('option', { name: 'Altra / nuova' }))
    const email = new URL((dialog.getByRole('link', { name: 'Email' }) as HTMLAnchorElement).href)
    expect(email.protocol + email.pathname).toBe('mailto:bnistor4@gmail.com')
    expect(email.searchParams.get('subject')).toBe('[Icona] Fontanella pubblica')
    expect(email.searchParams.get('body')).toContain('Categoria: Altra / nuova')
    expect(dialog.getByRole('link', { name: /LinkedIn/ }).getAttribute('href')).toBe('https://www.linkedin.com/in/bnistordev/')
  })

  it('validates the name and reference, then opens the selected GitHub form and gives feedback', async () => {
    const user = userEvent.setup()
    const open = vi.spyOn(window, 'open').mockReturnValue(null)
    render(<App />)
    await user.click(within(screen.getByRole('navigation', { name: 'Collegamenti' })).getByRole('button', { name: 'Richiedi icona' }))
    const dialog = within(screen.getByRole('dialog'))
    const submit = dialog.getByRole('button', { name: /Continua su GitHub/ })
    await user.click(submit)
    expect(open).not.toHaveBeenCalled()
    fireEvent.change(dialog.getByLabelText('Nome icona o brand'), { target: { value: '   ' } })
    await user.click(submit)
    expect(open).not.toHaveBeenCalled()
    fireEvent.change(dialog.getByLabelText('Nome icona o brand'), { target: { value: 'Vetraio' } })
    fireEvent.change(dialog.getByLabelText(/^Link di riferimento/), { target: { value: 'non è un link' } })
    await user.click(submit)
    expect(open).not.toHaveBeenCalled()
    await user.click(dialog.getByRole('button', { name: 'Nuova categoria' }))
    expect(dialog.queryByLabelText('Nome icona o brand')).toBeNull()
    fireEvent.change(dialog.getByLabelText('Nome categoria'), { target: { value: 'Mestieri' } })
    fireEvent.change(dialog.getByLabelText(/^Icone di esempio/), { target: { value: 'Vetraio' } })
    await user.click(submit)
    expect(open).toHaveBeenCalledExactlyOnceWith(
      'https://github.com/bnistor4/italia-svg/issues/new?template=new-category.yml&title=%5BCategoria%5D+Mestieri&name=Mestieri&examples=Vetraio',
      '_blank', 'noopener,noreferrer',
    )
    expect(dialog.getByRole('status').textContent).toBe('Continua su GitHub per inviare la richiesta.')
    await user.click(dialog.getByRole('button', { name: 'Nuova icona' }))
    expect((dialog.getByLabelText('Nome icona o brand') as HTMLInputElement).value).toBe('Vetraio')
  })

  it('jumps to matching request categories by typing on the trigger or in the listbox', async () => {
    const user = userEvent.setup()
    let now = Date.now()
    vi.spyOn(Date, 'now').mockImplementation(() => now)
    render(<App />)
    await user.click(within(screen.getByRole('navigation', { name: 'Collegamenti' })).getByRole('button', { name: 'Richiedi icona' }))
    const dialog = within(screen.getByRole('dialog'))
    const trigger = dialog.getByRole('button', { name: /^Categoria/ })
    trigger.focus()
    await user.keyboard('T')
    const list = dialog.getByRole('listbox')
    const activeLabel = () => document.getElementById(list.getAttribute('aria-activedescendant')!)?.textContent
    expect(document.activeElement).toBe(list)
    expect(activeLabel()).toBe('Trasporti')
    await user.keyboard('t')
    expect(activeLabel()).toBe('Territorio')
    await user.keyboard('t')
    expect(activeLabel()).toBe('Trasporti')
    await user.keyboard('e')
    expect(activeLabel()).toBe('Territorio')
    now += 501
    await user.keyboard('f')
    expect(activeLabel()).toBe('Finanza')
    await user.keyboard('f')
    expect(activeLabel()).toBe('Food & DOP')
    await user.keyboard('ix')
    expect(activeLabel()).toBe('Finanza')
    expect(within(list).getByRole('option', { selected: true }).textContent).toBe('Seleziona una categoria')
    await user.keyboard('{Enter}')
    expect(trigger.textContent).toBe('Finanza')
    expect(document.activeElement).toBe(trigger)
  })
})
