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

it('lets an Operator register, edit, and archive a Production Order', async () => {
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
    archived: false,
    currentImplementation: null,
  }
  const sixDigitOrder = {
    number: 100042,
    name: 'Silk overskirt',
    storeReference: null,
  }
  let overskirtArchived = false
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
      if (registered)
        return Response.json(
          overskirtArchived ? [order] : [sixDigitOrder, order],
        )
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
      pathname === '/production-orders/100042/archive' &&
      init?.method === 'POST'
    ) {
      overskirtArchived = true
      return Response.json({
        ...sixDigitOrder,
        archived: true,
        currentImplementation: null,
      })
    }
    if (
      pathname === '/production-orders/1042/archive' &&
      init?.method === 'POST'
    ) {
      order = { ...order, archived: true }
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
  expect(
    await screen.findByText('Production Order 01042 registered.'),
  ).toBeVisible()
  await waitFor(() =>
    expect(
      screen.getByRole('button', { name: 'Register Production Order' }),
    ).toHaveFocus(),
  )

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
  await user.click(
    table.getByRole('button', { name: 'Archive Production Order 100042' }),
  )
  expect(
    await screen.findByText('Production Order 100042 archived.'),
  ).toBeInTheDocument()
  expect(table.queryByRole('cell', { name: '100042' })).not.toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'Archived orders' })).toHaveFocus()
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
    await screen.findByText('Production Order 01042 updated.'),
  ).toBeVisible()
  await waitFor(() =>
    expect(
      screen.getByRole('button', { name: 'Edit Production Order' }),
    ).toHaveFocus(),
  )

  expect(
    await screen.findByRole('heading', { name: 'Custom cathedral veil' }),
  ).toBeInTheDocument()
  await act(async () => resolveDetailRefresh(Response.json(originalOrder)))
  expect(pendingDetailSignal?.aborted).toBe(true)
  expect(
    screen.getByRole('heading', { name: 'Custom cathedral veil' }),
  ).toBeInTheDocument()
  expect(screen.getByText('01042', { exact: true })).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Archive' }))
  expect(
    await screen.findByText('Production Order 01042 archived.'),
  ).toBeInTheDocument()
  expect(screen.getByText('Archived Production Order')).toBeInTheDocument()
  expect(
    screen.queryByRole('button', { name: 'Edit Production Order' }),
  ).not.toBeInTheDocument()
  expect(
    screen.queryByRole('button', { name: 'Unarchive' }),
  ).not.toBeInTheDocument()
  expect(
    screen.queryByRole('button', { name: 'Create from scratch' }),
  ).not.toBeInTheDocument()
})

