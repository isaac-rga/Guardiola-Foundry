import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import {
  createMemoryHistory,
  createRouter,
  RouterProvider,
} from '@tanstack/react-router'
import {
  act,
  cleanup,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { StrictMode } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { AUTH_SESSION_STORAGE_KEY } from '@/lib/auth/session-storage'
import { routeTree } from '../routeTree.gen'

if (!HTMLElement.prototype.hasPointerCapture) {
  HTMLElement.prototype.hasPointerCapture = () => false
}

if (!HTMLElement.prototype.setPointerCapture) {
  HTMLElement.prototype.setPointerCapture = () => {}
}

if (!HTMLElement.prototype.releasePointerCapture) {
  HTMLElement.prototype.releasePointerCapture = () => {}
}

if (!HTMLElement.prototype.scrollIntoView) {
  HTMLElement.prototype.scrollIntoView = () => {}
}

describe('products route', () => {
  afterEach(() => {
    cleanup()
    localStorage.clear()
    vi.restoreAllMocks()
  })

  it('creates a product with default statuses and shows it immediately in the list', async () => {
    const user = userEvent.setup()
    let resolveCreateRequest!: (value: Response) => void
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockImplementation(async (input, init) => {
        const url = String(input)

        if (url.endsWith('/auth/me')) {
          return authMeResponse()
        }

        if (url.endsWith('/products') && init?.method === 'GET') {
          return jsonResponse({
            products: [],
            collections: [
              { id: 1, name: '2025' },
              { id: 2, name: '2026' },
              { id: 3, name: '2027' },
            ],
          })
        }

        if (url.endsWith('/products') && init?.method === 'POST') {
          return await new Promise<Response>((resolve) => {
            resolveCreateRequest = resolve
          })
        }

        throw new Error(`Unexpected request: ${url}`)
      })

    seedStoredSession()

    renderProductsRoute()

    expect(
      await screen.findByRole('heading', { name: 'Products' }),
    ).toBeInTheDocument()
    expect(
      await screen.findByText('No products registered yet.'),
    ).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Create product' }))
    const createDialog = screen.getByRole('dialog')
    expect(
      within(createDialog).queryByRole('combobox', { name: 'Product Status' }),
    ).not.toBeInTheDocument()
    await user.type(
      within(createDialog).getByLabelText('Product name'),
      'Valencia Gown',
    )
    await user.click(screen.getByRole('button', { name: /^Create product$/i }))

    expect(
      screen.getByRole('button', { name: 'Creating product…' }),
    ).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeDisabled()
    expect(within(createDialog).getByLabelText('Product name')).toBeDisabled()
    expect(within(createDialog).getByRole('status')).toHaveTextContent(
      'Creating product…',
    )

    resolveCreateRequest(
      jsonResponse(
        {
          id: 'P-AB12CD',
          name: 'Valencia Gown',
          lifecycleStatus: 'concept',
          productStatus: 'active',
          productCategory: null,
          collection: null,
          createdAt: '2026-07-01T18:33:00.000Z',
          createdBy: {
            id: 1,
            email: 'admin@example.com',
          },
        },
        { status: 201 },
      ),
    )

    await waitFor(() => {
      expect(fetchSpy).toHaveBeenCalledWith(
        'http://localhost:3333/products',
        expect.objectContaining({
          method: 'POST',
          headers: expect.objectContaining({
            Authorization: 'Bearer opaque-access-token',
            'Content-Type': 'application/json',
          }),
          body: JSON.stringify({
            name: 'Valencia Gown',
            lifecycleStatus: 'concept',
          }),
        }),
      )
    })

    expect(
      await screen.findAllByText('Created Valencia Gown.'),
    ).toHaveLength(1)
    expect(screen.getByRole('button', { name: 'Dismiss notification' })).toBeVisible()
    await waitFor(() => expect(screen.getByRole('button', { name: 'Create product' })).toHaveFocus())
    const createdProductRow = await screen.findByRole('row', {
      name: /Valencia Gown/,
    })
    expect(within(createdProductRow).getByText('Active')).toBeInTheDocument()
    expect(screen.queryByText('P-AB12CD')).not.toBeInTheDocument()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('offers to check the catalog without replacing an uncertain creation draft', async () => {
    const user = userEvent.setup()
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      if (String(input).endsWith('/auth/me')) return authMeResponse()
      if (init?.method === 'POST') throw new TypeError('Failed to fetch')
      return jsonResponse({ products: [], collections: [] })
    })
    seedStoredSession()
    renderProductsRoute()
    await user.click(await screen.findByRole('button', { name: 'Create product' }))
    const dialog = within(screen.getByRole('dialog'))
    await user.type(dialog.getByLabelText('Product name'), 'Valencia')
    await user.click(dialog.getByRole('button', { name: 'Create product' }))
    expect(await dialog.findByRole('alert')).toHaveTextContent('Could not confirm')
    expect(dialog.getByRole('link', { name: /Check Products/ })).toHaveAttribute('target', '_blank')
    expect(dialog.getByLabelText('Product name')).toHaveValue('Valencia')
  })

  it('shows a live duplicate-name warning in create without blocking submission', async () => {
    const user = userEvent.setup()
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockImplementation(async (input, init) => {
        const url = String(input)

        if (url.endsWith('/auth/me')) {
          return authMeResponse()
        }

        if (url.endsWith('/products') && init?.method === 'GET') {
          return jsonResponse({
            products: [
              {
                id: 'P-EXIST1',
                name: 'Valencia Gown',
                lifecycleStatus: 'concept',
                productStatus: 'active',
                productCategory: null,
                collection: null,
                createdAt: '2026-07-01T18:33:00.000Z',
                createdBy: {
                  id: 1,
                  email: 'admin@example.com',
                },
              },
            ],
            collections: [],
          })
        }

        if (url.endsWith('/products') && init?.method === 'POST') {
          return jsonResponse(
            {
              id: 'P-NEW123',
              name: 'valencia gown',
              lifecycleStatus: 'concept',
              productStatus: 'active',
              productCategory: null,
              collection: null,
              createdAt: '2026-07-02T18:33:00.000Z',
              createdBy: {
                id: 1,
                email: 'admin@example.com',
              },
            },
            { status: 201 },
          )
        }

        throw new Error(`Unexpected request: ${url}`)
      })

    seedStoredSession()

    renderProductsRoute()

    expect(
      await screen.findByRole('heading', { name: 'Products' }),
    ).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Create product' }))
    const createDialog = screen.getByRole('dialog')
    await user.type(
      within(createDialog).getByLabelText('Product name'),
      '  valencia gown  ',
    )

    expect(
      screen.getByText(
        'Active product Valencia Gown already uses this name. You can still create another record.',
      ),
    ).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /^Create product$/i }))

    await waitFor(() => {
      expect(fetchSpy).toHaveBeenCalledWith(
        'http://localhost:3333/products',
        expect.objectContaining({
          method: 'POST',
          body: JSON.stringify({
            name: 'valencia gown',
            lifecycleStatus: 'concept',
          }),
        }),
      )
    })

    expect(
      await screen.findByText('Created valencia gown.'),
    ).toBeInTheDocument()
  })

  it('submits an explicit lifecycle override without Product Status', async () => {
    const user = userEvent.setup()
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockImplementation(async (input, init) => {
        const url = String(input)

        if (url.endsWith('/auth/me')) {
          return authMeResponse()
        }

        if (url.endsWith('/products') && init?.method === 'GET') {
          return jsonResponse({
            products: [],
            collections: [],
          })
        }

        if (url.endsWith('/products') && init?.method === 'POST') {
          return jsonResponse(
            {
              id: 'P-ZX98QP',
              name: 'Mila Cape',
              lifecycleStatus: 'testing',
              productStatus: 'active',
              productCategory: null,
              collection: null,
              createdAt: '2026-07-01T18:33:00.000Z',
              createdBy: {
                id: 1,
                email: 'admin@example.com',
              },
            },
            { status: 201 },
          )
        }

        throw new Error(`Unexpected request: ${url}`)
      })

    seedStoredSession()

    renderProductsRoute()

    expect(
      await screen.findByRole('heading', { name: 'Products' }),
    ).toBeInTheDocument()

    await act(async () => {
      await user.click(screen.getByRole('button', { name: 'Create product' }))
      const createDialog = screen.getByRole('dialog')
      await user.type(
        within(createDialog).getByLabelText('Product name'),
        'Mila Cape',
      )
      await user.click(
        screen.getByRole('combobox', { name: 'Lifecycle Status' }),
      )
      await user.click(await screen.findByRole('option', { name: 'Testing' }))
      await user.click(
        screen.getByRole('button', { name: /^Create product$/i }),
      )
    })

    await waitFor(() => {
      expect(fetchSpy).toHaveBeenCalledWith(
        'http://localhost:3333/products',
        expect.objectContaining({
          method: 'POST',
          body: JSON.stringify({
            name: 'Mila Cape',
            lifecycleStatus: 'testing',
          }),
        }),
      )
    })
  })

  it('renders newest-first rows and supports search plus single-select filters', async () => {
    const user = userEvent.setup()
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = new URL(String(input))

      if (url.pathname === '/auth/me') {
        return authMeResponse()
      }

      if (url.pathname === '/products' && init?.method === 'GET') {
        const products = [
          {
            id: 'P-OLDER1',
            name: 'Aster Dress',
            lifecycleStatus: 'concept',
            productStatus: 'active',
            productCategory: 'dress',
            collection: { id: 1, name: '2025' },
            createdAt: '2026-06-28T09:00:00.000Z',
            createdBy: {
              id: 1,
              email: 'admin@example.com',
            },
          },
          {
            id: 'P-NEWEST',
            name: 'Bianca Veil',
            lifecycleStatus: 'testing',
            productStatus: 'inactive',
            productCategory: 'accessory',
            collection: null,
            createdAt: '2026-07-01T18:33:00.000Z',
            createdBy: {
              id: 2,
              email: 'operator@example.com',
            },
          },
          {
            id: 'P-MIDDLE',
            name: 'Celeste Sketch',
            lifecycleStatus: 'approved',
            productStatus: 'active',
            productCategory: null,
            collection: { id: 2, name: '2026' },
            createdAt: '2026-06-30T14:15:00.000Z',
            createdBy: {
              id: 3,
              email: 'director@example.com',
            },
          },
        ]

        return jsonResponse({
          products:
            url.searchParams.get('search') === 'celeste'
              ? products.filter((product) => product.name === 'Celeste Sketch')
              : products,
          collections: [
            { id: 1, name: '2025' },
            { id: 2, name: '2026' },
          ],
        })
      }

      throw new Error(`Unexpected request: ${url}`)
    })

    seedStoredSession()

    renderProductsRoute()

    expect(
      await screen.findByPlaceholderText('Search products by name'),
    ).toBeInTheDocument()
    expect(await screen.findByText('Bianca Veil')).toBeInTheDocument()
    expect(screen.getByText('Celeste Sketch')).toBeInTheDocument()
    expect(screen.getByText('Aster Dress')).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()

    const pageText = screen.getByRole('main')
    expect(pageText).toHaveTextContent('No collection')
    expect(pageText).toHaveTextContent('No category')
    expect(pageText).toHaveTextContent('2025')

    const newestProductRow = screen
      .getByRole('link', { name: 'Bianca Veil' })
      .closest('tr')

    expect(newestProductRow).not.toBeNull()
    const newestProductRowContent = within(
      newestProductRow as HTMLTableRowElement,
    )

    expect(
      newestProductRowContent.getByText('No collection'),
    ).toBeInTheDocument()
    expect(newestProductRowContent.getByText('Accessory')).toBeInTheDocument()
    expect(newestProductRowContent.getByText('Inactive')).toBeInTheDocument()
    expect(newestProductRowContent.getByText('Testing')).toBeInTheDocument()
    expect(
      newestProductRowContent.getByText('operator@example.com'),
    ).toBeInTheDocument()
    expect(newestProductRowContent.getByText('Jul 1, 2026')).toBeInTheDocument()
    expect(
      screen.getByRole('columnheader', { name: 'Collection' }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('columnheader', { name: 'Category' }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('columnheader', { name: 'Status' }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('columnheader', { name: 'Lifecycle' }),
    ).toBeInTheDocument()
    expect(
      screen.queryByRole('columnheader', { name: 'Record' }),
    ).not.toBeInTheDocument()
    expect(screen.queryByText('Stable short ID')).not.toBeInTheDocument()
    expect(screen.queryByText('P-NEWEST')).not.toBeInTheDocument()

    await user.type(
      screen.getByPlaceholderText('Search products by name'),
      'celeste',
    )

    await waitFor(() => {
      expect(screen.queryByText('Bianca Veil')).not.toBeInTheDocument()
    })
    expect(screen.getByText('Celeste Sketch')).toBeInTheDocument()

    await user.clear(screen.getByPlaceholderText('Search products by name'))
    await waitFor(() => {
      expect(screen.getByText('Bianca Veil')).toBeInTheDocument()
    })
    await selectProductFilter(user, 'Product category', 'No category')

    expect(screen.getByText('Celeste Sketch')).toBeInTheDocument()
    expect(screen.queryByText('Aster Dress')).not.toBeInTheDocument()

    await selectProductFilter(user, 'Collection', 'No collection')

    expect(
      screen.getByText('No products match the current search and filters.'),
    ).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Clear all' }))

    expect(screen.getByText('Bianca Veil')).toBeInTheDocument()
    expect(screen.getByText('Aster Dress')).toBeInTheDocument()
  })

  it('hydrates Product search and filters from the URL', async () => {
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockImplementation(async (input, init) => {
        const url = new URL(String(input))

        if (url.pathname === '/auth/me') {
          return authMeResponse()
        }

        if (url.pathname === '/products' && init?.method === 'GET') {
          const productWithCollection: import('@guardiola-foundry/shared-types').ProductSummary =
            {
              id: 'P-LOCAL',
              name: 'Other Veil',
              lifecycleStatus: 'concept',
              productStatus: 'active',
              productCategory: 'dress',
              collection: { id: 1, name: '2026' },
              createdAt: '2026-07-01T18:33:00.000Z',
              createdBy: {
                id: 2,
                email: 'operator@example.com',
              },
            }

          return jsonResponse({
            products: [
              productSummary({
                id: 'P-MATCH',
                name: 'Bianca Veil',
                lifecycleStatus: 'testing',
                productStatus: 'inactive',
                productCategory: 'accessory',
                collection: null,
              }),
              productWithCollection,
            ],
            collections: [{ id: 1, name: '2026' }],
          })
        }

        throw new Error(`Unexpected request: ${url}`)
      })

    seedStoredSession()
    renderProductsRoute(
      '/app/products?search=veil&lifecycleStatus=testing&productStatus=inactive&productCategory=accessory&collection=none&includeDeleted=true',
    )

    expect(
      await screen.findByRole('link', { name: 'Bianca Veil' }),
    ).toBeInTheDocument()
    expect(screen.queryByText('Other Veil')).not.toBeInTheDocument()
    expect(screen.getByPlaceholderText('Search products by name')).toHaveValue(
      'veil',
    )
    expect(
      screen.getByRole('button', { name: 'Include deleted' }),
    ).toBeInTheDocument()

    const productRequest = fetchSpy.mock.calls.find(([input, request]) => {
      const url = new URL(String(input))
      return url.pathname === '/products' && request?.method === 'GET'
    })
    expect(productRequest).toBeDefined()
    const productUrl = new URL(String(productRequest?.[0]))
    expect(productUrl.searchParams.get('search')).toBe('veil')
    expect(productUrl.searchParams.get('includeDeleted')).toBe('true')
  })

  it('canonicalizes invalid Product catalog URL parameters to defaults', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = new URL(String(input))

      if (url.pathname === '/auth/me') return authMeResponse()
      if (url.pathname === '/products' && init?.method === 'GET') {
        return jsonResponse({ products: [], collections: [] })
      }

      throw new Error(`Unexpected request: ${url}`)
    })

    seedStoredSession()
    const { router } = renderProductsRoute(
      '/app/products?search=%20%20&lifecycleStatus=bogus&productStatus=all&productCategory=bogus&collection=-1&includeDeleted=false',
    )

    expect(
      await screen.findByRole('heading', { name: 'Products' }),
    ).toBeInTheDocument()
    await waitFor(() => {
      expect(router.state.location.searchStr).toBe('')
    })
  })

  it('restores discrete Product filter configurations with browser history', async () => {
    const user = userEvent.setup()
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = new URL(String(input))

      if (url.pathname === '/auth/me') return authMeResponse()
      if (url.pathname === '/products' && init?.method === 'GET') {
        return jsonResponse({
          products: [productSummary({ id: 'P-HISTORY', name: 'History Gown' })],
          collections: [],
        })
      }

      throw new Error(`Unexpected request: ${url}`)
    })

    seedStoredSession()
    const { router } = renderProductsRoute()

    await screen.findByText('History Gown')
    await selectProductFilter(user, 'Lifecycle status', 'Testing')
    await waitFor(() => {
      expect(router.state.location.search.lifecycleStatus).toBe('testing')
    })

    await selectProductFilter(user, 'Lifecycle status', 'Approved')
    await waitFor(() => {
      expect(router.state.location.search.lifecycleStatus).toBe('approved')
    })

    await selectProductFilter(user, 'Product category', 'Accessory')
    await waitFor(() => {
      expect(router.state.location.search.productCategory).toBe('accessory')
    })

    await user.click(
      screen.getByRole('button', { name: 'Remove Product category filter' }),
    )
    await waitFor(() => {
      expect(router.state.location.search.productCategory).toBeUndefined()
    })

    await user.click(screen.getByRole('button', { name: 'Clear all' }))
    await waitFor(() => {
      expect(router.state.location.search.lifecycleStatus).toBeUndefined()
    })

    act(() => router.history.back())
    await waitFor(() => {
      expect(router.state.location.search.lifecycleStatus).toBe('approved')
      expect(router.state.location.search.productCategory).toBeUndefined()
    })

    act(() => router.history.back())
    await waitFor(() => {
      expect(router.state.location.search.productCategory).toBe('accessory')
    })

    act(() => router.history.back())
    await waitFor(() => {
      expect(router.state.location.search.lifecycleStatus).toBe('approved')
      expect(router.state.location.search.productCategory).toBeUndefined()
    })

    act(() => router.history.back())
    await waitFor(() => {
      expect(router.state.location.search.lifecycleStatus).toBe('testing')
    })

    act(() => router.history.forward())
    await waitFor(() => {
      expect(router.state.location.search.lifecycleStatus).toBe('approved')
    })
  })

  it('replaces the current history entry when Product search becomes effective', async () => {
    const user = userEvent.setup()
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = new URL(String(input))

      if (url.pathname === '/auth/me') return authMeResponse()
      if (url.pathname === '/products' && init?.method === 'GET') {
        return jsonResponse({
          products: [productSummary({ id: 'P-SEARCH', name: 'Search Gown' })],
          collections: [],
        })
      }

      throw new Error(`Unexpected request: ${url}`)
    })

    seedStoredSession()
    const { router } = renderProductsRoute()

    await screen.findByText('Search Gown')
    await selectProductFilter(user, 'Lifecycle status', 'Testing')
    await waitFor(() => {
      expect(router.state.location.search.lifecycleStatus).toBe('testing')
    })

    await user.type(
      screen.getByPlaceholderText('Search products by name'),
      'gown',
    )
    await waitFor(() => {
      expect(router.state.location.search.search).toBe('gown')
    })

    act(() => router.history.back())
    await waitFor(() => {
      expect(router.state.location.search.lifecycleStatus).toBeUndefined()
      expect(router.state.location.search.search).toBeUndefined()
    })

    act(() => router.history.forward())
    await waitFor(() => {
      expect(router.state.location.search.lifecycleStatus).toBe('testing')
      expect(router.state.location.search.search).toBe('gown')
    })
  })

  it('removes unauthorized deleted inclusion before an Operator Product request', async () => {
    const productRequests: URL[] = []
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = new URL(String(input))

      if (url.pathname === '/auth/me') return authMeResponse('operator')
      if (url.pathname === '/products' && init?.method === 'GET') {
        productRequests.push(url)
        return jsonResponse({ products: [], collections: [] })
      }

      throw new Error(`Unexpected request: ${url}`)
    })

    seedStoredSession('operator')
    const { router } = renderProductsRoute('/app/products?includeDeleted=true')

    expect(
      await screen.findByRole('heading', { name: 'Products' }),
    ).toBeInTheDocument()
    await waitFor(() => {
      expect(router.state.location.search.includeDeleted).toBeUndefined()
    })
    expect(productRequests).toHaveLength(1)
    expect(productRequests[0]?.searchParams.has('includeDeleted')).toBe(false)
    expect(
      screen.queryByRole('button', { name: /include deleted/i }),
    ).not.toBeInTheDocument()
  })

  it('keeps Product controls and clear recovery visible when remote search returns no rows', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = new URL(String(input))

      if (url.pathname === '/auth/me') return authMeResponse('operator')
      if (url.pathname === '/products' && init?.method === 'GET') {
        return jsonResponse({ products: [], collections: [] })
      }

      throw new Error(`Unexpected request: ${url}`)
    })

    seedStoredSession('operator')
    renderProductsRoute('/app/products?search=missing')

    expect(
      await screen.findByText(
        'No products match the current search and filters.',
      ),
    ).toBeInTheDocument()
    expect(screen.getByPlaceholderText('Search products by name')).toHaveValue(
      'missing',
    )
    expect(screen.getByRole('button', { name: 'Filter' })).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'Clear all' }),
    ).toBeInTheDocument()
    expect(
      screen.queryByText('No products registered yet.'),
    ).not.toBeInTheDocument()
  })

  it('does not show the registration empty state while clearing a retained remote search', async () => {
    const user = userEvent.setup()
    let resolveDefault!: (response: Response) => void
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = new URL(String(input))

      if (url.pathname === '/auth/me') return authMeResponse('operator')
      if (url.pathname === '/products' && init?.method === 'GET') {
        if (url.searchParams.has('search')) {
          return jsonResponse({ products: [], collections: [] })
        }

        return await new Promise<Response>((resolve) => {
          resolveDefault = resolve
        })
      }

      throw new Error(`Unexpected request: ${url}`)
    })

    seedStoredSession('operator')
    const { router } = renderProductsRoute('/app/products?search=missing')

    await screen.findByText('No products match the current search and filters.')
    await user.clear(screen.getByPlaceholderText('Search products by name'))

    expect(screen.getByRole('status')).toHaveTextContent('Updating products…')
    expect(
      screen.queryByText('No products registered yet.'),
    ).not.toBeInTheDocument()

    await waitFor(() => {
      expect(router.state.location.search.search).toBeUndefined()
    })
    expect(screen.getByRole('status')).toHaveTextContent('Updating products…')
    expect(
      screen.queryByText('No products registered yet.'),
    ).not.toBeInTheDocument()

    resolveDefault(
      jsonResponse({
        products: [productSummary({ id: 'P-DEFAULT', name: 'Default Gown' })],
        collections: [],
      }),
    )
    expect(await screen.findByText('Default Gown')).toBeInTheDocument()
  })

  it('recovers a forbidden Product catalog query by clearing to safe URL defaults', async () => {
    const user = userEvent.setup()
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = new URL(String(input))

      if (url.pathname === '/auth/me') return authMeResponse()
      if (url.pathname === '/products' && init?.method === 'GET') {
        if (url.searchParams.get('includeDeleted') === 'true') {
          return jsonResponse(
            { message: 'Only Admins can include deleted Products.' },
            { status: 403 },
          )
        }

        return jsonResponse({
          products: [productSummary({ id: 'P-SAFE', name: 'Safe Gown' })],
          collections: [],
        })
      }

      throw new Error(`Unexpected request: ${url}`)
    })

    seedStoredSession()
    const { router } = renderProductsRoute('/app/products?includeDeleted=true')

    expect(
      await screen.findByText(
        'You do not have permission to view this Product catalog configuration.',
      ),
    ).toBeInTheDocument()
    expect(screen.queryByText('Safe Gown')).not.toBeInTheDocument()

    await user.click(
      within(screen.getByRole('alert')).getByRole('button', {
        name: 'Clear all',
      }),
    )

    expect(await screen.findByText('Safe Gown')).toBeInTheDocument()
    expect(router.state.location.searchStr).toBe('')
    expect(
      screen.queryByText(
        'You do not have permission to view this Product catalog configuration.',
      ),
    ).not.toBeInTheDocument()
  })

  it.each([
    ['stored credentials', false],
    ['credentials cleared by another tab', true],
  ] as const)('offers sign-in after a Product catalog 401 with %s', async (_, clearStoredSession) => {
    const user = userEvent.setup()
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = new URL(String(input))

      if (url.pathname === '/auth/me') return authMeResponse()
      if (url.pathname === '/products' && init?.method === 'GET') {
        return jsonResponse({ message: 'Unauthorized' }, { status: 401 })
      }

      throw new Error(`Unexpected request: ${url}`)
    })

    seedStoredSession()
    renderProductsRoute()

    expect(
      await screen.findByText('Your session has expired.'),
    ).toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: 'Clear all' }),
    ).not.toBeInTheDocument()
    expect(
      screen.queryByText(
        'You do not have permission to view this Product catalog configuration.',
      ),
    ).not.toBeInTheDocument()

    expect(localStorage.getItem(AUTH_SESSION_STORAGE_KEY)).not.toBeNull()
    if (clearStoredSession) localStorage.removeItem(AUTH_SESSION_STORAGE_KEY)

    await user.click(screen.getByRole('link', { name: 'Sign in again' }))

    expect(
      await screen.findByRole('heading', {
        name: /sign in to guardiola foundry/i,
      }),
    ).toBeInTheDocument()
    expect(localStorage.getItem(AUTH_SESSION_STORAGE_KEY)).toBeNull()
  })

  it('shows the valid accessible list actions for each Product state while keeping Product names linked', async () => {
    const user = userEvent.setup()

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = new URL(String(input))

      if (url.pathname === '/auth/me') {
        return authMeResponse()
      }

      if (url.pathname === '/products' && init?.method === 'GET') {
        return jsonResponse({
          products: [
            productSummary({ id: 'P-ACTIVE', name: 'Active Gown' }),
            productSummary({
              id: 'P-INACTIVE',
              name: 'Inactive Gown',
              productStatus: 'inactive',
            }),
            productSummary({
              id: 'P-DELETED',
              name: 'Deleted Gown',
              productStatus: 'inactive',
              deletedAt: '2026-07-08T18:33:00.000Z',
            }),
          ],
          collections: [],
        })
      }

      if (url.pathname === '/products/P-DELETED' && init?.method === 'GET') {
        return jsonResponse({
          state: 'deleted',
          product: {
            id: 'P-DELETED',
            name: 'Deleted Gown',
            shortDescription: null,
            image: null,
            lifecycleStatus: 'concept',
            productStatus: 'inactive',
            productCategory: null,
            collection: null,
            deletedAt: '2026-07-08T18:33:00.000Z',
            createdAt: '2026-07-01T18:33:00.000Z',
            createdBy: {
              id: 1,
              email: 'admin@example.com',
            },
          },
        })
      }

      throw new Error(`Unexpected request: ${url}`)
    })

    seedStoredSession()
    renderProductsRoute()

    expect(
      await screen.findByRole('columnheader', { name: 'Actions' }),
    ).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Active Gown' })).toHaveAttribute(
      'href',
      '/app/products/P-ACTIVE',
    )

    await user.click(
      screen.getByRole('button', { name: 'Actions for Active Gown' }),
    )
    let menu = screen.getByRole('menu')
    expect(
      within(menu).getByRole('menuitem', { name: 'Edit Product' }),
    ).toHaveAttribute('href', '/app/products/P-ACTIVE')
    expect(
      within(menu).getByRole('menuitem', { name: 'Inactivate Product' }),
    ).toBeInTheDocument()
    expect(
      within(menu).getByRole('menuitem', { name: 'Delete Product' }),
    ).toBeInTheDocument()
    expect(
      within(menu).queryByRole('menuitem', { name: 'Activate Product' }),
    ).not.toBeInTheDocument()
    await user.keyboard('{Escape}')

    await user.click(
      screen.getByRole('button', { name: 'Actions for Inactive Gown' }),
    )
    menu = screen.getByRole('menu')
    expect(
      within(menu).getByRole('menuitem', { name: 'Edit Product' }),
    ).toBeInTheDocument()
    expect(
      within(menu).getByRole('menuitem', { name: 'Activate Product' }),
    ).toBeInTheDocument()
    expect(
      within(menu).getByRole('menuitem', { name: 'Delete Product' }),
    ).toBeInTheDocument()
    expect(
      within(menu).queryByRole('menuitem', { name: 'Inactivate Product' }),
    ).not.toBeInTheDocument()
    await user.keyboard('{Escape}')

    await user.click(
      screen.getByRole('button', { name: 'Actions for Deleted Gown' }),
    )
    menu = screen.getByRole('menu')
    expect(
      within(menu).getByRole('menuitem', { name: 'View Product' }),
    ).toBeInTheDocument()
    expect(
      within(menu).getByRole('menuitem', { name: 'Restore Product' }),
    ).toBeInTheDocument()
    expect(
      within(menu).queryByRole('menuitem', { name: 'Delete Product' }),
    ).not.toBeInTheDocument()
    await user.click(
      within(menu).getByRole('menuitem', { name: 'View Product' }),
    )
    expect(
      await screen.findByRole('heading', { name: 'Deleted Gown' }),
    ).toBeInTheDocument()
    expect(screen.getByText('Deleted product')).toBeInTheDocument()
  })

  it('omits deleted-Product recovery from an Operator list menu', async () => {
    const user = userEvent.setup()
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = new URL(String(input))

      if (url.pathname === '/auth/me') {
        return authMeResponse('operator')
      }

      if (url.pathname === '/products' && init?.method === 'GET') {
        return jsonResponse({
          products: [
            productSummary({
              id: 'P-DELETED',
              name: 'Deleted Gown',
              productStatus: 'inactive',
              deletedAt: '2026-07-08T18:33:00.000Z',
            }),
          ],
          collections: [],
        })
      }

      throw new Error(`Unexpected request: ${url}`)
    })

    seedStoredSession('operator')
    renderProductsRoute()

    await user.click(
      await screen.findByRole('button', { name: 'Actions for Deleted Gown' }),
    )
    const menu = screen.getByRole('menu')
    expect(
      within(menu).getByRole('menuitem', { name: 'View Product' }),
    ).toHaveAttribute('href', '/app/products/P-DELETED')
    expect(
      within(menu).queryByRole('menuitem', { name: 'Restore Product' }),
    ).not.toBeInTheDocument()
  })

  it('activates a Product from the list, updates the active filter, and leaves unrelated rows enabled', async () => {
    const user = userEvent.setup()
    let activationAttempts = 0
    let resolveActivation!: (value: Response) => void
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockImplementation(async (input, init) => {
        const url = new URL(String(input))

        if (url.pathname === '/auth/me') {
          return authMeResponse('operator')
        }

        if (url.pathname === '/products' && init?.method === 'GET') {
          return jsonResponse({
            products: [
              productSummary({
                id: 'P-INACTIVE',
                name: 'Inactive Gown',
                productStatus: 'inactive',
              }),
              productSummary({
                id: 'P-OTHER',
                name: 'Other Inactive Gown',
                productStatus: 'inactive',
              }),
            ],
            collections: [],
          })
        }

        if (
          url.pathname === '/products/P-INACTIVE/activate' &&
          init?.method === 'POST'
        ) {
          activationAttempts += 1

          if (activationAttempts === 1) {
            return jsonResponse(
              { message: 'Product activation failed.' },
              { status: 500 },
            )
          }

          return await new Promise<Response>((resolve) => {
            resolveActivation = resolve
          })
        }

        throw new Error(`Unexpected request: ${url}`)
      })

    seedStoredSession('operator')
    renderProductsRoute()

    expect(await screen.findByText('Inactive Gown')).toBeInTheDocument()
    await selectProductFilter(user, 'Product status', 'Inactive')
    const actionTrigger = screen.getByRole('button', {
      name: 'Actions for Inactive Gown',
    })
    await user.click(actionTrigger)
    await user.click(screen.getByRole('menuitem', { name: 'Activate Product' }))

    expect(await screen.findByText('Product activation failed.')).toBeVisible()
    expect(screen.getByRole('button', { name: 'Refresh' })).toBeVisible()
    expect(screen.getByRole('button', { name: 'Dismiss notification' })).toBeVisible()
    expect(actionTrigger).toHaveFocus()

    await user.click(actionTrigger)
    await user.click(screen.getByRole('menuitem', { name: 'Activate Product' }))

    expect(actionTrigger).toBeDisabled()
    expect(
      screen.getByRole('button', { name: 'Actions for Other Inactive Gown' }),
    ).toBeEnabled()

    resolveActivation(
      jsonResponse({
        ...productSummary({ id: 'P-INACTIVE', name: 'Inactive Gown' }),
        shortDescription: null,
        image: null,
      }),
    )

    const notices = within(screen.getByRole('region', { name: /Notifications/ }))
    expect(await notices.findByText('Inactive Gown activated.')).toBeVisible()
    expect(screen.getAllByText('Inactive Gown activated.')).toHaveLength(1)
    await waitFor(() => expect(screen.getByRole('button', { name: 'Create product' })).toHaveFocus())
    expect(screen.queryByText('Inactive Gown')).not.toBeInTheDocument()
    expect(screen.getByText('Other Inactive Gown')).toBeInTheDocument()
    expect(fetchSpy).toHaveBeenCalledWith(
      'http://localhost:3333/products/P-INACTIVE/activate',
      expect.objectContaining({ method: 'POST' }),
    )
  })

  it('inactivates only the Product by default and returns focus to its action menu', async () => {
    const user = userEvent.setup()
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockImplementation(async (input, init) => {
        const url = new URL(String(input))

        if (url.pathname === '/auth/me') {
          return authMeResponse('operator')
        }

        if (url.pathname === '/products' && init?.method === 'GET') {
          return jsonResponse({
            products: [productSummary({ id: 'P-ACTIVE', name: 'Active Gown' })],
            collections: [],
          })
        }

        if (
          url.pathname === '/products/P-ACTIVE/variants' &&
          init?.method === 'GET'
        ) {
          return jsonResponse({
            variants: [
              {
                id: 'PV-BASE01',
                productId: 'P-ACTIVE',
                name: 'Base',
                status: 'active',
                deletedAt: null,
                createdAt: '2026-07-01T18:33:00.000Z',
              },
            ],
          })
        }

        if (
          url.pathname === '/products/P-ACTIVE/inactivate' &&
          init?.method === 'POST'
        ) {
          return jsonResponse({
            ...productSummary({
              id: 'P-ACTIVE',
              name: 'Active Gown',
              productStatus: 'inactive',
            }),
            shortDescription: null,
            image: null,
          })
        }

        throw new Error(`Unexpected request: ${url}`)
      })

    seedStoredSession('operator')
    renderProductsRoute()

    await selectProductFilter(user, 'Product status', 'Active')
    const actionTrigger = await screen.findByRole('button', {
      name: 'Actions for Active Gown',
    })
    await user.click(actionTrigger)
    await user.click(
      screen.getByRole('menuitem', { name: 'Inactivate Product' }),
    )

    let dialog = screen.getByRole('dialog', { name: 'Inactivate Product?' })
    expect(
      await within(dialog).findByRole('radio', { name: /Product only/ }),
    ).toBeChecked()
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }))
    expect(actionTrigger).toHaveFocus()

    await user.click(actionTrigger)
    await user.click(
      screen.getByRole('menuitem', { name: 'Inactivate Product' }),
    )
    dialog = screen.getByRole('dialog', { name: 'Inactivate Product?' })
    await user.click(
      within(dialog).getByRole('button', { name: 'Inactivate Product' }),
    )

    const notices = within(screen.getByRole('region', { name: /Notifications/ }))
    expect(await notices.findByText('Active Gown inactivated. Variant statuses unchanged.')).toBeVisible()
    expect(screen.getAllByText('Active Gown inactivated. Variant statuses unchanged.')).toHaveLength(1)
    await waitFor(() => expect(screen.getByRole('button', { name: 'Create product' })).toHaveFocus())
    expect(screen.queryByText('Active Gown')).not.toBeInTheDocument()
    const inactivationRequest = fetchSpy.mock.calls.find(
      ([requestUrl, request]) =>
        String(requestUrl).endsWith('/products/P-ACTIVE/inactivate') &&
        request?.method === 'POST',
    )?.[1]
    expect(inactivationRequest?.body).toBe(
      JSON.stringify({ inactivateVariants: false }),
    )
  })

  it('retries failed bulk inactivation from the list without losing dialog focus or scope', async () => {
    const user = userEvent.setup()
    let inactivationAttempts = 0
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockImplementation(async (input, init) => {
        const url = new URL(String(input))

        if (url.pathname === '/auth/me') {
          return authMeResponse()
        }

        if (url.pathname === '/products' && init?.method === 'GET') {
          return jsonResponse({
            products: [productSummary({ id: 'P-BULK', name: 'Bulk Gown' })],
            collections: [],
          })
        }

        if (
          url.pathname === '/products/P-BULK/variants' &&
          init?.method === 'GET'
        ) {
          return jsonResponse({
            variants: [
              {
                id: 'PV-BULK01',
                productId: 'P-BULK',
                name: 'Base',
                status: 'active',
                deletedAt: null,
                createdAt: '2026-07-01T18:33:00.000Z',
              },
            ],
          })
        }

        if (
          url.pathname === '/products/P-BULK/inactivate' &&
          init?.method === 'POST'
        ) {
          inactivationAttempts += 1

          if (inactivationAttempts === 1) {
            return jsonResponse(
              { message: 'Product availability could not be changed.' },
              { status: 500 },
            )
          }

          return jsonResponse({
            ...productSummary({
              id: 'P-BULK',
              name: 'Bulk Gown',
              productStatus: 'inactive',
            }),
            shortDescription: null,
            image: null,
          })
        }

        throw new Error(`Unexpected request: ${url}`)
      })

    seedStoredSession()
    renderProductsRoute()

    await selectProductFilter(user, 'Product status', 'Active')
    const actionTrigger = await screen.findByRole('button', {
      name: 'Actions for Bulk Gown',
    })
    await user.click(actionTrigger)
    await user.click(
      screen.getByRole('menuitem', { name: 'Inactivate Product' }),
    )
    const dialog = screen.getByRole('dialog', { name: 'Inactivate Product?' })
    await user.click(
      await within(dialog).findByRole('radio', {
        name: /Product and Active Variants/,
      }),
    )
    const submitButton = within(dialog).getByRole('button', {
      name: 'Inactivate Product',
    })
    await user.click(submitButton)

    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      'Product availability could not be changed.',
    )
    expect(within(dialog).getByRole('link', { name: 'Check Product in a new tab' }))
      .toHaveAttribute('href', '/app/products/P-BULK')
    expect(submitButton).toHaveFocus()
    expect(
      within(dialog).getByRole('radio', {
        name: /Product and Active Variants/,
      }),
    ).toBeChecked()

    await user.click(submitButton)

    const notices = within(screen.getByRole('region', { name: /Notifications/ }))
    expect(await notices.findByText('Bulk Gown and active Product Variants inactivated.')).toBeVisible()
    await waitFor(() => expect(screen.getByRole('button', { name: 'Create product' })).toHaveFocus())
    expect(screen.queryByText('Bulk Gown')).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Clear all' }))
    const updatedRow = await screen.findByRole('row', { name: /Bulk Gown/ })
    expect(within(updatedRow).getByText('Inactive')).toBeInTheDocument()
    await user.click(
      within(updatedRow).getByRole('button', { name: 'Actions for Bulk Gown' }),
    )
    expect(
      screen.getByRole('menuitem', { name: 'Activate Product' }),
    ).toBeInTheDocument()
    expect(
      screen.queryByRole('menuitem', { name: 'Inactivate Product' }),
    ).not.toBeInTheDocument()
    const inactivationRequests = fetchSpy.mock.calls.filter(
      ([requestUrl, request]) =>
        String(requestUrl).endsWith('/products/P-BULK/inactivate') &&
        request?.method === 'POST',
    )
    expect(inactivationRequests).toHaveLength(2)
    expect(inactivationRequests[0]?.[1]?.body).toBe(
      JSON.stringify({ inactivateVariants: true }),
    )
    expect(inactivationRequests[1]?.[1]?.body).toBe(
      JSON.stringify({ inactivateVariants: true }),
    )
  })

  it('offers only Product inactivation from the list when no Product Variant is Active', async () => {
    const user = userEvent.setup()
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = new URL(String(input))

      if (url.pathname === '/auth/me') {
        return authMeResponse('operator')
      }

      if (url.pathname === '/products' && init?.method === 'GET') {
        return jsonResponse({
          products: [
            productSummary({ id: 'P-NOACTIVE', name: 'No Active Variants' }),
          ],
          collections: [],
        })
      }

      if (
        url.pathname === '/products/P-NOACTIVE/variants' &&
        init?.method === 'GET'
      ) {
        return jsonResponse({ variants: [] })
      }

      throw new Error(`Unexpected request: ${url}`)
    })

    seedStoredSession('operator')
    renderProductsRoute()

    await user.click(
      await screen.findByRole('button', {
        name: 'Actions for No Active Variants',
      }),
    )
    await user.click(
      screen.getByRole('menuitem', { name: 'Inactivate Product' }),
    )
    const dialog = screen.getByRole('dialog', { name: 'Inactivate Product?' })

    expect(
      await within(dialog).findByText(/no Active Product Variants/),
    ).toBeInTheDocument()
    expect(within(dialog).queryByRole('radio')).not.toBeInTheDocument()
  })

  it('confirms Product deletion from the list and focuses feedback after the row is removed', async () => {
    const user = userEvent.setup()
    let deletionAttempts = 0
    let resolveDeletion!: (value: Response) => void
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockImplementation(async (input, init) => {
        const url = new URL(String(input))

        if (url.pathname === '/auth/me') {
          return authMeResponse()
        }

        if (url.pathname === '/products' && init?.method === 'GET') {
          return jsonResponse({
            products: [
              productSummary({ id: 'P-DELETE', name: 'Delete Gown' }),
              productSummary({ id: 'P-KEEP', name: 'Keep Gown' }),
            ],
            collections: [],
          })
        }

        if (
          url.pathname === '/products/P-DELETE' &&
          init?.method === 'DELETE'
        ) {
          deletionAttempts += 1

          if (deletionAttempts === 1) {
            return jsonResponse(
              { message: 'Product deletion failed.' },
              { status: 500 },
            )
          }

          return await new Promise<Response>((resolve) => {
            resolveDeletion = resolve
          })
        }

        throw new Error(`Unexpected request: ${url}`)
      })

    seedStoredSession()
    renderProductsRoute()

    const actionTrigger = await screen.findByRole('button', {
      name: 'Actions for Delete Gown',
    })
    await user.click(actionTrigger)
    await user.click(screen.getByRole('menuitem', { name: 'Delete Product' }))

    let dialog = screen.getByRole('dialog', { name: 'Delete Product?' })
    expect(within(dialog).getByText(/Delete Gown/)).toBeInTheDocument()
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }))
    expect(actionTrigger).toHaveFocus()

    await user.click(actionTrigger)
    await user.click(screen.getByRole('menuitem', { name: 'Delete Product' }))
    dialog = screen.getByRole('dialog', { name: 'Delete Product?' })
    const deleteButton = within(dialog).getByRole('button', {
      name: 'Delete Product',
    })
    await user.click(deleteButton)

    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      'Product deletion failed.',
    )
    expect(deleteButton).toHaveFocus()

    await user.click(deleteButton)

    expect(
      within(dialog).getByRole('button', { name: 'Deleting Product…' }),
    ).toBeDisabled()
    resolveDeletion(new Response(null, { status: 204 }))

    const feedback = await screen.findByText('Deleted Delete Gown.')
    await waitFor(() => expect(feedback).toHaveFocus())
    expect(screen.queryByText('Delete Gown')).not.toBeInTheDocument()
    expect(screen.getByText('Keep Gown')).toBeInTheDocument()
    expect(fetchSpy).toHaveBeenCalledWith(
      'http://localhost:3333/products/P-DELETE',
      expect.objectContaining({ method: 'DELETE' }),
    )
  })

  it('restores a deleted Product from the list for an Admin and updates its available actions', async () => {
    const user = userEvent.setup()
    let isRestored = false
    let restorationAttempts = 0
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockImplementation(async (input, init) => {
        const url = new URL(String(input))

        if (url.pathname === '/auth/me') {
          return authMeResponse()
        }

        if (url.pathname === '/products' && init?.method === 'GET') {
          return jsonResponse({
            products: [
              productSummary({
                id: 'P-RESTORE',
                name: 'Restore Gown',
                productStatus: 'inactive',
                ...(isRestored
                  ? {}
                  : { deletedAt: '2026-07-08T18:33:00.000Z' }),
              }),
            ],
            collections: [],
          })
        }

        if (
          url.pathname === '/products/P-RESTORE/restore' &&
          init?.method === 'POST'
        ) {
          restorationAttempts += 1

          if (restorationAttempts === 1) {
            return jsonResponse(
              { message: 'Product restoration failed.' },
              { status: 500 },
            )
          }

          isRestored = true
          return new Response(null, { status: 204 })
        }

        throw new Error(`Unexpected request: ${url}`)
      })

    seedStoredSession()
    renderProductsRoute()

    const actionTrigger = await screen.findByRole('button', {
      name: 'Actions for Restore Gown',
    })
    await user.click(actionTrigger)
    const menu = screen.getByRole('menu')
    expect(
      within(menu).getByRole('menuitem', { name: 'View Product' }),
    ).toHaveAttribute('href', '/app/products/P-RESTORE')
    await user.click(
      within(menu).getByRole('menuitem', { name: 'Restore Product' }),
    )

    expect(await screen.findByText('Product restoration failed.')).toBeVisible()
    expect(screen.getByRole('button', { name: 'Dismiss notification' })).toBeVisible()
    expect(actionTrigger).toHaveFocus()

    await user.click(actionTrigger)
    await user.click(screen.getByRole('menuitem', { name: 'Restore Product' }))

    expect(
      await screen.findByText('Restored Restore Gown.'),
    ).toBeInTheDocument()
    expect(actionTrigger).toHaveFocus()
    await user.click(
      screen.getByRole('button', { name: 'Actions for Restore Gown' }),
    )
    expect(
      screen.getByRole('menuitem', { name: 'Edit Product' }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('menuitem', { name: 'Activate Product' }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('menuitem', { name: 'Delete Product' }),
    ).toBeInTheDocument()
    expect(
      screen.queryByRole('menuitem', { name: 'Restore Product' }),
    ).not.toBeInTheDocument()
    expect(fetchSpy).toHaveBeenCalledWith(
      'http://localhost:3333/products/P-RESTORE/restore',
      expect.objectContaining({ method: 'POST' }),
    )
  })

  it('loads a product page directly, shows metadata, and saves edits only when explicitly submitted', async () => {
    const user = userEvent.setup()
    let resolveSaveRequest!: (value: Response) => void
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockImplementation(async (input, init) => {
        const url = String(input)

        if (url.endsWith('/auth/me')) {
          return authMeResponse()
        }

        if (url.endsWith('/products/P-AB12CD') && init?.method === 'GET') {
          return jsonResponse({
            state: 'active',
            product: {
              id: 'P-AB12CD',
              name: 'Valencia Gown',
              shortDescription: null,
              image: null,
              lifecycleStatus: 'testing',
              productStatus: 'inactive',
              productCategory: 'dress',
              collection: { id: 2, name: '2026' },
              createdAt: '2026-07-01T18:33:00.000Z',
              createdBy: {
                id: 1,
                email: 'admin@example.com',
              },
            },
            collections: [
              { id: 1, name: '2025' },
              { id: 2, name: '2026' },
            ],
          })
        }

        if (url.endsWith('/products') && init?.method === 'GET') {
          return jsonResponse({
            products: [
              {
                id: 'P-AB12CD',
                name: 'Valencia Gown',
                lifecycleStatus: 'concept',
                productStatus: 'active',
                productCategory: null,
                collection: null,
                createdAt: '2026-07-01T18:33:00.000Z',
                createdBy: {
                  id: 1,
                  email: 'admin@example.com',
                },
              },
            ],
            collections: [
              { id: 1, name: '2025' },
              { id: 2, name: '2026' },
            ],
          })
        }

        if (url.endsWith('/products/P-AB12CD') && init?.method === 'PUT') {
          return await new Promise<Response>((resolve) => {
            resolveSaveRequest = resolve
          })
        }

        throw new Error(`Unexpected request: ${url}`)
      })

    seedStoredSession()

    renderProductsRoute('/app/products/P-AB12CD', { strictMode: true })

    expect(
      await screen.findByRole('heading', { name: 'Valencia Gown' }),
    ).toBeInTheDocument()
    expect(screen.getByText('Product ID')).toBeInTheDocument()
    expect(screen.getByText('Created by')).toBeInTheDocument()
    expect(screen.getByText('Created at')).toBeInTheDocument()
    expect(screen.getByDisplayValue('Valencia Gown')).toBeInTheDocument()
    await waitFor(() => {
      expect(
        screen.getByRole('combobox', { name: 'Product Category' }),
      ).toHaveTextContent('Dress')
      expect(
        screen.getByRole('combobox', { name: 'Collection' }),
      ).toHaveTextContent('2026')
      expect(
        screen.getByRole('combobox', { name: 'Lifecycle Status' }),
      ).toHaveTextContent('Testing')
    })
    expect(
      screen.queryByRole('combobox', { name: 'Product Status' }),
    ).not.toBeInTheDocument()
    expect(screen.getByText('Product Status')).toBeInTheDocument()
    expect(screen.getByText('Inactive')).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'Activate Product' }),
    ).toBeInTheDocument()

    await user.clear(screen.getByLabelText(/product name/i))
    await user.type(
      screen.getByLabelText(/product name/i),
      'Valencia Gown Revised',
    )
    await user.type(
      screen.getByLabelText(/short product description/i),
      'Silk sample for fittings',
    )
    await user.click(screen.getByRole('combobox', { name: 'Product Category' }))
    await user.click(await screen.findByRole('option', { name: 'Dress' }))
    await user.click(screen.getByRole('combobox', { name: 'Collection' }))
    await user.click(await screen.findByRole('option', { name: '2026' }))
    await user.click(screen.getByRole('combobox', { name: 'Lifecycle Status' }))
    await user.click(await screen.findByRole('option', { name: 'Testing' }))
    expect(
      fetchSpy.mock.calls.find(
        ([, requestInit]) => requestInit?.method === 'PUT',
      ),
    ).toBeUndefined()

    await user.click(screen.getByRole('button', { name: 'Save changes' }))

    expect(
      screen.getByRole('button', { name: 'Saving changes…' }),
    ).toBeDisabled()
    expect(
      screen.getByRole('button', { name: 'Back to products' }),
    ).toBeDisabled()
    expect(screen.getByLabelText(/product name/i)).toBeDisabled()
    expect(screen.getByText('Saving product changes…')).toBeInTheDocument()

    resolveSaveRequest(
      jsonResponse({
        id: 'P-AB12CD',
        name: 'Valencia Gown Revised',
        shortDescription: 'Silk sample for fittings',
        image: null,
        lifecycleStatus: 'testing',
        productStatus: 'inactive',
        productCategory: 'dress',
        collection: {
          id: 2,
          name: '2026',
        },
        createdAt: '2026-07-01T18:33:00.000Z',
        createdBy: {
          id: 1,
          email: 'admin@example.com',
        },
      }),
    )

    await waitFor(() => {
      const requestInit = fetchSpy.mock.calls.find(
        ([requestUrl, request]) =>
          String(requestUrl).endsWith('/products/P-AB12CD') &&
          request?.method === 'PUT',
      )?.[1]

      expect(requestInit).toBeDefined()
      expect(requestInit?.headers).toEqual(
        expect.objectContaining({
          Authorization: 'Bearer opaque-access-token',
        }),
      )
      expect(requestInit?.body).toBeInstanceOf(FormData)
      expect(readFormData(requestInit?.body).entries).toEqual({
        name: 'Valencia Gown Revised',
        shortDescription: 'Silk sample for fittings',
        lifecycleStatus: 'testing',
        productCategory: 'dress',
        collectionId: '2',
      })
    })

    expect(await screen.findAllByText('Saved Valencia Gown Revised.')).toHaveLength(1)
  })

  it('shows a live duplicate-name warning on edit without blocking save', async () => {
    const user = userEvent.setup()
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockImplementation(async (input, init) => {
        const url = String(input)

        if (url.endsWith('/auth/me')) {
          return authMeResponse()
        }

        if (url.endsWith('/products/P-EDIT01') && init?.method === 'GET') {
          return jsonResponse({
            state: 'active',
            product: {
              id: 'P-EDIT01',
              name: 'Mila Cape',
              shortDescription: null,
              image: null,
              lifecycleStatus: 'concept',
              productStatus: 'active',
              productCategory: null,
              collection: null,
              createdAt: '2026-07-01T18:33:00.000Z',
              createdBy: {
                id: 1,
                email: 'admin@example.com',
              },
            },
            collections: [],
          })
        }

        if (url.endsWith('/products') && init?.method === 'GET') {
          return jsonResponse({
            products: [
              {
                id: 'P-EDIT01',
                name: 'Mila Cape',
                lifecycleStatus: 'concept',
                productStatus: 'active',
                productCategory: null,
                collection: null,
                createdAt: '2026-07-01T18:33:00.000Z',
                createdBy: {
                  id: 1,
                  email: 'admin@example.com',
                },
              },
              {
                id: 'P-OTHER1',
                name: 'Valencia Gown',
                lifecycleStatus: 'testing',
                productStatus: 'active',
                productCategory: null,
                collection: null,
                createdAt: '2026-07-02T18:33:00.000Z',
                createdBy: {
                  id: 2,
                  email: 'operator@example.com',
                },
              },
            ],
            collections: [],
          })
        }

        if (url.endsWith('/products/P-EDIT01') && init?.method === 'PUT') {
          return jsonResponse({
            id: 'P-EDIT01',
            name: ' valencia gown ',
            shortDescription: null,
            image: null,
            lifecycleStatus: 'concept',
            productStatus: 'active',
            productCategory: null,
            collection: null,
            createdAt: '2026-07-01T18:33:00.000Z',
            createdBy: {
              id: 1,
              email: 'admin@example.com',
            },
          })
        }

        throw new Error(`Unexpected request: ${url}`)
      })

    seedStoredSession()

    renderProductsRoute('/app/products/P-EDIT01')

    expect(
      await screen.findByRole('heading', { name: 'Mila Cape' }),
    ).toBeInTheDocument()

    await user.clear(screen.getByLabelText(/product name/i))
    await user.type(screen.getByLabelText(/product name/i), ' valencia gown ')

    expect(
      screen.getByText(
        'Active product Valencia Gown already uses this name. You can still save this product.',
      ),
    ).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Save changes' }))

    await waitFor(() => {
      const requestInit = fetchSpy.mock.calls.find(
        ([requestUrl, request]) =>
          String(requestUrl).endsWith('/products/P-EDIT01') &&
          request?.method === 'PUT',
      )?.[1]

      expect(requestInit?.body).toBeInstanceOf(FormData)
      expect(readFormData(requestInit?.body).entries.name).toBe('valencia gown')
    })

    expect(await screen.findAllByText('Saved valencia gown.')).toHaveLength(1)
  })

  it('confirms delete on the product page, removes the product, and redirects with list feedback', async () => {
    const user = userEvent.setup()
    let isDeleted = false
    const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(true)
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockImplementation(async (input, init) => {
        const url = String(input)

        if (url.endsWith('/auth/me')) {
          return authMeResponse()
        }

        if (url.endsWith('/products/P-AB12CD') && init?.method === 'GET') {
          return jsonResponse({
            state: 'active',
            product: {
              id: 'P-AB12CD',
              name: 'Valencia Gown',
              shortDescription: null,
              image: null,
              lifecycleStatus: 'concept',
              productStatus: 'active',
              productCategory: null,
              collection: null,
              createdAt: '2026-07-01T18:33:00.000Z',
              createdBy: {
                id: 1,
                email: 'admin@example.com',
              },
            },
            collections: [],
          })
        }

        if (url.endsWith('/products') && init?.method === 'GET') {
          return jsonResponse({
            products: isDeleted
              ? []
              : [
                  {
                    id: 'P-AB12CD',
                    name: 'Valencia Gown',
                    lifecycleStatus: 'concept',
                    productStatus: 'active',
                    productCategory: null,
                    collection: null,
                    createdAt: '2026-07-01T18:33:00.000Z',
                    createdBy: {
                      id: 1,
                      email: 'admin@example.com',
                    },
                  },
                ],
            collections: [],
          })
        }

        if (url.endsWith('/products/P-AB12CD') && init?.method === 'DELETE') {
          isDeleted = true
          return new Response(null, { status: 204 })
        }

        throw new Error(`Unexpected request: ${url}`)
      })

    seedStoredSession()

    renderProductsRoute('/app/products/P-AB12CD')

    expect(
      await screen.findByRole('heading', { name: 'Valencia Gown' }),
    ).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Delete' }))

    expect(confirmSpy).toHaveBeenCalledWith(
      'Delete Valencia Gown? This removes it from normal product views.',
    )

    await waitFor(() => {
      expect(fetchSpy).toHaveBeenCalledWith(
        'http://localhost:3333/products/P-AB12CD',
        expect.objectContaining({
          method: 'DELETE',
          headers: expect.objectContaining({
            Authorization: 'Bearer opaque-access-token',
          }),
        }),
      )
    })

    expect(
      await screen.findByRole('heading', { name: 'Products' }),
    ).toBeInTheDocument()
    expect(
      await screen.findByText('Deleted Valencia Gown.'),
    ).toBeInTheDocument()
    expect(screen.queryByText('Stable short ID')).not.toBeInTheDocument()
  })

  it('renders a read-only deleted Product page state for admins', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input)

      if (url.endsWith('/auth/me')) {
        return authMeResponse()
      }

      if (url.endsWith('/products/P-DEL001') && init?.method === 'GET') {
        return jsonResponse({
          state: 'deleted',
          product: {
            id: 'P-DEL001',
            name: 'Retired Sample',
            shortDescription: 'Archived after approval.',
            image: null,
            lifecycleStatus: 'approved',
            productStatus: 'inactive',
            productCategory: 'other',
            collection: null,
            deletedAt: '2026-07-08T18:33:00.000Z',
            createdAt: '2026-07-01T18:33:00.000Z',
            createdBy: {
              id: 1,
              email: 'admin@example.com',
            },
          },
        })
      }

      if (url.endsWith('/products') && init?.method === 'GET') {
        return jsonResponse({
          products: [],
          collections: [],
        })
      }

      throw new Error(`Unexpected request: ${url}`)
    })

    seedStoredSession()

    renderProductsRoute('/app/products/P-DEL001')

    expect(
      await screen.findByRole('heading', { name: 'Retired Sample' }),
    ).toBeInTheDocument()
    expect(screen.getByText('Deleted product')).toBeInTheDocument()
    expect(
      screen.getByText(
        'This Product has been removed from normal views. Restore it to return the record to editable mode with Product Status set to Inactive.',
      ),
    ).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Restore' })).toBeInTheDocument()
    expect(screen.getByText('Archived after approval.')).toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: 'Save changes' }),
    ).not.toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: 'Delete' }),
    ).not.toBeInTheDocument()
    expect(screen.queryByLabelText(/product name/i)).not.toBeInTheDocument()
  })

  it('restores a deleted Product for admins and returns the page to editable mode', async () => {
    const user = userEvent.setup()
    let isDeleted = true

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = new URL(String(input))

      if (url.pathname === '/auth/me') {
        return authMeResponse()
      }

      if (url.pathname === '/products/P-DEL777' && init?.method === 'GET') {
        if (isDeleted) {
          return jsonResponse({
            state: 'deleted',
            product: {
              id: 'P-DEL777',
              name: 'Recoverable Sample',
              shortDescription: 'Ready to recover.',
              image: null,
              lifecycleStatus: 'approved',
              productStatus: 'inactive',
              productCategory: null,
              collection: null,
              deletedAt: '2026-07-08T18:33:00.000Z',
              createdAt: '2026-07-01T18:33:00.000Z',
              createdBy: {
                id: 1,
                email: 'admin@example.com',
              },
            },
          })
        }

        return jsonResponse({
          state: 'active',
          product: {
            id: 'P-DEL777',
            name: 'Recoverable Sample',
            shortDescription: 'Ready to recover.',
            image: null,
            lifecycleStatus: 'approved',
            productStatus: 'inactive',
            productCategory: null,
            collection: null,
            createdAt: '2026-07-01T18:33:00.000Z',
            createdBy: {
              id: 1,
              email: 'admin@example.com',
            },
          },
          collections: [],
        })
      }

      if (
        url.pathname === '/products/P-DEL777/restore' &&
        init?.method === 'POST'
      ) {
        isDeleted = false
        return new Response(null, { status: 204 })
      }

      if (url.pathname === '/products' && init?.method === 'GET') {
        return jsonResponse({
          products: [
            {
              id: 'P-DEL777',
              name: 'Recoverable Sample',
              lifecycleStatus: 'approved',
              productStatus: 'inactive',
              productCategory: null,
              collection: null,
              createdAt: '2026-07-01T18:33:00.000Z',
              createdBy: {
                id: 1,
                email: 'admin@example.com',
              },
            },
          ],
          collections: [],
        })
      }

      throw new Error(`Unexpected request: ${url}`)
    })

    seedStoredSession()

    renderProductsRoute('/app/products/P-DEL777')

    expect(
      await screen.findByRole('heading', { name: 'Recoverable Sample' }),
    ).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Restore' }))

    expect(
      await screen.findByRole('button', { name: 'Save changes' }),
    ).toBeInTheDocument()
    expect(screen.getByDisplayValue('Recoverable Sample')).toBeInTheDocument()
    expect(screen.getByDisplayValue('Ready to recover.')).toBeInTheDocument()
  })

  it('shows the removed-record recovery message to non-admin users', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input)

      if (url.endsWith('/auth/me')) {
        return authMeResponse('operator')
      }

      if (url.endsWith('/products/P-DEL002') && init?.method === 'GET') {
        return jsonResponse({
          state: 'deleted',
          product: {
            id: 'P-DEL002',
            name: 'Hidden Archive',
            shortDescription: null,
            image: null,
            lifecycleStatus: 'testing',
            productStatus: 'inactive',
            productCategory: null,
            collection: null,
            deletedAt: '2026-07-08T18:33:00.000Z',
            createdAt: '2026-07-01T18:33:00.000Z',
            createdBy: {
              id: 1,
              email: 'admin@example.com',
            },
          },
        })
      }

      if (url.endsWith('/products') && init?.method === 'GET') {
        return jsonResponse({
          products: [],
          collections: [],
        })
      }

      throw new Error(`Unexpected request: ${url}`)
    })

    seedStoredSession('operator')

    renderProductsRoute('/app/products/P-DEL002')

    expect(
      await screen.findByRole('heading', { name: 'Hidden Archive' }),
    ).toBeInTheDocument()
    expect(
      screen.getByText(
        'This Product has been removed from normal views. An admin is required for recovery.',
      ),
    ).toBeInTheDocument()
  })

  it('keeps the normal not-found path for Product IDs that do not exist', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input)

      if (url.endsWith('/auth/me')) {
        return authMeResponse()
      }

      if (url.endsWith('/products/P-MISSING') && init?.method === 'GET') {
        return jsonResponse(
          {
            message: 'Product not found.',
          },
          { status: 404 },
        )
      }

      if (url.endsWith('/products') && init?.method === 'GET') {
        return jsonResponse({
          products: [],
          collections: [],
        })
      }

      throw new Error(`Unexpected request: ${url}`)
    })

    seedStoredSession()

    renderProductsRoute('/app/products/P-MISSING')

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Product not found.',
    )
    expect(screen.queryByText('Deleted product')).not.toBeInTheDocument()
  })

  it('keeps optional fields optional, validates inline, and warns before leaving unsaved edits', async () => {
    const user = userEvent.setup()
    const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(false)

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input)

      if (url.endsWith('/auth/me')) {
        return authMeResponse()
      }

      if (url.endsWith('/products/P-ZX98QP') && init?.method === 'GET') {
        return jsonResponse({
          state: 'active',
          product: {
            id: 'P-ZX98QP',
            name: 'Mila Cape',
            shortDescription: 'Initial fitting notes',
            image: null,
            lifecycleStatus: 'approved',
            productStatus: 'active',
            productCategory: 'other',
            collection: {
              id: 1,
              name: '2025',
            },
            createdAt: '2026-07-01T18:33:00.000Z',
            createdBy: {
              id: 1,
              email: 'admin@example.com',
            },
          },
          collections: [{ id: 1, name: '2025' }],
        })
      }

      if (url.endsWith('/products') && init?.method === 'GET') {
        return jsonResponse({
          products: [
            {
              id: 'P-ZX98QP',
              name: 'Mila Cape',
              lifecycleStatus: 'approved',
              productStatus: 'active',
              productCategory: 'other',
              collection: { id: 1, name: '2025' },
              createdAt: '2026-07-01T18:33:00.000Z',
              createdBy: {
                id: 1,
                email: 'admin@example.com',
              },
            },
          ],
          collections: [{ id: 1, name: '2025' }],
        })
      }

      if (url.endsWith('/products/P-ZX98QP') && init?.method === 'PUT') {
        return jsonResponse({
          id: 'P-ZX98QP',
          name: 'Mila Cape',
          shortDescription: null,
          image: null,
          lifecycleStatus: 'approved',
          productStatus: 'active',
          productCategory: null,
          collection: null,
          createdAt: '2026-07-01T18:33:00.000Z',
          createdBy: {
            id: 1,
            email: 'admin@example.com',
          },
        })
      }

      throw new Error(`Unexpected request: ${url}`)
    })

    seedStoredSession()

    const { router } = renderProductsRoute('/app/products/P-ZX98QP')

    expect(
      await screen.findByRole('heading', { name: 'Mila Cape' }),
    ).toBeInTheDocument()

    await user.clear(screen.getByLabelText(/product name/i))
    await user.click(screen.getByRole('button', { name: 'Save changes' }))

    expect(
      await screen.findByText('Product name is required.'),
    ).toBeInTheDocument()
    expect(globalThis.fetch).not.toHaveBeenCalledWith(
      'http://localhost:3333/products/P-ZX98QP',
      expect.objectContaining({ method: 'PUT' }),
    )

    await user.type(screen.getByLabelText(/product name/i), 'Mila Cape')
    await user.clear(screen.getByLabelText(/short product description/i))
    await user.click(screen.getByRole('combobox', { name: 'Product Category' }))
    await user.click(await screen.findByRole('option', { name: 'No category' }))
    await user.click(screen.getByRole('combobox', { name: 'Collection' }))
    await user.click(
      await screen.findByRole('option', { name: 'No collection' }),
    )

    await user.click(screen.getByRole('button', { name: 'Back to products' }))

    expect(confirmSpy).toHaveBeenCalledWith(
      'You have unsaved changes. Leave this product without saving?',
    )
    expect(router.state.location.pathname).toBe('/app/products/P-ZX98QP')

    confirmSpy.mockReturnValueOnce(true)

    await user.click(screen.getByRole('button', { name: 'Back to products' }))

    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/app/products')
    })

    expect(
      await screen.findByRole('heading', { name: 'Products' }),
    ).toBeInTheDocument()
  })

  it('keeps the draft and image when a Product save cannot be confirmed', async () => {
    const user = userEvent.setup()
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const { pathname } = new URL(String(input))
      if (pathname === '/auth/me') return authMeResponse()
      if (init?.method === 'PUT') throw new TypeError('Failed to fetch')
      if (pathname === '/products') return jsonResponse({ products: [], collections: [] })
      if (pathname.endsWith('/variants')) return jsonResponse({ variants: [] })
      return jsonResponse({ state: 'active', product: availabilityProduct('active'), collections: [] })
    })
    seedStoredSession()
    renderProductsRoute('/app/products/P-AVAIL1')
    await user.type(await screen.findByLabelText(/short product description/i), 'Fitting notes')
    await user.upload(
      screen.getByLabelText('Upload image'),
      new File(['image-binary'], 'jackie.png', { type: 'image/png' }),
    )
    await user.click(screen.getByRole('button', { name: 'Save changes' }))
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('Could not confirm')
    expect(within(alert).getByRole('link', { name: /Check Product/ })).toHaveAttribute('href', '/app/products/P-AVAIL1')
    expect(screen.getByDisplayValue(/Fitting notes/)).toBeVisible()
    expect(screen.getByText('Selected to upload on save: jackie.png')).toBeVisible()
  })

  it('uploads one image, shows the persisted saved state after reload, and removes it back to empty', async () => {
    const user = userEvent.setup()
    const fetchSpy = vi.spyOn(globalThis, 'fetch')
    let imageState: { fileName: string } | null = null

    fetchSpy.mockImplementation(async (input, init) => {
      const url = String(input)

      if (url.endsWith('/auth/me')) {
        return authMeResponse()
      }

      if (url.endsWith('/products/P-IMG001') && init?.method === 'GET') {
        return jsonResponse({
          state: 'active',
          product: {
            id: 'P-IMG001',
            name: 'Celeste Gown',
            shortDescription: null,
            image: imageState,
            lifecycleStatus: 'concept',
            productStatus: 'active',
            productCategory: null,
            collection: null,
            createdAt: '2026-07-01T18:33:00.000Z',
            createdBy: {
              id: 1,
              email: 'admin@example.com',
            },
          },
          collections: [],
        })
      }

      if (url.endsWith('/products/P-IMG001') && init?.method === 'PUT') {
        const { entries, imageFileName } = readFormData(init.body)

        if (imageFileName) {
          imageState = { fileName: imageFileName }
        } else if (entries.removeImage === 'true') {
          imageState = null
        }

        return jsonResponse({
          id: 'P-IMG001',
          name: 'Celeste Gown',
          shortDescription: null,
          image: imageState,
          lifecycleStatus: 'concept',
          productStatus: 'active',
          productCategory: null,
          collection: null,
          createdAt: '2026-07-01T18:33:00.000Z',
          createdBy: {
            id: 1,
            email: 'admin@example.com',
          },
        })
      }

      throw new Error(`Unexpected request: ${url}`)
    })

    seedStoredSession()

    renderProductsRoute('/app/products/P-IMG001')

    expect(
      await screen.findByRole('heading', { name: 'Celeste Gown' }),
    ).toBeInTheDocument()
    expect(screen.getByText('No product image uploaded.')).toBeInTheDocument()

    await user.upload(
      screen.getByLabelText('Upload image'),
      new File(['image-binary'], 'celeste-gown.png', { type: 'image/png' }),
    )
    await user.click(screen.getByRole('button', { name: 'Save changes' }))

    await waitFor(() => {
      const requestInit = fetchSpy.mock.calls.find(
        ([requestUrl, request]) =>
          String(requestUrl).endsWith('/products/P-IMG001') &&
          request?.method === 'PUT',
      )?.[1]

      expect(requestInit?.body).toBeInstanceOf(FormData)
      expect(readFormData(requestInit?.body).imageFileName).toBe(
        'celeste-gown.png',
      )
    })

    expect(
      await screen.findByText('Saved image: celeste-gown.png'),
    ).toBeInTheDocument()

    expect(await screen.findAllByText('Saved Celeste Gown.')).toHaveLength(1)
    cleanup()

    renderProductsRoute('/app/products/P-IMG001')

    expect(
      await screen.findByText('Saved image: celeste-gown.png'),
    ).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Remove image' }))
    expect(
      screen.getByText('Current image will be removed on save.'),
    ).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Save changes' }))

    await waitFor(() => {
      const requestInit = [...fetchSpy.mock.calls]
        .reverse()
        .find(
          ([requestUrl, request]) =>
            String(requestUrl).endsWith('/products/P-IMG001') &&
            request?.method === 'PUT',
        )?.[1]

      expect(readFormData(requestInit?.body).entries.removeImage).toBe('true')
      expect(readFormData(requestInit?.body).imageFileName).toBeNull()
    })

    expect(
      await screen.findByText('No product image uploaded.'),
    ).toBeInTheDocument()
    expect(await screen.findAllByText('Saved Celeste Gown.')).toHaveLength(1)
  })

  it('changes Product availability independently while preserving unsaved edits', async () => {
    const user = userEvent.setup()
    let resolveInactivation!: (value: Response) => void
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockImplementation(async (input, init) => {
        const url = String(input)

        if (url.endsWith('/auth/me')) {
          return authMeResponse('operator')
        }

        if (url.endsWith('/products/P-AVAIL1') && init?.method === 'GET') {
          return jsonResponse({
            state: 'active',
            product: availabilityProduct('active'),
            collections: [],
          })
        }

        if (url.endsWith('/products') && init?.method === 'GET') {
          return jsonResponse({
            products: [availabilityProduct('active')],
            collections: [],
          })
        }

        if (
          url.includes('/products/P-AVAIL1/variants') &&
          init?.method === 'GET'
        ) {
          return jsonResponse({
            variants: [
              {
                id: 'PV-BASE01',
                productId: 'P-AVAIL1',
                name: 'Base',
                status: 'active',
                deletedAt: null,
                createdAt: '2026-07-01T18:33:00.000Z',
              },
            ],
          })
        }

        if (
          url.endsWith('/products/P-AVAIL1/inactivate') &&
          init?.method === 'POST'
        ) {
          return await new Promise<Response>((resolve) => {
            resolveInactivation = resolve
          })
        }

        if (
          url.endsWith('/products/P-AVAIL1/activate') &&
          init?.method === 'POST'
        ) {
          return jsonResponse(availabilityProduct('active'))
        }

        throw new Error(`Unexpected request: ${url}`)
      })

    seedStoredSession('operator')
    renderProductsRoute('/app/products/P-AVAIL1')

    expect(
      await screen.findByRole('heading', { name: 'Jackie' }),
    ).toBeInTheDocument()
    await user.clear(screen.getByLabelText(/product name/i))
    await user.type(screen.getByLabelText(/product name/i), 'Jackie Revised')

    await user.click(screen.getByRole('button', { name: 'Inactivate Product' }))
    const dialog = screen.getByRole('dialog', { name: 'Inactivate Product?' })
    expect(
      within(dialog).getByRole('radio', { name: /Product only/ }),
    ).toBeChecked()
    expect(
      within(dialog).getByRole('radio', {
        name: /Product and Active Variants/,
      }),
    ).not.toBeChecked()
    await user.click(
      within(dialog).getByRole('radio', {
        name: /Product and Active Variants/,
      }),
    )
    expect(
      within(dialog).getByRole('radio', {
        name: /Product and Active Variants/,
      }),
    ).toBeChecked()

    await user.click(
      within(dialog).getByRole('button', { name: 'Inactivate Product' }),
    )
    expect(
      within(dialog).getByRole('button', { name: 'Inactivating Product…' }),
    ).toBeDisabled()

    resolveInactivation(jsonResponse(availabilityProduct('inactive')))

    const notices = within(screen.getByRole('region', { name: /Notifications/ }))
    expect(
      await notices.findByText(
        'Jackie and active Product Variants inactivated.',
      ),
    ).toBeVisible()
    expect(screen.getAllByText('Jackie and active Product Variants inactivated.')).toHaveLength(1)
    expect(screen.getByDisplayValue('Jackie Revised')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Save changes' })).toBeEnabled()
    expect(
      screen.getByRole('button', { name: 'Activate Product' }),
    ).toBeInTheDocument()

    const inactivationRequest = fetchSpy.mock.calls.find(
      ([requestUrl, request]) =>
        String(requestUrl).endsWith('/products/P-AVAIL1/inactivate') &&
        request?.method === 'POST',
    )?.[1]
    expect(inactivationRequest?.body).toBe(
      JSON.stringify({ inactivateVariants: true }),
    )
    expect(
      fetchSpy.mock.calls.some(([, request]) => request?.method === 'PUT'),
    ).toBe(false)

    await user.click(screen.getByRole('button', { name: 'Activate Product' }))

    expect(await notices.findByText('Jackie activated.')).toBeVisible()
    expect(screen.getAllByText('Jackie activated.')).toHaveLength(1)
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.getByDisplayValue('Jackie Revised')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Save changes' })).toBeEnabled()
  })

  it('checks an uncertain activation without repeating it or discarding edits', async () => {
    const user = userEvent.setup()
    let attempts = 0
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const { pathname } = new URL(String(input))
      if (pathname === '/auth/me') return authMeResponse()
      if (init?.method === 'POST') {
        attempts++
        throw new TypeError('Failed to fetch')
      }
      if (pathname === '/products') return jsonResponse({ products: [], collections: [] })
      if (pathname.endsWith('/variants')) return jsonResponse({ variants: [] })
      return jsonResponse({
        state: 'active',
        product: availabilityProduct(attempts ? 'active' : 'inactive'),
        collections: [],
      })
    })
    seedStoredSession()
    renderProductsRoute('/app/products/P-AVAIL1')
    await user.type(await screen.findByLabelText(/short product description/i), 'Draft')
    await user.click(screen.getByRole('button', { name: 'Activate Product' }))
    expect(await screen.findByText('Could not confirm whether Jackie was activated.')).toBeVisible()
    await user.click(screen.getByRole('button', { name: 'Refresh' }))
    expect(await screen.findByRole('button', { name: 'Inactivate Product' })).toBeVisible()
    expect(screen.getByDisplayValue(/Draft/)).toBeVisible()
    expect(attempts).toBe(1)
  })

  it.each([
    ['Activate Product', 'activate', false],
    ['Delete', 'delete', false],
    ['Restore', 'restore', true],
  ] as const)('reports a rejected detail action in one toast for %s', async (label, action, deleted) => {
    const user = userEvent.setup()
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const { pathname } = new URL(String(input))
      if (pathname === '/auth/me') return authMeResponse()
      if (init?.method !== 'GET') return jsonResponse({ message: 'Access denied.' }, { status: 403 })
      if (pathname === '/products') return jsonResponse({ products: [], collections: [] })
      if (pathname.endsWith('/variants')) return jsonResponse({ variants: [] })
      const product = availabilityProduct('inactive')
      return jsonResponse(deleted
        ? { state: 'deleted', product: { ...product, deletedAt: '2026-07-08T18:33:00.000Z' } }
        : { state: 'active', product, collections: [] })
    })
    seedStoredSession()
    renderProductsRoute('/app/products/P-AVAIL1')
    await user.click(await screen.findByRole('button', { name: label }))
    expect(await screen.findByText(`Unable to ${action} Jackie.`)).toBeVisible()
    expect(screen.getAllByText('Access denied.')).toHaveLength(1)
    expect(screen.getByRole('button', { name: 'Dismiss notification' })).toBeVisible()
  })

  it('omits the Variant choice when none are Active and preserves the prior state after failure', async () => {
    const user = userEvent.setup()
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input)

      if (url.endsWith('/auth/me')) {
        return authMeResponse()
      }

      if (url.endsWith('/products/P-AVAIL1') && init?.method === 'GET') {
        return jsonResponse({
          state: 'active',
          product: availabilityProduct('active'),
          collections: [],
        })
      }

      if (url.endsWith('/products') && init?.method === 'GET') {
        return jsonResponse({
          products: [availabilityProduct('active')],
          collections: [],
        })
      }

      if (
        url.includes('/products/P-AVAIL1/variants') &&
        init?.method === 'GET'
      ) {
        return jsonResponse({ variants: [] })
      }

      if (
        url.endsWith('/products/P-AVAIL1/inactivate') &&
        init?.method === 'POST'
      ) {
        return jsonResponse(
          { message: 'Product availability could not be changed.' },
          { status: 500 },
        )
      }

      throw new Error(`Unexpected request: ${url}`)
    })

    seedStoredSession()
    renderProductsRoute('/app/products/P-AVAIL1')

    expect(
      await screen.findByRole('heading', { name: 'Jackie' }),
    ).toBeInTheDocument()
    await user.type(
      screen.getByLabelText(/short product description/i),
      'Pending fitting note',
    )
    await user.click(screen.getByRole('button', { name: 'Inactivate Product' }))

    const dialog = screen.getByRole('dialog', { name: 'Inactivate Product?' })
    expect(
      within(dialog).getByText(/no Active Product Variants/),
    ).toBeInTheDocument()
    expect(within(dialog).queryByRole('radio')).not.toBeInTheDocument()
    await user.click(
      within(dialog).getByRole('button', { name: 'Inactivate Product' }),
    )

    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      'Product availability could not be changed.',
    )
    expect(screen.getByDisplayValue('Pending fitting note')).toBeInTheDocument()
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }))
    expect(screen.getByRole('button', { name: 'Save changes' })).toBeEnabled()
    await user.click(screen.getByRole('button', { name: 'Inactivate Product' }))
    expect(within(screen.getByRole('dialog')).queryByRole('alert')).not.toBeInTheDocument()
  })
})

