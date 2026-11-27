import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createMemoryHistory, createRouter, RouterProvider } from '@tanstack/react-router'
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { AUTH_SESSION_STORAGE_KEY } from '@/lib/auth/session-storage'
import { routeTree } from '../routeTree.gen'

describe('authenticated app shell routes', () => {
  afterEach(() => {
    cleanup()
    localStorage.clear()
    setViewportWidth(1024)
    vi.restoreAllMocks()
  })

  it('redirects visitors with an active session from the public home to the app', async () => {
    seedStoredSession()
    mockCurrentSession()
    const router = createTestRouter('/')

    renderWithProviders(router)

    expect(await screen.findByRole('heading', { name: 'Home' })).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/app')
    expect(router.history.length).toBe(1)
  })

  it('shows the public home when there is no stored session', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch')
    const router = createTestRouter('/')

    renderWithProviders(router)

    expect(
      await screen.findByRole('heading', { name: 'Guardiola Foundry' })
    ).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/')
    expect(fetchSpy).not.toHaveBeenCalled()
  })

  it('shows the public home when the server rejects the stored session', async () => {
    seedStoredSession()
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(null, { status: 401 }))
    const router = createTestRouter('/')

    renderWithProviders(router)

    expect(
      await screen.findByRole('heading', { name: 'Guardiola Foundry' })
    ).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/')
    expect(localStorage.getItem(AUTH_SESSION_STORAGE_KEY)).toBeNull()
  })

  it('redirects unauthenticated visitors to sign-in before shell content renders', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch')
    const router = createTestRouter('/app')

    renderWithProviders(router)

    expect(
      await screen.findByRole('heading', { name: /sign in to guardiola foundry/i })
    ).toBeInTheDocument()
    expect(screen.queryByText(/a calm operating view for the atelier/i)).not.toBeInTheDocument()
    expect(fetchSpy).not.toHaveBeenCalled()
  })

  it('renders the authenticated home route inside the shared shell', async () => {
    seedStoredSession()
    mockCurrentSession()

    const router = createTestRouter('/app')

    renderWithProviders(router)

    expect(
      await screen.findByRole('heading', { name: 'Home' })
    ).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Work in progress…' })).toBeInTheDocument()
    expect(screen.getByAltText('Guardiola Bridal')).toBeInTheDocument()
    expect(screen.getByText('admin@example.com')).toBeInTheDocument()
    expect(screen.getByText('Admin')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Home' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Products' })).toHaveAttribute(
      'href',
      '/app/products'
    )
    expect(screen.getByRole('button', { name: 'Home' })).not.toHaveAttribute('aria-current')
  })

  it('renders route-specific page identity and the live products workspace inside the shell', async () => {
    seedStoredSession()
    mockCurrentSession()

    const router = createTestRouter('/app/products')

    renderWithProviders(router)

    expect(await screen.findByRole('heading', { name: 'Products' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Create product' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Products' })).toHaveAttribute(
      'aria-current',
      'page'
    )
    expect(screen.getByRole('button', { name: 'Home' })).not.toHaveAttribute('aria-current')
  })

  it('keeps the main navigation ordered and moves between authenticated work-area routes', async () => {
    const user = userEvent.setup()

    seedStoredSession()
    mockCurrentSession()

    const router = createTestRouter('/app')

    renderWithProviders(router)

    await screen.findByRole('heading', { name: 'Home' })

    const navigationLabels = [
      screen.getByRole('button', { name: 'Home' }).textContent,
      screen.getByRole('link', { name: 'Products' }).textContent,
      screen.getByRole('link', { name: 'Materials' }).textContent,
      screen.getByRole('link', { name: 'Inventory' }).textContent,
      screen.getByRole('link', { name: 'Pattern Sets' }).textContent,
      screen.getByRole('link', { name: 'Bills of Materials' }).textContent,
    ]

    expect(navigationLabels).toEqual([
      'Home',
      'Products',
      'Materials',
      'Inventory',
      'Pattern Sets',
      'Bills of Materials',
    ])

    await user.click(screen.getByRole('link', { name: 'Inventory' }))

    expect(await screen.findByRole('heading', { name: 'Inventory' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Work in progress…' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Inventory' })).toHaveAttribute('aria-current', 'page')
  })

  it('restores the collapsed desktop rail after the shell remounts', async () => {
    const user = userEvent.setup()

    seedStoredSession()
    mockCurrentSession()

    const firstRender = renderWithProviders(createTestRouter('/app'))

    expect(await screen.findByRole('heading', { name: 'Home' })).toBeInTheDocument()

    await user.keyboard('{Control>}b{/Control}')

    expect(getDesktopSidebar(firstRender.container)).toHaveAttribute('data-state', 'collapsed')

    firstRender.unmount()

    mockCurrentSession()

    const secondRender = renderWithProviders(createTestRouter('/app/products'))

    expect(await screen.findByRole('heading', { name: 'Products' })).toBeInTheDocument()
    expect(getDesktopSidebar(secondRender.container)).toHaveAttribute('data-state', 'collapsed')
  })

  it('resets the authenticated content region to the top when authenticated routes change', async () => {
    const user = userEvent.setup()

    seedStoredSession()
    mockCurrentSession()

    const { container } = renderWithProviders(createTestRouter('/app'))

    expect(await screen.findByRole('heading', { name: 'Home' })).toBeInTheDocument()

    const contentRegion = getAuthenticatedContentRegion(container)
    contentRegion.scrollTop = 240

    await user.click(screen.getByRole('link', { name: 'Inventory' }))

    expect(await screen.findByRole('heading', { name: 'Inventory' })).toBeInTheDocument()
    expect(getAuthenticatedContentRegion(container).scrollTop).toBe(0)
  })

  it('dismisses the mobile shell before navigating to another authenticated route', async () => {
    const user = userEvent.setup()

    seedStoredSession()
    mockCurrentSession()
    setViewportWidth(375)

    const router = createTestRouter('/app')

    renderWithProviders(router)

    expect(await screen.findByRole('heading', { name: 'Home' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /toggle sidebar/i }))
    expect(await screen.findByRole('dialog', { name: 'Sidebar' })).toBeInTheDocument()

    await user.click(screen.getByRole('link', { name: 'Products' }))

    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/app/products')
      expect(screen.queryByRole('dialog', { name: 'Sidebar' })).not.toBeInTheDocument()
    })
  })

  it('shows user settings in the shared shell and keeps password change behavior intact', async () => {
    const user = userEvent.setup()

    seedStoredSession()
    vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(currentSessionResponse())
      .mockResolvedValueOnce(new Response(null, { status: 204 }))

    const router = createTestRouter('/app/user-settings')

    renderWithProviders(router)

    expect(await screen.findByText('Account details')).toBeInTheDocument()
    expect(screen.getByText('Email')).toBeInTheDocument()
    expect(screen.getAllByText('admin@example.com')).toHaveLength(2)
    expect(screen.getByText('Role')).toBeInTheDocument()
    expect(screen.getAllByText('Admin')).toHaveLength(2)

    await user.type(screen.getByLabelText(/current password/i), 'Password123')
    await user.type(screen.getByLabelText(/new password/i), 'NewPassword123')
    await user.click(screen.getByRole('button', { name: /change password/i }))

    await waitFor(() => {
      expect(globalThis.fetch).toHaveBeenCalledWith(
        'http://localhost:3333/auth/change-password',
        expect.objectContaining({
          method: 'POST',
          headers: expect.objectContaining({
            Authorization: 'Bearer opaque-access-token',
            'Content-Type': 'application/json',
          }),
          body: JSON.stringify({
            currentPassword: 'Password123',
            newPassword: 'NewPassword123',
          }),
        })
      )
      expect(router.state.location.pathname).toBe('/sign-in')
    })

    expect(localStorage.getItem(AUTH_SESSION_STORAGE_KEY)).toBeNull()
  })

  it('signs out from the shared account menu and returns to sign-in', async () => {
    const user = userEvent.setup()

    seedStoredSession()
    vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(currentSessionResponse())
      .mockResolvedValueOnce(new Response(null, { status: 204 }))

    const router = createTestRouter('/app')

    renderWithProviders(router)

    expect(
      await screen.findByRole('heading', { name: 'Home' })
    ).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /open account menu/i }))

    const menu = await screen.findByRole('menu')
    await user.click(within(menu).getByRole('menuitem', { name: /log out/i }))

    await waitFor(() => {
      expect(globalThis.fetch).toHaveBeenCalledWith(
        'http://localhost:3333/auth/logout',
        expect.objectContaining({
          method: 'POST',
          headers: expect.objectContaining({
            Authorization: 'Bearer opaque-access-token',
          }),
        })
      )
      expect(router.state.location.pathname).toBe('/sign-in')
    })

    expect(localStorage.getItem(AUTH_SESSION_STORAGE_KEY)).toBeNull()
  })

  it('closes the account menu immediately when log out is selected', async () => {
    const user = userEvent.setup()
    let resolveLogoutRequest!: (response: Response) => void

    seedStoredSession()
    vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(currentSessionResponse())
      .mockImplementationOnce(
        () =>
          new Promise<Response>((resolve) => {
            resolveLogoutRequest = resolve
          })
      )

    const router = createTestRouter('/app/inventory')

    renderWithProviders(router)

    expect(await screen.findByRole('heading', { name: 'Inventory' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /open account menu/i }))
    const menu = await screen.findByRole('menu')

    await user.click(within(menu).getByRole('menuitem', { name: /log out/i }))

    await waitFor(() => {
      expect(screen.queryByRole('menu')).not.toBeInTheDocument()
      expect(router.state.location.pathname).toBe('/app/inventory')
    })

    resolveLogoutRequest(new Response(null, { status: 204 }))

    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/sign-in')
    })
  })
})