it('starts an Implementation with an editable name and opens it from its Production Order', async () => {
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
  const bom = {
    id: 'BOM-ABCDEF',
    name: 'Chapel train requirements',
    kind: 'implementation',
    description: null,
    product: null,
    productVariant: null,
    productionOrder: { number: order.number, name: order.name },
    origin: null,
    deletedAt: null,
    descendantCount: 0,
    readOnlyReason: null,
    lineCount: 0,
    verifiedLineCount: 0,
    attentionCount: 0,
    costProjection: {
      availability: 'unavailable',
      amountCents: null,
      excludedLineCount: 0,
    },
    createdBy: { id: session.user.id, email: session.user.email },
    createdAt: '2026-12-02T18:00:00.000Z',
    updatedAt: '2026-12-02T18:00:00.000Z',
    lines: [],
  }
  let saved = false
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
    const { pathname } = new URL(String(input))
    if (pathname === '/auth/me') return Response.json(session)
    if (pathname === '/production-orders/1042') {
      if (init?.method === 'PUT') {
        const { name } = JSON.parse(String(init.body))
        order = { ...order, name }
      }
      return Response.json({
        ...order,
        archived: false,
        currentImplementation: saved ? { id: bom.id, name: bom.name } : null,
      })
    }
    if (pathname === '/bills-of-materials' && init?.method === 'POST') {
      expect(JSON.parse(String(init.body))).toEqual({
        kind: 'implementation',
        name: bom.name,
        description: null,
        productionOrderNumber: order.number,
        lines: [],
      })
      saved = true
      return Response.json(bom, { status: 201 })
    }
    const current = {
      ...bom,
      productionOrder: { number: order.number, name: order.name },
    }
    if (pathname === `/bills-of-materials/${bom.id}` && saved)
      return Response.json(current)
    if (pathname === '/bills-of-materials') {
      return Response.json({
        billsOfMaterials: [current],
        summary: {
          totalAvailable: 1,
          templateCount: 0,
          implementationCount: 1,
          withUnverifiedLinesCount: 0,
        },
      })
    }
    throw new Error(`Unexpected request: ${pathname}`)
  })
  const router = createRouter({
    routeTree,
    history: createMemoryHistory({
      initialEntries: ['/app/production-orders/1042'],
    }),
  })
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: Infinity } },
  })
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  )

  await user.click(
    await screen.findByRole('button', { name: 'Create from scratch' }),
  )
  const name = screen.getByRole('textbox', { name: 'BOM Name' })
  expect(name).toHaveValue('01042 / Custom chapel veil')
  await user.clear(name)
  await user.type(name, bom.name)
  await user.click(
    screen.getByRole('button', { name: 'Back to Production Order' }),
  )
  const discard = screen.getByRole('dialog', {
    name: 'Discard unsaved changes?',
  })
  await user.click(
    within(discard).getByRole('button', { name: 'Continue editing' }),
  )
  expect(name).toHaveValue(bom.name)
  await user.click(screen.getByRole('button', { name: 'Save BOM' }))

  const open = await screen.findByRole('link', { name: bom.name })
  expect(
    await screen.findAllByText(`BOM Implementation ${bom.name} created.`),
  ).toHaveLength(1)
  expect(open.closest('dl')).toHaveTextContent('Store Reference')
  expect(open).toHaveAttribute(
    'href',
    `/app/bills-of-materials?screen=builder&billOfMaterialsId=${bom.id}`,
  )
  expect(
    screen.queryByRole('button', { name: 'Create from scratch' }),
  ).toBeNull()
  await user.click(open)
  expect(await screen.findByRole('textbox', { name: 'BOM Name' })).toHaveValue(
    bom.name,
  )

  await user.click(screen.getByRole('button', { name: 'Back to catalog' }))
  await user.click(
    await screen.findByRole('link', { name: '01042 · Custom chapel veil' }),
  )
  await user.click(
    await screen.findByRole('button', { name: 'Edit Production Order' }),
  )
  const editOrder = within(
    screen.getByRole('dialog', { name: 'Edit Production Order' }),
  )
  const orderName = editOrder.getByLabelText('Production Order name')
  await user.clear(orderName)
  await user.type(orderName, 'Custom cathedral veil')
  await user.click(editOrder.getByRole('button', { name: 'Save changes' }))
  await screen.findByRole('heading', { name: 'Custom cathedral veil' })
  expect(screen.getByRole('link', { name: bom.name })).toBeInTheDocument()

  await user.click(screen.getByRole('link', { name: 'Bills of Materials' }))
  expect(
    await screen.findByRole('link', { name: '01042 · Custom cathedral veil' }),
  ).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: bom.name }))
  expect(
    await screen.findByText('01042 · Custom cathedral veil'),
  ).toBeInTheDocument()
})