function renderProductsRoute(
  initialEntry = '/app/products',
  options?: { strictMode?: boolean },
) {
  const router = createRouter({
    routeTree,
    history: createMemoryHistory({
      initialEntries: [initialEntry],
    }),
  })
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
      },
    },
  })

  const content = (
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  )

  return {
    router,
    ...render(
      options?.strictMode ? <StrictMode>{content}</StrictMode> : content,
    ),
  }
}

function jsonResponse(body: unknown, init?: ResponseInit) {
  return new Response(JSON.stringify(body), {
    status: init?.status ?? 200,
    headers: {
      'Content-Type': 'application/json',
    },
  })
}

function availabilityProduct(productStatus: 'active' | 'inactive') {
  return {
    id: 'P-AVAIL1',
    name: 'Jackie',
    shortDescription: null,
    image: null,
    lifecycleStatus: 'testing',
    productStatus,
    productCategory: 'dress',
    collection: null,
    createdAt: '2026-07-01T18:33:00.000Z',
    createdBy: {
      id: 2,
      email: 'operator@example.com',
    },
  }
}

function productSummary(
  overrides: Partial<ReturnType<typeof availabilityProduct>> & {
    id: string
    name: string
    deletedAt?: string
  },
) {
  return {
    ...availabilityProduct(overrides.productStatus ?? 'active'),
    ...overrides,
  }
}

