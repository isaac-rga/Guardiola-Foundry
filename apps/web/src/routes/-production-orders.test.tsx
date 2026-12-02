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
import { afterEach, expect, it, vi } from 'vitest'

import { AUTH_SESSION_STORAGE_KEY } from '@/lib/auth/session-storage'
import { routeTree } from '../routeTree.gen'

afterEach(() => {
  cleanup()
  localStorage.clear()
  vi.restoreAllMocks()
})

it('lets an Operator register, open, and edit a Production Order', async () => {
  const user = userEvent.setup()
  const session = {
    tokenType: 'Bearer',
    expiresAt: '2027-11-27T18:00:00.000Z',
    user: {
      id: 1,
      email: 'operator@example.com',
      role: 'operator',
      active: true,
    },
  }
  localStorage.setItem(
    AUTH_SESSION_STORAGE_KEY,
    JSON.stringify({ ...session, token: 'operator-token' }),
  )
  let order = {
    number: 1042,
    name: 'Custom chapel veil',
    storeReference: '0042',
  }
  const sixDigitOrder = {
    number: 100042,
    name: 'Silk overskirt',
    storeReference: null,
  }
  let registered = false
  let resolveInitialList!: (response: Response) => void
  let pendingListSignal: AbortSignal | null | undefined
  let resolveDetailRefresh!: (response: Response) => void
  let holdDetailRead = false
  let pendingDetailSignal: AbortSignal | null | undefined
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
    const { pathname } = new URL(String(input))
    if (pathname === '/auth/me') return Response.json(session)
    expect(new Headers(init?.headers).get('Authorization')).toBe(
      'Bearer operator-token',
    )
    if (pathname === '/production-orders' && init?.method === 'POST') {
      expect(JSON.parse(String(init.body))).toEqual({
        name: 'Custom chapel veil',
        storeReference: '0042',
      })
      registered = true
      return Response.json(order, { status: 201 })
    }
    if (pathname === '/production-orders') {
      if (registered) return Response.json([sixDigitOrder, order])
      pendingListSignal = init?.signal
      return new Promise<Response>((resolve) => {
        resolveInitialList = resolve
      })
    }
    if (
      pathname === '/production-orders/1042' &&
      init?.method === 'PUT' &&
      registered
    ) {
      const { name, storeReference } = JSON.parse(String(init.body))
      order = { ...order, name, storeReference }
      return Response.json(order)
    }
    if (
      registered &&
      ['/production-orders/1042', '/production-orders/0001042'].includes(
        pathname,
      )
    ) {
      if (holdDetailRead) {
        pendingDetailSignal = init?.signal
        return new Promise<Response>((resolve) => {
          resolveDetailRefresh = resolve
        })
      }
      return Response.json(order)
    }
    throw new Error(`Unexpected request: ${pathname}`)
  })
  const router = createRouter({
    routeTree,
    history: createMemoryHistory({ initialEntries: ['/app'] }),
  })
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  )

  await user.click(
    await screen.findByRole('link', { name: 'Production Orders' }),
  )
  expect(
    await screen.findByRole('heading', { name: 'Production Orders' }),
  ).toBeInTheDocument()
  await waitFor(() => expect(pendingListSignal).toBeDefined())
  await user.click(
    screen.getByRole('button', { name: 'Register Production Order' }),
  )

  const form = within(
    screen.getByRole('dialog', { name: 'Register Production Order' }),
  )
  await user.type(
    form.getByLabelText('Production Order name'),
    'Custom chapel veil',
  )
  await user.type(form.getByLabelText('Store Reference'), '0042')
  await user.click(form.getByRole('button', { name: 'Register' }))

  const orderLink = await screen.findByRole('link', {
    name: 'Custom chapel veil, Production Order 01042',
  })
  expect(orderLink).toHaveAttribute('href', '/app/production-orders/1042')
  const table = within(
    screen.getByRole('table', { name: 'Registered Production Orders' }),
  )
  expect(table.getByRole('cell', { name: '01042' })).toBeInTheDocument()
  expect(table.getByRole('cell', { name: '100042' })).toBeInTheDocument()
  await act(async () => resolveInitialList(Response.json([])))
  expect(pendingListSignal?.aborted).toBe(true)
  await user.click(orderLink)
  expect(
    await screen.findByRole('heading', { name: 'Custom chapel veil' }),
  ).toBeInTheDocument()
  expect(screen.getByText('01042', { exact: true })).toBeInTheDocument()
  expect(screen.getByText('0042', { exact: true })).toBeInTheDocument()

  const originalOrder = order
  await user.click(
    screen.getByRole('link', { name: 'Back to Production Orders' }),
  )
  await screen.findByRole('heading', { name: 'Production Orders' })
  holdDetailRead = true
  await act(() => router.history.push('/app/production-orders/0001042'))
  await waitFor(() => expect(pendingDetailSignal).toBeDefined())
  await user.click(
    await screen.findByRole('button', { name: 'Edit Production Order' }),
  )
  const editForm = within(
    screen.getByRole('dialog', { name: 'Edit Production Order' }),
  )
  await user.clear(editForm.getByLabelText('Production Order name'))
  await user.type(
    editForm.getByLabelText('Production Order name'),
    'Custom cathedral veil',
  )
  await user.click(editForm.getByRole('button', { name: 'Save changes' }))

  expect(
    await screen.findByRole('heading', { name: 'Custom cathedral veil' }),
  ).toBeInTheDocument()
  await act(async () => resolveDetailRefresh(Response.json(originalOrder)))
  expect(pendingDetailSignal?.aborted).toBe(true)
  expect(
    screen.getByRole('heading', { name: 'Custom cathedral veil' }),
  ).toBeInTheDocument()
  expect(screen.getByText('01042', { exact: true })).toBeInTheDocument()
})