function createTestRouter(initialEntry: string) {
  return createRouter({
    routeTree,
    history: createMemoryHistory({
      initialEntries: [initialEntry],
    }),
  })
}

function renderWithProviders(router: ReturnType<typeof createTestRouter>) {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
      },
    },
  })

  return render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  )
}

function seedStoredSession() {
  localStorage.setItem(
    AUTH_SESSION_STORAGE_KEY,
    JSON.stringify({
      token: 'opaque-access-token',
      tokenType: 'Bearer',
      expiresAt: '2026-07-28T18:33:00.000Z',
      user: {
        id: 1,
        email: 'admin@example.com',
        role: 'admin',
        active: true,
      },
    })
  )
}

function mockCurrentSession() {
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
    const url = String(input)

    if (url.endsWith('/auth/me')) {
      return currentSessionResponse()
    }

    if (url.endsWith('/products') && init?.method === 'GET') {
      return new Response(
        JSON.stringify({
          products: [],
          collections: [
            { id: 1, name: '2025' },
            { id: 2, name: '2026' },
            { id: 3, name: '2027' },
          ],
        }),
        {
          status: 200,
          headers: {
            'Content-Type': 'application/json',
          },
        }
      )
    }

    return currentSessionResponse()
  })
}

function currentSessionResponse() {
  return new Response(
    JSON.stringify({
      tokenType: 'Bearer',
      expiresAt: '2026-07-28T18:33:00.000Z',
      user: {
        id: 1,
        email: 'admin@example.com',
        role: 'admin',
        active: true,
      },
    }),
    {
      status: 200,
      headers: {
        'Content-Type': 'application/json',
      },
    }
  )
}

function getDesktopSidebar(container: HTMLElement) {
  const sidebar = container.querySelector('[data-slot="sidebar"][data-state]')

  if (!sidebar) {
    throw new Error('Expected the desktop sidebar to be rendered.')
  }

  return sidebar
}

function getAuthenticatedContentRegion(container: HTMLElement) {
  const contentRegion = container.querySelector('[data-authenticated-content="true"]')

  if (!(contentRegion instanceof HTMLElement)) {
    throw new Error('Expected the authenticated content region to be rendered.')
  }

  return contentRegion
}

function setViewportWidth(width: number) {
  Object.defineProperty(window, 'innerWidth', {
    configurable: true,
    writable: true,
    value: width,
  })
}