it('retains a draft after a concurrent claim and reflects the occupying BOM on exit', async () => {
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
  const occupying = { id: 'BOM-GHJKMN', name: 'Saved by another Operator' }
  let occupied = false
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
    const { pathname } = new URL(String(input))
    if (pathname === '/auth/me') return Response.json(session)
    if (pathname === '/production-orders/1042') {
      return Response.json({
        number: 1042,
        name: 'Custom chapel veil',
        storeReference: null,
        archived: false,
        currentImplementation: occupied ? occupying : null,
      })
    }
    if (pathname === '/bills-of-materials' && init?.method === 'POST') {
      occupied = true
      return Response.json(
        {
          message: `Production Order already has ${occupying.name}.`,
          conflictingImplementation: occupying,
        },
        { status: 409 },
      )
    }
    throw new Error(`Unexpected request: ${pathname}`)
  })
  const router = createRouter({
    routeTree,
    history: createMemoryHistory({
      initialEntries: ['/app/production-orders/1042'],
    }),
  })
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: Infinity } },
  })
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  )

  await user.click(
    await screen.findByRole('button', { name: 'Create from scratch' }),
  )
  const name = screen.getByRole('textbox', { name: 'BOM Name' })
  await user.clear(name)
  await user.type(name, 'Independent draft')
  await user.click(screen.getByRole('button', { name: 'Save BOM' }))

  expect(await screen.findByRole('alert')).toHaveTextContent(occupying.name)
  expect(name).toHaveValue('Independent draft')
  await user.click(
    screen.getByRole('button', { name: 'Back to Production Order' }),
  )
  const discard = screen.getByRole('dialog', {
    name: 'Discard unsaved changes?',
  })
  await user.click(
    within(discard).getByRole('button', { name: 'Discard draft' }),
  )
  expect(
    await screen.findByRole('link', { name: occupying.name }),
  ).toBeInTheDocument()
  expect(
    screen.queryByRole('button', { name: 'Create from scratch' }),
  ).toBeNull()
})

it.each(['table', 'detail'])(
  'identifies the recovered BOM when an Admin unarchives from the %s',
  async (source) => {
    const user = userEvent.setup()
    const session = {
      tokenType: 'Bearer',
      expiresAt: '2027-11-27T18:00:00.000Z',
      user: { id: 1, email: 'admin@example.com', role: 'admin', active: true },
    }
    localStorage.setItem(
      AUTH_SESSION_STORAGE_KEY,
      JSON.stringify({ ...session, token: 'admin-token' }),
    )
    const order = {
      number: 1042,
      name: 'Finished veil',
      storeReference: null,
      archived: true,
      currentImplementation: null,
    }
    const recovered = { id: 'BOM-ABCDEF', name: 'Chapel veil requirements' }
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = new URL(String(input))
      if (url.pathname === '/auth/me') return Response.json(session)
      if (url.pathname === '/production-orders')
        return Response.json(
          (url.searchParams.get('archived') === 'true') === order.archived
            ? [order]
            : [],
        )
      if (url.pathname === '/production-orders/1042')
        return Response.json(order)
      if (
        url.pathname === '/production-orders/1042/unarchive' &&
        init?.method === 'POST'
      ) {
        order.archived = false
        return Response.json({
          order: {
            ...order,
            archived: false,
            currentImplementation: recovered,
          },
          recoveredImplementation: recovered,
        })
      }
      throw new Error(`Unexpected request: ${url}`)
    })
    const router = createRouter({
      routeTree,
      history: createMemoryHistory({
        initialEntries: ['/app/production-orders'],
      }),
    })
    render(
      <QueryClientProvider
        client={
          new QueryClient({ defaultOptions: { queries: { retry: false } } })
        }
      >
        <RouterProvider router={router} />
      </QueryClientProvider>,
    )
    await user.click(
      await screen.findByRole('link', { name: 'Archived orders' }),
    )
    if (source === 'detail')
      await user.click(
        await screen.findByRole('link', { name: /Finished veil/ }),
      )
    expect(
      screen.queryByRole('button', { name: 'Edit Production Order' }),
    ).not.toBeInTheDocument()
    await user.click(await screen.findByRole('button', { name: /^Unarchive/ }))
    expect(
      await screen.findByText(
        'Recovered BOM Chapel veil requirements (BOM-ABCDEF).',
      ),
    ).toBeVisible()
    expect(screen.getByText('Production Order 01042 unarchived.')).toBeVisible()
    if (source === 'detail') {
      expect(
        await screen.findByRole('link', { name: recovered.name }),
      ).toBeInTheDocument()
    } else {
      expect(
        await screen.findByText('No archived Production Orders.'),
      ).toBeInTheDocument()
      expect(screen.getByRole('link', { name: 'Active orders' })).toHaveFocus()
    }
  },
)

