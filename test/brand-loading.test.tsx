// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, it, vi } from 'vitest'
import { App } from '../apps/showcase/src/App'
import { brandSummaries, loadBrandCatalog, readBrandCatalog } from '../apps/showcase/src/lib/assets'

vi.mock('../apps/showcase/src/lib/assets', async (importOriginal) => {
  const assets = await importOriginal<typeof import('../apps/showcase/src/lib/assets')>()
  return { ...assets, loadBrandCatalog: vi.fn(assets.loadBrandCatalog), readBrandCatalog: vi.fn(assets.readBrandCatalog) }
})

afterEach(cleanup)

it('keeps brand geometry off the map route and loads it with retry when opening Brands', async () => {
  const user = userEvent.setup()
  vi.mocked(loadBrandCatalog).mockRejectedValueOnce(new Error('Unavailable'))
  history.replaceState(null, '', '/?tab=maps')
  render(<App />)
  const tabs = within(screen.getByRole('navigation', { name: 'Sezioni catalogo' }))
  expect(tabs.getByRole('button', { name: 'Mappe 147', current: 'page' })).toBeDefined()
  expect(tabs.getByRole('button', { name: `Brand ${brandSummaries.length}` })).toBeDefined()
  fireEvent.change(screen.getByRole('searchbox', { name: 'Cerca' }), { target: { value: 'Ferrari' } })
  expect(tabs.getByRole('button', { name: /^Brand [1-9]/ })).toBeDefined()
  expect(screen.getByText('Nessuna regione corrisponde ai filtri.')).toBeDefined()
  expect(loadBrandCatalog).not.toHaveBeenCalled()
  await user.click(tabs.getByRole('button', { name: /^Brand [1-9]/ }))
  expect(await screen.findByText('Impossibile caricare i loghi.')).toBeDefined()
  expect(screen.getByRole('button', { name: 'Scarica ZIP brand' })).toHaveProperty('disabled', true)
  await user.click(screen.getByRole('button', { name: 'Riprova' }))
  expect(await screen.findByRole('button', { name: 'Anteprima Ferrari' })).toBeDefined()
  expect(loadBrandCatalog).toHaveBeenCalledTimes(2)
  expect(screen.getByRole('button', { name: 'Scarica ZIP brand' })).toHaveProperty('disabled', false)
})

it('loads the brand assets for Kits and offers a retry if they fail to load', async () => {
  vi.mocked(readBrandCatalog).mockReturnValueOnce(undefined)
  vi.mocked(loadBrandCatalog).mockRejectedValueOnce(new Error('Unavailable'))
  history.replaceState(null, '', '#maps')
  render(<App />)
  const links = within(screen.getByRole('navigation', { name: 'Link rapidi' }))
  fireEvent.click(links.getByRole('button', { name: 'Kit pronti' }))
  const kits = within(screen.getByRole('region', { name: 'Kits' }))
  expect(document.activeElement).toBe(kits.getByRole('heading', { name: 'Kits' }))
  expect(kits.getByRole('status').textContent).toBe('Caricamento loghi…')
  expect(screen.queryByText('Nessun risultato')).toBeNull()
  expect(await kits.findByText('Impossibile caricare i loghi.')).toBeDefined()
  fireEvent.click(kits.getByRole('button', { name: 'Riprova' }))
  expect(await kits.findByRole('heading', { name: 'Checkout Italia' })).toBeDefined()
  expect(kits.queryByRole('status')).toBeNull()
})