type TestRole = 'admin' | 'operator'

const testUserByRole = {
  admin: {
    id: 1,
    email: 'admin@example.com',
    role: 'admin',
    active: true,
  },
  operator: {
    id: 2,
    email: 'operator@example.com',
    role: 'operator',
    active: true,
  },
} satisfies Record<
  TestRole,
  { id: number; email: string; role: TestRole; active: boolean }
>

function authMeResponse(role: TestRole = 'admin') {
  return jsonResponse({
    tokenType: 'Bearer',
    expiresAt: '2026-07-28T18:33:00.000Z',
    user: testUserByRole[role],
  })
}

function seedStoredSession(role: TestRole = 'admin') {
  localStorage.setItem(
    AUTH_SESSION_STORAGE_KEY,
    JSON.stringify({
      token: 'opaque-access-token',
      tokenType: 'Bearer',
      expiresAt: '2026-07-28T18:33:00.000Z',
      user: testUserByRole[role],
    }),
  )
}

function readFormData(body: BodyInit | null | undefined) {
  if (!(body instanceof FormData)) {
    throw new Error('Expected request body to be FormData.')
  }

  const entries: Record<string, string> = {}
  let imageFileName: string | null = null

  body.forEach((value, key) => {
    if (value instanceof File) {
      if (key === 'image') {
        imageFileName = value.name
      }

      return
    }

    entries[key] = value
  })

  return { entries, imageFileName }
}

async function selectProductFilter(
  user: ReturnType<typeof userEvent.setup>,
  label: string,
  value: string,
) {
  if (!screen.queryByRole('dialog', { name: 'Table filters' })) {
    await user.click(await screen.findByRole('button', { name: 'Filter' }))
  }
  await user.click(
    within(
      await screen.findByRole('dialog', { name: 'Table filters' }),
    ).getByRole('button', { name: new RegExp(label) }),
  )
  await user.click(screen.getByRole('button', { name: value }))
  await user.click(screen.getByRole('button', { name: 'Close filters' }))
}