it.each(['archive', 'delete', 'restore'])(
  'refreshes a stale order after %s without repeating the mutation',
  async (action) => {
    const user = userEvent.setup()
    const session = {
      tokenType: 'Bearer',
      token: 'operator-token',
      expiresAt: '2027-11-27T18:00:00.000Z',
      user: {
        id: 1,
        email: 'operator@example.com',
        role: action === 'restore' ? 'admin' : 'operator',
        active: true,
      },
    }
    localStorage.setItem(AUTH_SESSION_STORAGE_KEY, JSON.stringify(session))
    const order = { number: 1042, name: 'Veil', storeReference: null }
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    let attempts = 0
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const { pathname } = new URL(String(input))
      if (pathname === '/auth/me') return Response.json(session)
      if (pathname === '/production-orders')
        return Response.json(attempts ? [] : [order])
      if (
        pathname ===
          (action === 'delete'
            ? '/production-orders/1042'
            : `/production-orders/1042/${action}`) &&
        init?.method === (action === 'delete' ? 'DELETE' : 'POST')
      ) {
        attempts++
        return Response.json(
          { message: 'Active Production Order not found.' },
          { status: 404 },
        )
      }
      throw new Error(`Unexpected request: ${pathname}`)
    })
    const router = createRouter({
      routeTree,
      history: createMemoryHistory({
        initialEntries: [
          action === 'restore'
            ? '/app/production-orders?deleted=true'
            : '/app/production-orders',
        ],
      }),
    })
    render(
      <QueryClientProvider client={new QueryClient()}>
        <RouterProvider router={router} />
      </QueryClientProvider>,
    )
    await user.click(
      await screen.findByRole('button', {
        name: new RegExp(`^${action} Production Order 01042$`, 'i'),
      }),
    )
    expect(
      await screen.findByText(
        action === 'archive'
          ? 'Order 01042 is no longer available in this list.'
          : `Could not confirm ${action} for order 01042.`,
      ),
    ).toBeVisible()
    expect(
      screen.queryByText('Active Production Order not found.'),
    ).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Refresh list' }))
    expect(
      await screen.findByText(
        action === 'restore'
          ? 'No deleted Production Orders.'
          : 'No Production Orders registered yet.',
      ),
    ).toBeInTheDocument()
    expect(attempts).toBe(1)
  },
)

it.each([
  { role: 'operator', recovered: null },
  { role: 'admin', recovered: null },
  {
    role: 'admin',
    recovered: { id: 'BOM-ABCDEF', name: 'Chapel veil requirements' },
  },
])(
  'handles cancellation as $role with recovered BOM $recovered',
  async ({ role, recovered }) => {
    const user = userEvent.setup()
    const session = {
      tokenType: 'Bearer',
      expiresAt: '2027-11-27T18:00:00.000Z',
      user: { id: 1, email: 'staff@example.com', role, active: true },
    }
    localStorage.setItem(
      AUTH_SESSION_STORAGE_KEY,
      JSON.stringify({ ...session, token: 'staff-token' }),
    )
    const order = {
      number: 1042,
      name: 'Chapel veil',
      storeReference: 'A-10',
      archived: false,
      currentImplementation: null,
    }
    let deleted = false
    vi.spyOn(window, 'confirm')
      .mockReturnValueOnce(false)
      .mockReturnValueOnce(true)
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = new URL(String(input))
      if (url.pathname === '/auth/me') return Response.json(session)
      if (url.pathname === '/production-orders')
        return Response.json(
          (url.searchParams.get('deleted') === 'true') === deleted
            ? [order]
            : [],
        )
      if (
        url.pathname === '/production-orders/1042' &&
        init?.method === 'DELETE'
      ) {
        deleted = true
        return new Response(null, { status: 204 })
      }
      if (
        url.pathname === '/production-orders/1042/restore' &&
        init?.method === 'POST'
      ) {
        deleted = false
        return Response.json({ ...order, currentImplementation: recovered })
      }
      throw new Error(`Unexpected request: ${url}`)
    })
    const router = createRouter({
      routeTree,
      history: createMemoryHistory({
        initialEntries: ['/app/production-orders'],
      }),
    })
    render(
      <QueryClientProvider
        client={
          new QueryClient({ defaultOptions: { queries: { retry: false } } })
        }
      >
        <RouterProvider router={router} />
      </QueryClientProvider>,
    )
    const remove = await screen.findByRole('button', {
      name: 'Delete Production Order 01042',
    })
    await user.click(remove)
    expect(deleted).toBe(false)
    await user.click(remove)
    expect(
      await screen.findByText('No Production Orders registered yet.'),
    ).toBeVisible()
    if (role === 'operator') {
      expect(screen.queryByRole('link', { name: 'Deleted orders' })).toBeNull()
      return
    }
    await user.click(screen.getByRole('link', { name: 'Deleted orders' }))
    await user.click(
      await screen.findByRole('button', {
        name: 'Restore Production Order 01042',
      }),
    )
    expect(
      await screen.findByText('No deleted Production Orders.'),
    ).toBeVisible()
    expect(
      await screen.findByText('Production Order 01042 restored.'),
    ).toBeVisible()
    await waitFor(() =>
      expect(
        screen.getAllByRole('button', { name: 'Dismiss notification' }),
      ).toHaveLength(1),
    )
    if (recovered)
      expect(
        screen.getByText(
          'Recovered BOM Chapel veil requirements (BOM-ABCDEF).',
        ),
      ).toBeVisible()
    else expect(screen.queryByText(/Recovered BOM/)).toBeNull()
    const activeOrders = screen.getByRole('link', { name: 'Active orders' })
    expect(activeOrders).toHaveFocus()
    await user.click(activeOrders)
    expect(
      await screen.findByRole('link', { name: /Chapel veil/ }),
    ).toBeVisible()
  },
)

it.each([
  ['Register', 'lost response'],
  ['Edit', 'lost response'],
  ['Register', 'request timeout'],
])(
  'keeps the %s draft in the dialog through rejection and a %s',
  async (action, failure) => {
    const user = userEvent.setup()
    const session = {
      tokenType: 'Bearer',
      expiresAt: '2027-11-27T18:00:00.000Z',
      user: {
        id: 1,
        email: 'staff@example.com',
        role: 'operator',
        active: true,
      },
    }
    localStorage.setItem(
      AUTH_SESSION_STORAGE_KEY,
      JSON.stringify({ ...session, token: 'staff-token' }),
    )
    const editing = action === 'Edit'
    const path = editing ? '/production-orders/1042' : '/production-orders'
    let writes = 0
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const { pathname } = new URL(String(input))
      if (pathname === '/auth/me') return Response.json(session)
      if (pathname !== path) throw new Error(`Unexpected request: ${pathname}`)
      if (init?.method === 'GET')
        return Response.json(
          editing
            ? {
                number: 1042,
                name: 'Veil',
                storeReference: null,
                archived: false,
                currentImplementation: null,
              }
            : [],
        )
      writes++
      if (writes === 1)
        return Response.json({ message: 'Order rejected.' }, { status: 422 })
      if (failure === 'request timeout')
        return Response.json({ message: 'Request timed out.' }, { status: 408 })
      throw new TypeError('Failed to fetch')
    })
    const router = createRouter({
      routeTree,
      history: createMemoryHistory({ initialEntries: [`/app${path}`] }),
    })
    render(
      <QueryClientProvider client={new QueryClient()}>
        <RouterProvider router={router} />
      </QueryClientProvider>,
    )
    await user.click(
      await screen.findByRole('button', { name: `${action} Production Order` }),
    )
    const dialog = within(screen.getByRole('dialog'))
    const name = dialog.getByLabelText('Production Order name')
    const reference = dialog.getByLabelText('Store Reference')
    await user.clear(name)
    await user.type(name, 'Custom veil')
    await user.type(reference, '0042')
    const submit = dialog.getByRole('button', {
      name: editing ? 'Save changes' : 'Register',
    })
    await user.click(submit)
    expect(await dialog.findByRole('alert')).toHaveTextContent(
      'Order rejected.',
    )
    expect(name).toHaveValue('Custom veil')
    expect(reference).toHaveValue('0042')
    await user.click(submit)
    const check = await dialog.findByRole('link', { name: /Check/ })
    expect(dialog.getByRole('alert')).toHaveTextContent('Could not confirm')
    expect(check).toHaveAttribute('href', `/app${path}`)
    expect(check).toHaveAttribute('target', '_blank')
    expect(name).toHaveValue('Custom veil')
    expect(reference).toHaveValue('0042')
    expect(writes).toBe(2)
  },
)
