import type {
  BillOfMaterialsDetail,
  ProductSummary,
} from '@guardiola-foundry/shared-types'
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
import { afterEach, describe, expect, it, vi } from 'vitest'

import { AUTH_SESSION_STORAGE_KEY } from '@/lib/auth/session-storage'
import { routeTree } from '../routeTree.gen'

describe('Bills of Materials route', () => {
  afterEach(() => {
    cleanup()
    localStorage.clear()
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('redirects an unauthenticated visitor to the existing sign-in flow', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch')

    renderBillsOfMaterialsRoute()

    expect(
      await screen.findByRole('heading', {
        name: /sign in to guardiola foundry/i,
      }),
    ).toBeInTheDocument()
    expect(fetchSpy).not.toHaveBeenCalled()
  })

  it('returns a retired Variant Implementation route to the catalog', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = new URL(String(input))
      if (url.pathname === '/auth/me') return jsonResponse(sessionFixture())
      if (url.pathname === '/bills-of-materials' && init?.method === 'GET') {
        return jsonResponse(catalogResponse([]))
      }
      throw new Error(`Unexpected request: ${url.pathname}`)
    })

    seedStoredSession()
    renderBillsOfMaterialsRoute(
      '/app/bills-of-materials?screen=builder&kind=implementation&productVariantId=PV-STALE2',
    )

    expect(
      await screen.findByText('No Bills of Materials registered yet.'),
    ).toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: 'Include deleted' }),
    ).not.toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'Create Template' }),
    ).toBeInTheDocument()
    expect(
      screen.queryByRole('textbox', { name: 'BOM Name' }),
    ).not.toBeInTheDocument()
  })

  it('prepares an edited Template copy from a Production Order before saving', async () => {
    const user = userEvent.setup()
    const template = billOfMaterialsDetailFixture()
    const order = { number: 42, name: 'Custom Jackie', storeReference: null }
    const implementation = { id: 'BOM-ABCDEF', name: '00042 / Custom Jackie' }
    let saved = false
    let deleted = false
    let occupied = false
    let sourceLineRemoved = false
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = new URL(String(input))
      if (url.pathname === '/auth/me') return jsonResponse(sessionFixture())
      if (url.pathname === '/production-orders/42') {
        return jsonResponse({
          ...order,
          archived: false,
          currentImplementation: saved
            ? implementation
            : occupied
              ? { id: 'BOM-OTHER2', name: 'Another Implementation' }
              : null,
        })
      }
      if (url.pathname === '/bills-of-materials') {
        expect(url.searchParams.get('kind')).toBe('template')
        return jsonResponse(
          catalogResponse(
            url.searchParams.get('search') === 'Jackie' ? [template] : [],
          ),
        )
      }
      if (url.pathname === `/bills-of-materials/${template.id}`)
        return jsonResponse(
          deleted ? { ...template, deletedAt: template.updatedAt } : template,
        )
      if (
        url.pathname === `/bills-of-materials/${template.id}/implementations` &&
        init?.method === 'POST'
      ) {
        const payload = JSON.parse(String(init.body))
        expect(payload).toMatchObject({
          name: implementation.name,
          productionOrderNumber: 42,
          lines: [
            {
              materialQuantity: 4.25,
              verified: false,
            },
          ],
        })
        if (deleted)
          return jsonResponse(
            { message: 'BOM Template not found.' },
            { status: 404 },
          )
        if (occupied) {
          expect(payload.lines[0].id).toBe(template.lines[0].id)
          return jsonResponse(
            { message: 'Order slot is occupied.' },
            { status: 409 },
          )
        }
        if (sourceLineRemoved && payload.lines[0].id === template.lines[0].id)
          return jsonResponse(
            { errors: { 'lines.0.id': ['Select a valid existing BOM Line.'] } },
            { status: 422 },
          )
        expect(payload.lines[0].id).toBeNull()
        saved = true
        return jsonResponse(
          {
            ...template,
            ...implementation,
            kind: 'implementation',
            productionOrder: order,
          },
          { status: 201 },
        )
      }
      throw new Error(`Unexpected request: ${url.pathname}`)
    })
    seedStoredSession()
    const { queryClient } = renderBillsOfMaterialsRoute(
      '/app/production-orders/42',
    )
    await user.click(
      await screen.findByRole('button', { name: 'From template' }),
    )
    const picker = within(await screen.findByRole('dialog'))
    await user.type(picker.getByRole('searchbox'), 'Jackie')
    await user.click(
      await picker.findByRole('button', {
        name: /Jackie base construction.*Standalone/,
      }),
    )
    expect(
      await screen.findByRole('textbox', { name: 'BOM Name' }),
    ).toHaveValue(implementation.name)
    const meters = screen.getByRole('spinbutton', { name: 'Final meters' })
    expect(meters).toHaveValue(3.125)
    expect(
      screen.getByRole('checkbox', { name: 'Manually verified' }),
    ).not.toBeChecked()
    await user.clear(meters)
    await user.type(meters, '4.25')
    occupied = true
    await user.click(screen.getByRole('button', { name: 'Save BOM' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Order slot is occupied.',
    )
    deleted = true
    await act(() => queryClient.refetchQueries())
    expect(
      screen.getByRole('spinbutton', { name: 'Final meters' }),
    ).toHaveValue(4.25)
    await user.click(screen.getByRole('button', { name: 'Save BOM' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'BOM Template not found.',
    )
    deleted = false
    occupied = false
    sourceLineRemoved = true
    await user.click(screen.getByRole('button', { name: 'Save BOM' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Select a valid existing BOM Line.',
    )
    await user.click(screen.getByRole('button', { name: 'Duplicate line' }))
    await user.click(
      screen.getAllByRole('button', {
        name: /Outer skirt.*Ivory Silk Crepe/,
      })[0],
    )
    await user.click(screen.getByRole('button', { name: 'Remove line' }))
    await user.click(screen.getByRole('button', { name: 'Save BOM' }))
    expect(
      await screen.findByRole('link', { name: implementation.name }),
    ).toBeInTheDocument()
    expect(
      await screen.findAllByText(
        `BOM Implementation ${implementation.name} created.`,
      ),
    ).toHaveLength(1)
  })

  it('abandons without creating, then validates, saves, and reloads a Template', async () => {
    const user = userEvent.setup()
    let billsOfMaterials: unknown[] = []
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockImplementation(async (input, init) => {
        const url = new URL(String(input))
        if (url.pathname === '/auth/me') return jsonResponse(sessionFixture())
        if (url.pathname === '/bills-of-materials' && init?.method === 'GET') {
          return jsonResponse(catalogResponse(billsOfMaterials))
        }
        if (url.pathname === '/bills-of-materials' && init?.method === 'POST') {
          const created = billOfMaterialsFixture()
          billsOfMaterials = [created]
          return jsonResponse(
            {
              ...created,
              lines: [],
              costProjection: unavailableProjection(),
            },
            { status: 201 },
          )
        }
        throw new Error(`Unexpected request: ${url.pathname}`)
      })

    seedStoredSession()
    const view = renderBillsOfMaterialsRoute()
    await screen.findByText('No Bills of Materials registered yet.')
    await user.click(screen.getByRole('button', { name: 'Create Template' }))
    await user.type(
      screen.getByRole('textbox', { name: 'BOM Name' }),
      'Unsaved draft',
    )
    await user.click(screen.getByRole('button', { name: 'Back to catalog' }))
    await user.click(
      await screen.findByRole('button', { name: 'Discard draft' }),
    )
    await screen.findByText('No Bills of Materials registered yet.')
    expect(
      fetchSpy.mock.calls.filter(([, init]) => init?.method === 'POST'),
    ).toHaveLength(0)

    await user.click(screen.getByRole('button', { name: 'Create Template' }))
    await user.click(screen.getByRole('button', { name: 'Save BOM' }))

    expect(await screen.findByText('BOM name is required.')).toBeInTheDocument()
    expect(
      fetchSpy.mock.calls.filter(([, init]) => init?.method === 'POST'),
    ).toHaveLength(0)

    await user.type(
      screen.getByRole('textbox', { name: 'BOM Name' }),
      'Jackie base construction',
    )
    await user.type(
      screen.getByLabelText('Description'),
      'Reusable starting point',
    )
    await user.click(screen.getByRole('button', { name: 'Save BOM' }))

    await waitFor(() => {
      expect(fetchSpy).toHaveBeenCalledWith(
        'http://localhost:3333/bills-of-materials',
        expect.objectContaining({
          method: 'POST',
          body: JSON.stringify({
            kind: 'template',
            name: 'Jackie base construction',
            description: 'Reusable starting point',
            productId: null,
            lines: [],
          }),
        }),
      )
    })
    const row = (await screen.findByText('Jackie base construction')).closest(
      'tr',
    ) as HTMLTableRowElement
    expect(within(row).getByText('Template')).toBeInTheDocument()
    expect(within(row).getByText('BOM-ABC234')).toBeInTheDocument()
    expect(
      await screen.findAllByText(
        'BOM Template Jackie base construction created.',
      ),
    ).toHaveLength(1)
    expect(within(row).getByText('No Product associated')).toBeInTheDocument()
    expect(
      within(row).getByText('Product relationship is optional'),
    ).toBeInTheDocument()
    expect(
      within(row).queryByText('Reusable starting point'),
    ).not.toBeInTheDocument()
    expect(
      screen.getByRole('columnheader', { name: 'Kind' }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('columnheader', { name: 'Association' }),
    ).toBeInTheDocument()

    view.unmount()
    renderBillsOfMaterialsRoute()
    expect(
      await screen.findByText('Jackie base construction'),
    ).toBeInTheDocument()
  })

  it('checks an uncertain creation once without resubmitting or replacing the draft', async () => {
    const user = userEvent.setup()
    const created = billOfMaterialsFixture()
    let writes = 0
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const { pathname } = new URL(String(input))
      if (pathname === '/auth/me') return jsonResponse(sessionFixture())
      if (pathname === '/bills-of-materials' && init?.method === 'POST') {
        writes++
        throw new TypeError('Connection lost')
      }
      if (pathname === '/bills-of-materials' && init?.method === 'GET') {
        return jsonResponse(catalogResponse(writes ? [created] : []))
      }
      throw new Error(`Unexpected request: ${pathname}`)
    })

    seedStoredSession()
    renderBillsOfMaterialsRoute()
    await user.click(
      await screen.findByRole('button', { name: 'Create Template' }),
    )
    const name = screen.getByRole('textbox', { name: 'BOM Name' })
    await user.type(name, created.name)
    await user.click(screen.getByRole('button', { name: 'Save BOM' }))
    expect(
      await screen.findAllByText('Could not confirm the change.'),
    ).toHaveLength(1)
    await user.type(name, ' revised')
    await user.click(screen.getByRole('button', { name: 'Check catalog' }))
    expect(
      await screen.findByText(/Jackie base construction · BOM-ABC234/),
    ).toBeVisible()
    expect(name).toHaveValue(`${created.name} revised`)
    expect(writes).toBe(1)
  })

  it('opens a saved Template, protects its draft, and offers deliberate stale recovery', async () => {
    const user = userEvent.setup()
    const saved = billOfMaterialsDetailFixture()
    const line = saved.lines[0]
    saved.lines = [
      { ...line, constructionPiece: 'Tulle', materialQuantity: 4 },
      { ...line, constructionPiece: 'Lace', id: 'BML-LACE23', order: 1 },
      { ...line, constructionPiece: 'Lining', id: 'BML-LIN234', order: 2 },
    ]
    const current = {
      ...saved,
      lines: [
        saved.lines[0],
        saved.lines[1],
        { ...saved.lines[2], materialQuantity: 8 },
      ],
      name: 'Current saved construction',
      updatedAt: '2026-09-08T13:00:00.000Z',
    }
    let detailLoads = 0
    const putBodies: unknown[] = []
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = new URL(String(input))
      if (url.pathname === '/auth/me') return jsonResponse(sessionFixture())
      if (url.pathname === '/bills-of-materials' && init?.method === 'GET') {
        return jsonResponse(catalogResponse([saved]))
      }
      if (
        url.pathname === `/bills-of-materials/${saved.id}` &&
        init?.method === 'GET'
      ) {
        detailLoads += 1
        if (detailLoads === 3)
          return jsonResponse({ message: 'Offline' }, { status: 503 })
        return jsonResponse(detailLoads === 1 ? saved : current)
      }
      if (
        url.pathname === `/bills-of-materials/${saved.id}` &&
        init?.method === 'PUT'
      ) {
        putBodies.push(JSON.parse(String(init.body)))
        return jsonResponse(
          {
            message:
              'This Bill of Materials changed after you opened it. Your draft was not saved.',
            currentUpdatedAt: current.updatedAt,
          },
          { status: 409 },
        )
      }
      throw new Error(`Unexpected request: ${url.pathname}`)
    })

    seedStoredSession()
    renderBillsOfMaterialsRoute(undefined, false, 30_000)
    await screen.findByText(saved.name)
    await user.click(
      screen.getByRole('button', { name: `Actions for ${saved.name}` }),
    )
    await user.click(
      screen.getByRole('menuitem', { name: 'Edit Bill of Materials' }),
    )

    const name = await screen.findByRole('textbox', { name: 'BOM Name' })
    expect(name).toHaveValue(saved.name)
    await user.clear(screen.getByLabelText('Final meters'))
    await user.type(screen.getByLabelText('Final meters'), '6')
    await user.click(screen.getByLabelText('Reorder Lace'))
    await user.keyboard('{ArrowUp}')
    expect(screen.getByLabelText('Construction Piece')).toHaveValue('Lace')
    const focused = document.activeElement
    await returnToBuilderTab()
    await screen.findByRole('button', { name: 'Reload latest version' })
    expect(document.activeElement).toBe(focused)
    await user.click(screen.getByRole('button', { name: 'Close toast' }))
    await waitForRevisionNoticeToClose()
    expect(detailLoads).toBe(2)
    expect(putBodies).toHaveLength(0)
    expect(screen.getByLabelText('Construction Piece')).toHaveValue('Lace')
    await user.click(screen.getByText('Tulle'))
    expect(screen.getByLabelText('Final meters')).toHaveValue(6)
    await user.clear(screen.getByLabelText('Final meters'))
    await user.type(screen.getByLabelText('Final meters'), '6.1234')
    await user.click(screen.getByRole('button', { name: 'Save BOM' }))
    await screen.findByText(
      'Final meters must have at most three decimal places.',
    )
    await returnToBuilderTab()
    expect(detailLoads).toBe(3)
    expect(screen.getByLabelText('Final meters')).toHaveValue(6.1234)
    expect(
      screen.getByText('Final meters must have at most three decimal places.'),
    ).toBeInTheDocument()
    await user.clear(screen.getByLabelText('Final meters'))
    await user.type(screen.getByLabelText('Final meters'), '6')
    await user.clear(name)
    await user.type(name, 'My unsaved construction')
    await returnToBuilderTab()
    expect(detailLoads).toBe(4)
    expect(screen.queryByText('Reload latest version')).toBeNull()
    current.updatedAt = '2026-09-08T14:00:00.000Z'
    await returnToBuilderTab()
    expect(await screen.findByText('Reload latest version')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Close toast' }))
    await waitForRevisionNoticeToClose()
    await user.click(screen.getByRole('button', { name: 'Back to catalog' }))
    await screen.findByRole('heading', { name: 'Discard unsaved changes?' })
    await user.click(screen.getByRole('button', { name: 'Continue editing' }))
    expect(name).toHaveValue('My unsaved construction')

    await user.click(screen.getByRole('button', { name: 'Save BOM' }))
    expect(
      await screen.findByText(
        'This Bill of Materials changed after you opened it. Your draft was not saved.',
      ),
    ).toBeInTheDocument()
    expect(name).toHaveValue('My unsaved construction')
    expect(screen.getByLabelText('Final meters')).toHaveValue(6)
    expect(putBodies).toEqual([
      {
        updatedAt: saved.updatedAt,
        name: 'My unsaved construction',
        description: saved.description,
        lines: [
          expect.objectContaining({
            id: 'BML-LACE23',
            constructionPiece: 'Lace',
          }),
          expect.objectContaining({
            id: 'BML-SKRT23',
            constructionPiece: 'Tulle',
            materialQuantity: 6,
            verified: false,
          }),
          expect.objectContaining({
            id: 'BML-LIN234',
            constructionPiece: 'Lining',
            materialQuantity: 3.125,
          }),
        ],
      },
    ])

    const reload = await screen.findByRole('button', {
      name: 'Reload latest version',
    })
    await user.click(reload)
    await screen.findByRole('heading', { name: 'Discard unsaved changes?' })
    await user.click(screen.getByRole('button', { name: 'Continue editing' }))
    expect(screen.getByLabelText('Final meters')).toHaveValue(6)
    expect(detailLoads).toBe(5)

    current.updatedAt = '2026-09-08T15:00:00.000Z'
    current.lines[0] = {
      ...current.lines[0],
      id: 'BML-NEW234',
      materialQuantity: 9,
    }
    await user.click(
      screen.getByRole('button', { name: 'Reload latest version' }),
    )
    await user.click(screen.getByRole('button', { name: 'Discard and reload' }))
    await waitFor(() =>
      expect(screen.getByLabelText('Final meters')).toHaveValue(9),
    )
    expect(screen.getByLabelText('BOM Name')).toHaveValue(
      'Current saved construction',
    )
    await waitForRevisionNoticeToClose()
    await user.type(screen.getByLabelText('BOM Name'), ' again')
    await user.click(screen.getByRole('button', { name: 'Save BOM' }))
    await waitFor(() =>
      expect(putBodies[1]).toMatchObject({
        updatedAt: current.updatedAt,
        lines: [
          { id: 'BML-NEW234' },
          { id: 'BML-LACE23' },
          { id: 'BML-LIN234' },
        ],
      }),
    )
  })

  it('shows and removes retained Material and Pattern Set IDs when details are unavailable', async () => {
    const user = userEvent.setup()
    const saved = {
      ...billOfMaterialsDetailFixture(),
      lines: [
        {
          ...billOfMaterialsDetailFixture().lines[0],
          materialId: 'M-0099',
          material: null,
          patternSetId: 'PS-MISSNG',
          patternSet: null,
          attention: [
            'material-needs-attention' as const,
            'pattern-needs-attention' as const,
          ],
        },
      ],
    }
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = new URL(String(input))
      if (url.pathname === '/auth/me') return jsonResponse(sessionFixture())
      if (url.pathname === '/bills-of-materials' && init?.method === 'GET') {
        return jsonResponse(catalogResponse([saved]))
      }
      if (url.pathname === `/bills-of-materials/${saved.id}`) {
        return jsonResponse(saved)
      }
      throw new Error(`Unexpected request: ${url.pathname}`)
    })

    seedStoredSession()
    renderBillsOfMaterialsRoute()
    await screen.findByText(saved.name)
    await user.click(
      screen.getByRole('button', { name: `Actions for ${saved.name}` }),
    )
    await user.click(
      screen.getByRole('menuitem', { name: 'Edit Bill of Materials' }),
    )

    const materialTrigger = await screen.findByRole('combobox', {
      name: 'Choose Material',
    })
    expect(materialTrigger).toHaveTextContent('M-0099 · Details unavailable')
    const patternSetTrigger = screen.getByRole('combobox', {
      name: 'Choose Pattern Set',
    })
    expect(patternSetTrigger).toHaveTextContent(
      'PS-MISSNG · Details unavailable',
    )

    await user.click(materialTrigger)
    await user.click(screen.getByRole('button', { name: 'No Material' }))
    expect(materialTrigger).toHaveTextContent('Choose Material')
    await user.click(patternSetTrigger)
    await user.click(screen.getByRole('button', { name: 'No Pattern Set' }))
    expect(patternSetTrigger).toHaveTextContent('Choose Pattern Set')
  })

  it('distinguishes retained deleted Materials and retired Pattern Sets from missing details', async () => {
    const user = userEvent.setup()
    const saved = {
      ...billOfMaterialsDetailFixture(),
      lines: [
        {
          ...billOfMaterialsDetailFixture().lines[0],
          material: {
            ...billOfMaterialsDetailFixture().lines[0].material!,
          },
          patternSetId: 'PS-RET234',
          patternSet: {
            id: 'PS-RET234',
            name: 'Retired skirt patterns',
            status: 'retired' as const,
            quantityProposalCount: 1,
          },
          attention: [
            'material-needs-attention' as const,
            'pattern-needs-attention' as const,
          ],
        },
      ],
    }
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = new URL(String(input))
      if (url.pathname === '/auth/me') return jsonResponse(sessionFixture())
      if (url.pathname === '/bills-of-materials' && init?.method === 'GET') {
        return jsonResponse(catalogResponse([saved]))
      }
      if (url.pathname === `/bills-of-materials/${saved.id}`) {
        return jsonResponse(saved)
      }
      throw new Error(`Unexpected request: ${url.pathname}`)
    })

    seedStoredSession()
    renderBillsOfMaterialsRoute()
    await screen.findByText(saved.name)
    await user.click(
      screen.getByRole('button', { name: `Actions for ${saved.name}` }),
    )
    await user.click(
      screen.getByRole('menuitem', { name: 'Edit Bill of Materials' }),
    )

    const materialTrigger = await screen.findByRole('combobox', {
      name: 'Choose Material',
    })
    expect(materialTrigger).toHaveTextContent(
      'Ivory Silk Crepe · M-0001 · Unavailable',
    )
    const patternSetTrigger = screen.getByRole('combobox', {
      name: 'Choose Pattern Set',
    })
    expect(patternSetTrigger).toHaveTextContent(
      'Retired skirt patterns · PS-RET234 · Unavailable',
    )

    await user.click(materialTrigger)
    await user.click(screen.getByRole('button', { name: 'No Material' }))
    await user.click(patternSetTrigger)
    await user.click(screen.getByRole('button', { name: 'No Pattern Set' }))
    expect(materialTrigger).toHaveTextContent('Choose Material')
    expect(patternSetTrigger).toHaveTextContent('Choose Pattern Set')
  })

  it.each(['Product', 'Variant'] as const)(
    'saves an open Implementation as a %s and confirms the association',
    async (choice) => {
      const user = userEvent.setup()
      const origin = {
        ...billOfMaterialsDetailFixture(),
        kind: 'implementation' as const,
        product: null,
        productionOrder: { number: 1042, name: 'Atelier order' },
      }
      const product = productFixture()
      const rejectedName = choice === 'Product' ? 'Margot' : 'Base'
      const owner = {
        id: product.id,
        name: product.name,
        availability: 'available',
      }
      const payloads: unknown[] = []
      vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
        const path = new URL(String(input)).pathname
        if (path === '/auth/me') return jsonResponse(sessionFixture())
        if (path === '/products')
          return jsonResponse({ products: [product], collections: [] })
        if (path === '/bills-of-materials')
          return jsonResponse(catalogResponse([origin]))
        if (path === `/bills-of-materials/${origin.id}`)
          return jsonResponse(origin)
        if (
          path === `/bills-of-materials/${origin.id}/templates` &&
          init?.method === 'POST'
        ) {
          const payload = JSON.parse(String(init.body))
          if (payload.catalog.name === rejectedName) {
            return jsonResponse(
              {
                errors: {
                  'catalog.name': [
                    choice === 'Product'
                      ? 'A Product with this name already exists.'
                      : 'A Variant with this name already exists for this Product.',
                  ],
                },
              },
              { status: 422 },
            )
          }
          payloads.push(payload)
          return jsonResponse(
            {
              ...origin,
              id: 'BOM-COPY24',
              kind: 'template',
              name: 'Reusable train',
              productionOrder: null,
              product:
                choice === 'Product' ? { ...owner, name: 'Chapel' } : null,
              productVariant:
                choice === 'Variant'
                  ? {
                      id: 'PV-CHAPEL',
                      name: 'Chapel',
                      availability: 'available',
                      product: owner,
                    }
                  : null,
            },
            { status: 201 },
          )
        }
        throw new Error(`Unexpected request: ${path}`)
      })
      seedStoredSession()
      renderBillsOfMaterialsRoute()
      await user.click(
        await screen.findByRole('button', {
          name: `Actions for ${origin.name}`,
        }),
      )
      await user.click(
        screen.getByRole('menuitem', { name: 'Edit Bill of Materials' }),
      )
      await user.click(
        await screen.findByRole('button', {
          name: 'Save as product or variant',
        }),
      )
      if (choice === 'Variant') {
        await user.click(screen.getByRole('radio', { name: 'Variant' }))
        await user.click(
          screen.getByRole('combobox', { name: 'Existing Product' }),
        )
        await user.click(await screen.findByRole('option', { name: /Jackie/ }))
      }
      await user.type(
        screen.getByRole('textbox', { name: `${choice} name` }),
        rejectedName,
      )
      await user.type(
        screen.getByRole('textbox', { name: 'Template name' }),
        'Reusable train',
      )
      await user.click(screen.getByRole('button', { name: 'Save to catalog' }))
      const notice = await screen.findByRole('alert')
      expect(notice).toHaveTextContent(
        choice === 'Product' ? '“Margot” already exists' : '“Base” already exists for this product',
      )
      expect(notice).toHaveTextContent(
        `Enter a different ${choice.toLowerCase()} name to save to the catalog.`,
      )
      expect(screen.getByRole('textbox', { name: 'Template name' })).toHaveValue('Reusable train')
      const catalogName = screen.getByRole('textbox', { name: `${choice} name` })
      await user.clear(catalogName)
      expect(notice).not.toBeInTheDocument()
      await user.type(catalogName, 'Chapel')
      await user.click(screen.getByRole('button', { name: 'Save to catalog' }))
      await expectCatalogToast(
        `Reusable train saved to ${choice === 'Product' ? 'Product Chapel' : 'Variant Chapel of Jackie'}.`,
      )
      await waitFor(() =>
        expect(
          screen.getByRole('button', { name: 'Save as product or variant' }),
        ).toHaveFocus(),
      )
      expect(payloads).toEqual([
        {
          name: 'Reusable train',
          catalog:
            choice === 'Product'
              ? { kind: 'product', name: 'Chapel' }
              : { kind: 'variant', name: 'Chapel', productId: product.id },
        },
      ])
    },
  )

  it('checks a catalog copy without replacing the form or creating another Product', async () => {
    const user = userEvent.setup()
    const origin = {
      ...billOfMaterialsDetailFixture(),
      kind: 'implementation' as const,
      productionOrder: { number: 1042, name: 'Atelier order' },
    }
    const copy = {
      ...billOfMaterialsFixture(),
      id: 'BOM-COPY24',
      name: 'Reusable train',
      origin: {
        id: origin.id,
        kind: origin.kind,
        name: origin.name,
        availability: 'available',
      },
      product: { id: 'P-CHAPEL', name: 'Chapel', availability: 'available' },
    }
    let attempts = 0
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const path = new URL(String(input)).pathname
      if (path === '/auth/me') return jsonResponse(sessionFixture())
      if (path === '/bills-of-materials')
        return jsonResponse(
          catalogResponse(attempts ? [origin, copy] : [origin]),
        )
      if (path === `/bills-of-materials/${origin.id}`)
        return jsonResponse(origin)
      if (
        path === `/bills-of-materials/${origin.id}/templates` &&
        init?.method === 'POST'
      ) {
        attempts++
        throw new TypeError('Lost response')
      }
      throw new Error(`Unexpected request: ${path}`)
    })
    seedStoredSession()
    renderBillsOfMaterialsRoute()
    await user.click(
      await screen.findByRole('button', { name: `Actions for ${origin.name}` }),
    )
    await user.click(
      screen.getByRole('menuitem', { name: 'Edit Bill of Materials' }),
    )
    await user.click(
      await screen.findByRole('button', { name: 'Save as product or variant' }),
    )
    const dialog = within(screen.getByRole('dialog'))
    const name = dialog.getByRole('textbox', { name: 'Product name' })
    await user.type(name, 'Chapel')
    await user.type(
      dialog.getByRole('textbox', { name: 'Template name' }),
      'Reusable train',
    )
    await user.click(dialog.getByRole('button', { name: 'Save to catalog' }))
    await user.click(
      await dialog.findByRole('button', { name: 'Check catalog' }),
    )
    expect(
      await dialog.findByText(/Reusable train.*Product Chapel/),
    ).toBeVisible()
    expect(name).toHaveValue('Chapel')
    expect(dialog.getByRole('textbox', { name: 'Template name' })).toHaveValue(
      'Reusable train',
    )
    expect(attempts).toBe(1)
  })

  const entryPoints = ['catalog', 'open Implementation']
  it.each(entryPoints)('derives a Template via the %s', async (entryPoint) => {
    const user = userEvent.setup()
    const origin = {
      ...billOfMaterialsDetailFixture(),
      id: 'BOM-ORIG24',
      kind: 'implementation' as const,
      name: 'Jackie atelier sample',
      product: null,
      productionOrder: { number: 1042, name: 'Jackie Showroom' },
    }
    let billsOfMaterials: unknown[] = [origin]
    const postedBodies: unknown[] = []
    let saveAttempts = 0
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = new URL(String(input))
      if (url.pathname === '/auth/me') return jsonResponse(sessionFixture())
      if (url.pathname === '/bills-of-materials' && init?.method === 'GET') {
        return jsonResponse(catalogResponse(billsOfMaterials))
      }
      if (
        url.pathname === `/bills-of-materials/${origin.id}` &&
        init?.method === 'GET'
      ) {
        return jsonResponse(origin)
      }
      if (
        url.pathname === `/bills-of-materials/${origin.id}/templates` &&
        init?.method === 'POST'
      ) {
        postedBodies.push(JSON.parse(String(init.body)))
        saveAttempts += 1
        if (saveAttempts === 1) {
          return jsonResponse(
            { message: 'Unable to derive this Template.' },
            { status: 500 },
          )
        }
        const derived = {
          ...origin,
          id: 'BOM-COPY24',
          kind: 'template' as const,
          name: 'Jackie working copy',
          product: null,
          productionOrder: null,
          origin: {
            id: origin.id,
            name: origin.name,
            kind: origin.kind,
            availability: 'available' as const,
          },
        }
        billsOfMaterials = [derived, origin]
        return jsonResponse(derived, { status: 201 })
      }
      throw new Error(`Unexpected request: ${url.pathname}`)
    })

    seedStoredSession()
    renderBillsOfMaterialsRoute()
    await screen.findByText(origin.name)
    await user.click(
      screen.getByRole('button', { name: `Actions for ${origin.name}` }),
    )
    if (entryPoint === 'catalog') {
      await user.click(
        screen.getByRole('menuitem', { name: 'Derive Template' }),
      )
    } else {
      await user.click(
        screen.getByRole('menuitem', { name: 'Edit Bill of Materials' }),
      )
      await user.click(
        await screen.findByRole('button', { name: 'Derive Template' }),
      )
    }

    const name = await screen.findByRole('textbox', { name: 'BOM Name' })
    expect(name).toHaveValue('New Template')
    expect(screen.getByLabelText('Description')).toBeDisabled()
    expect(screen.getByLabelText('Construction Piece')).toBeDisabled()
    expect(
      screen.getByText(
        `Origin: Implementation · ${origin.name} · ${origin.id}`,
      ),
    ).toBeInTheDocument()
    await user.clear(name)
    await user.type(name, 'Jackie working copy')
    await user.click(screen.getByRole('button', { name: 'Save BOM' }))

    expect(
      await screen.findByText('Could not confirm the change.'),
    ).toBeInTheDocument()
    expect(name).toHaveValue('Jackie working copy')
    expect(screen.getByText('Outer skirt')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Save BOM' }))

    await waitFor(() =>
      expect(postedBodies).toEqual([
        { name: 'Jackie working copy', productId: null },
        { name: 'Jackie working copy', productId: null },
      ]),
    )
    expect(await screen.findByText('Jackie working copy')).toBeInTheDocument()
    expect(
      await screen.findAllByText('BOM Template Jackie working copy created.'),
    ).toHaveLength(1)
    expect(screen.getAllByText('Jackie atelier sample')).toHaveLength(2)
  })

  it('preserves the local draft when the open Bill of Materials was deleted', async () => {
    const user = userEvent.setup()
    const saved = billOfMaterialsDetailFixture()
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockImplementation(async (input, init) => {
        const url = new URL(String(input))
        if (url.pathname === '/auth/me') return jsonResponse(sessionFixture())
        if (url.pathname === '/bills-of-materials' && init?.method === 'GET') {
          return jsonResponse(catalogResponse([saved]))
        }
        if (
          url.pathname === `/bills-of-materials/${saved.id}` &&
          init?.method === 'GET'
        ) {
          return jsonResponse(saved)
        }
        if (
          url.pathname === `/bills-of-materials/${saved.id}` &&
          init?.method === 'PUT'
        ) {
          return jsonResponse(
            {
              message:
                'This Bill of Materials was deleted while it was open. Your draft was not saved.',
              deleted: true,
            },
            { status: 409 },
          )
        }
        throw new Error(`Unexpected request: ${url.pathname}`)
      })

    seedStoredSession()
    renderBillsOfMaterialsRoute()
    await screen.findByText(saved.name)
    await user.click(
      screen.getByRole('button', { name: `Actions for ${saved.name}` }),
    )
    await user.click(
      screen.getByRole('menuitem', { name: 'Edit Bill of Materials' }),
    )

    const name = await screen.findByRole('textbox', { name: 'BOM Name' })
    await user.clear(name)
    await user.type(name, 'Unsaved deleted-record draft')
    await user.click(screen.getByRole('button', { name: 'Save BOM' }))

    expect(
      await screen.findByText(
        'This Bill of Materials was deleted while it was open. Your draft was not saved.',
      ),
    ).toBeInTheDocument()
    expect(name).toHaveValue('Unsaved deleted-record draft')
    expect(name).not.toBeDisabled()
    expect(
      screen.queryByRole('button', { name: 'Reload latest version' }),
    ).not.toBeInTheDocument()
    expect(
      fetchSpy.mock.calls.some(([input, init]) => {
        const url = new URL(String(input))
        return url.pathname.endsWith('/restore') && init?.method === 'POST'
      }),
    ).toBe(false)
  })

  it('checks the current BOM after a lost update without adopting a newer revision', async () => {
    const user = userEvent.setup()
    const saved = billOfMaterialsDetailFixture()
    let writes = 0
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const { pathname } = new URL(String(input))
      if (pathname === '/auth/me') return jsonResponse(sessionFixture())
      if (pathname === '/bills-of-materials')
        return jsonResponse(catalogResponse([saved]))
      if (pathname === `/bills-of-materials/${saved.id}`) {
        if (init?.method === 'PUT') {
          writes++
          throw new TypeError('Connection lost')
        }
        return jsonResponse(
          writes
            ? {
                ...saved,
                name: 'Latest construction',
                description: 'Longer train',
                lines: [{ ...saved.lines[0], materialQuantity: 4.25 }],
                updatedAt: '2026-09-08T14:00:00.000Z',
              }
            : saved,
        )
      }
      throw new Error(`Unexpected request: ${pathname}`)
    })

    seedStoredSession()
    renderBillsOfMaterialsRoute()
    await user.click(
      await screen.findByRole('button', { name: `Actions for ${saved.name}` }),
    )
    await user.click(
      screen.getByRole('menuitem', { name: 'Edit Bill of Materials' }),
    )
    const name = await screen.findByRole('textbox', { name: 'BOM Name' })
    await user.type(name, ' revised')
    await user.click(screen.getByRole('button', { name: 'Save BOM' }))
    await user.click(
      await screen.findByRole('button', { name: 'Check saved BOM' }),
    )
    expect(
      await screen.findByText(/Latest construction · BOM-ABC234/),
    ).toBeVisible()
    const savedValues = within(screen.getByRole('alert'))
    expect(savedValues.getByText('Longer train')).toBeVisible()
    expect(savedValues.getByText(/Outer skirt · Ivory Silk Crepe · 4.25 m/)).toBeVisible()
    expect(await screen.findByText('Reload latest version')).toBeVisible()
    expect(name).toHaveValue(`${saved.name} revised`)
    expect(writes).toBe(1)
  })

  it('keeps edits after a stale Save without a prior refresh and a failed reload', async () => {
    const user = userEvent.setup()
    const saved = billOfMaterialsDetailFixture()
    let loads = 0
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const path = new URL(String(input)).pathname
      if (path === '/auth/me') return jsonResponse(sessionFixture())
      if (path === '/bills-of-materials')
        return jsonResponse(catalogResponse([saved]))
      if (path === `/bills-of-materials/${saved.id}`) {
        if (init?.method === 'PUT')
          return jsonResponse(
            {
              message: 'Your draft was not saved.',
              currentUpdatedAt: '2026-09-08T13:00:00.000Z',
            },
            { status: 409 },
          )
        if (++loads === 1) return jsonResponse(saved)
        return jsonResponse({ message: 'Offline' }, { status: 503 })
      }
      throw new Error(`Unexpected request: ${path}`)
    })
    seedStoredSession()
    renderBillsOfMaterialsRoute()
    await user.click(
      await screen.findByRole('button', { name: `Actions for ${saved.name}` }),
    )
    await user.click(
      screen.getByRole('menuitem', { name: 'Edit Bill of Materials' }),
    )
    const name = await screen.findByRole('textbox', { name: 'BOM Name' })
    await user.clear(name)
    await user.type(name, 'Unsaved')
    await user.click(screen.getByRole('button', { name: 'Save BOM' }))
    await screen.findByText('Your draft was not saved.')
    await user.click(
      screen.getByRole('button', { name: 'Reload latest version' }),
    )
    await user.click(screen.getByRole('button', { name: 'Discard and reload' }))
    await screen.findByText('Unable to reload. Your draft is unchanged.')
    expect(name).toHaveValue('Unsaved')
    expect(
      screen.getByRole('button', { name: 'Reload latest version' }),
    ).toBeEnabled()
    await user.click(screen.getByRole('button', { name: 'Back to catalog' }))
    await user.click(screen.getByRole('button', { name: 'Discard draft' }))
    await screen.findByText(saved.name)
    await waitForRevisionNoticeToClose()
  })

  it('saves an existing Implementation and replaces previews with canonical projections', async () => {
    const user = userEvent.setup()
    const detail = billOfMaterialsDetailFixture()
    const saved = {
      ...detail,
      lines: detail.lines.map((line) => ({
        ...line,
        verification: {
          status: 'unverified' as const,
          verifiedBy: null,
          verifiedAt: null,
        },
      })),
      kind: 'implementation' as const,
      name: 'Jackie - Showroom',
      product: null,
      productionOrder: { number: 1042, name: 'Jackie Showroom' },
    }
    const canonical = {
      ...saved,
      description: 'Updated construction context',
      updatedAt: '2026-09-08T13:00:00.000Z',
      lines: saved.lines.map((line) => ({
        ...line,
        id: 'BML-NEW234',
        material: {
          ...line.material!,
          preferredSource: {
            ...line.material!.preferredSource!,
            landedUnitCostCents: 5000,
          },
        },
        costProjection: { amountCents: 15625, exclusionReason: null },
      })),
      costProjection: {
        availability: 'complete' as const,
        amountCents: 15625,
        excludedLineCount: 0,
      },
    }
    let detailLoads = 0
    let resolveSave!: () => void
    const save = new Promise<void>((resolve) => {
      resolveSave = resolve
    })
    const putBodies: unknown[] = []
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = new URL(String(input))
      if (url.pathname === '/auth/me') return jsonResponse(sessionFixture())
      if (url.pathname === '/bills-of-materials' && init?.method === 'GET') {
        return jsonResponse(catalogResponse([saved]))
      }
      if (
        url.pathname === `/bills-of-materials/${saved.id}` &&
        init?.method === 'GET'
      ) {
        detailLoads++
        if (detailLoads === 2)
          return jsonResponse({
            ...saved,
            costProjection: canonical.costProjection,
          })
        return jsonResponse(
          detailLoads === 1
            ? saved
            : {
                ...saved,
                description: 'Changed elsewhere',
                updatedAt: '2026-09-08T12:45:00.000Z',
              },
        )
      }
      if (
        url.pathname === `/bills-of-materials/${saved.id}` &&
        init?.method === 'PUT'
      ) {
        putBodies.push(JSON.parse(String(init.body)))
        await save
        return jsonResponse(canonical)
      }
      throw new Error(`Unexpected request: ${url.pathname}`)
    })

    seedStoredSession()
    renderBillsOfMaterialsRoute(undefined, false, 30_000)
    await screen.findByText(saved.name)
    await user.click(
      screen.getByRole('button', { name: `Actions for ${saved.name}` }),
    )
    await user.click(
      screen.getByRole('menuitem', { name: 'Edit Bill of Materials' }),
    )
    expect(
      await screen.findByText('01042 · Jackie Showroom'),
    ).toBeInTheDocument()
    await returnToBuilderTab()
    expect(detailLoads).toBe(2)
    expect(screen.queryByText('Reload latest version')).toBeNull()
    await returnToBuilderTab()
    const reload = await screen.findByRole('button', {
      name: 'Reload latest version',
    })
    expect(screen.getByLabelText('Description')).toHaveValue(saved.description)
    await user.click(reload)
    await waitFor(() =>
      expect(screen.getByLabelText('Description')).toHaveValue(
        'Changed elsewhere',
      ),
    )
    await waitForRevisionNoticeToClose()
    await user.click(screen.getByRole('button', { name: 'Duplicate line' }))
    await user.click(screen.getAllByText('Outer skirt')[0])
    await user.click(screen.getByRole('button', { name: 'Remove line' }))
    expect(
      screen.getByRole('button', { name: 'Save as product or variant' }),
    ).toBeDisabled()
    expect(
      screen.getByRole('button', { name: 'Derive Template' }),
    ).toBeDisabled()
    await user.click(screen.getByRole('button', { name: 'Back to catalog' }))
    await user.click(
      await screen.findByRole('button', { name: 'Continue editing' }),
    )
    await user.clear(screen.getByLabelText('Description'))
    await user.type(
      screen.getByLabelText('Description'),
      'Updated construction context',
    )
    await user.click(screen.getByRole('button', { name: 'Save BOM' }))

    await waitFor(() => expect(putBodies).toHaveLength(1))
    expect(
      screen.getByLabelText('Description').closest('form'),
    ).toHaveAttribute('inert')
    expect(screen.getByRole('button', { name: 'Saving...' })).toBeDisabled()
    resolveSave()
    expect(putBodies[0]).not.toHaveProperty('kind')
    expect(putBodies[0]).not.toHaveProperty('productionOrderNumber')
    expect(await screen.findAllByText('$156.25')).toHaveLength(2)
    expect(
      await screen.findAllByText('BOM Implementation Jackie - Showroom saved.'),
    ).toHaveLength(1)
    expect(screen.queryByText('Reload latest version')).toBeNull()
    expect(screen.queryByText('$131.25')).not.toBeInTheDocument()
    expect(screen.getByLabelText('Description')).toHaveValue(
      'Updated construction context',
    )
    expect(putBodies[0]).toMatchObject({
      updatedAt: '2026-09-08T12:45:00.000Z',
      lines: [{ id: null }],
    })
    await user.type(screen.getByLabelText('Description'), ' again')
    await user.click(screen.getByRole('link', { name: 'Products' }))
    await screen.findByRole('heading', { name: 'Discard unsaved changes?' })
    await user.click(screen.getByRole('button', { name: 'Continue editing' }))
    await user.click(screen.getByRole('button', { name: 'Save BOM' }))
    await waitFor(() =>
      expect(putBodies[1]).toMatchObject({
        updatedAt: canonical.updatedAt,
        description: 'Updated construction context again',
        lines: [{ id: 'BML-NEW234' }],
      }),
    )
  })

  it('recommends Product scope without blocking an unassociated Template', async () => {
    const user = userEvent.setup()
    const postedBodies: unknown[] = []
    let billsOfMaterials: unknown[] = []
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = new URL(String(input))
      if (url.pathname === '/auth/me') return jsonResponse(sessionFixture())
      if (url.pathname === '/bills-of-materials' && init?.method === 'GET') {
        return jsonResponse(catalogResponse(billsOfMaterials))
      }
      if (url.pathname === '/products') {
        return jsonResponse({
          products: [
            {
              id: 'P-JACKIE',
              name: 'Jackie',
              lifecycleStatus: 'finished',
              productStatus: 'active',
              productCategory: 'dress',
              collection: null,
              createdAt: '2026-09-08T12:00:00.000Z',
              createdBy: { id: 1, email: 'operator@example.com' },
            },
          ],
          collections: [],
        })
      }
      if (url.pathname === '/bills-of-materials' && init?.method === 'POST') {
        postedBodies.push(JSON.parse(String(init.body)))
        const created = {
          ...billOfMaterialsFixture(),
          name: 'Jackie base',
          product: {
            id: 'P-JACKIE',
            name: 'Jackie',
            availability: 'available' as const,
          },
        }
        billsOfMaterials = [created]
        return jsonResponse(
          {
            ...created,
            lines: [],
            costProjection: unavailableProjection(),
          },
          { status: 201 },
        )
      }
      throw new Error(`Unexpected request: ${url.pathname}`)
    })

    seedStoredSession()
    renderBillsOfMaterialsRoute()
    await screen.findByText('No Bills of Materials registered yet.')
    await user.click(screen.getByRole('button', { name: 'Create Template' }))

    expect(
      screen.getByText('Product association recommended'),
    ).toBeInTheDocument()
    expect(
      screen.getByText('BOM Template · No Product association'),
    ).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Choose Product' }))
    await user.click(
      await screen.findByRole('button', { name: /Jackie.*P-JACKIE/ }),
    )
    expect(
      screen.getByText('BOM Template · Jackie · P-JACKIE'),
    ).toBeInTheDocument()

    await user.type(
      screen.getByRole('textbox', { name: 'BOM Name' }),
      'Jackie base',
    )
    await user.click(screen.getByRole('button', { name: 'Save BOM' }))

    await waitFor(() => expect(postedBodies).toHaveLength(1))
    expect(postedBodies[0]).toEqual({
      kind: 'template',
      name: 'Jackie base',
      description: null,
      productId: 'P-JACKIE',
      lines: [],
    })
    const row = (await screen.findByText('Jackie base')).closest(
      'tr',
    ) as HTMLTableRowElement
    expect(within(row).getByText('Jackie').closest('p')).toHaveTextContent(
      'Jackie · P-JACKIE',
    )
    expect(within(row).queryByText(/Available/)).not.toBeInTheDocument()
  })

  it('visibly distinguishes Templates from Implementations in the catalog', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = new URL(String(input))
      if (url.pathname === '/auth/me') return jsonResponse(sessionFixture())
      if (url.pathname === '/bills-of-materials') {
        return jsonResponse(
          catalogResponse([
            billOfMaterialsFixture(),
            {
              ...billOfMaterialsFixture(),
              id: 'BOM-DEF567',
              kind: 'implementation',
              name: 'Jackie sample implementation',
              productionOrder: { number: 1042, name: 'Jackie Showroom' },
            },
          ]),
        )
      }
      throw new Error(`Unexpected request: ${url.pathname}`)
    })

    seedStoredSession()
    renderBillsOfMaterialsRoute()

    const templateRow = (
      await screen.findByText('Jackie base construction')
    ).closest('tr') as HTMLTableRowElement
    const implementationRow = screen
      .getByText('Jackie sample implementation')
      .closest('tr') as HTMLTableRowElement
    expect(within(templateRow).getByText('Template')).toHaveAttribute(
      'data-variant',
      'secondary',
    )
    expect(
      within(implementationRow).getByText('Implementation'),
    ).toHaveAttribute('data-variant', 'outline')

    expect(
      within(implementationRow).getByRole('link', {
        name: '01042 · Jackie Showroom',
      }),
    ).toHaveAttribute('href', '/app/production-orders/1042')
    expect(
      screen.getByRole('button', { name: 'Create Template' }),
    ).toBeInTheDocument()
  })

  it('renders the operational summary and compact projection and line-review context', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = new URL(String(input))
      if (url.pathname === '/auth/me') return jsonResponse(sessionFixture())
      if (url.pathname === '/bills-of-materials') {
        return jsonResponse({
          billsOfMaterials: [
            {
              ...billOfMaterialsFixture(),
              lineCount: 2,
              verifiedLineCount: 1,
              attentionCount: 1,
              costProjection: {
                availability: 'partial',
                amountCents: 8400,
                excludedLineCount: 1,
              },
            },
            {
              ...billOfMaterialsFixture(),
              id: 'BOM-DEF567',
              kind: 'implementation',
              name: 'Jackie sample implementation',
              product: null,
              productionOrder: { number: 1042, name: 'Jackie Showroom' },
              origin: {
                id: 'BOM-ORIGIN',
                name: 'Archived base',
                kind: 'template',
                availability: 'unavailable',
              },
              lineCount: 1,
              verifiedLineCount: 1,
              costProjection: {
                availability: 'complete',
                amountCents: 4200,
                excludedLineCount: 0,
              },
            },
          ],
          summary: {
            totalAvailable: 2,
            templateCount: 1,
            implementationCount: 1,

            withUnverifiedLinesCount: 1,
          },
        })
      }
      throw new Error(`Unexpected request: ${url.pathname}`)
    })

    seedStoredSession()
    renderBillsOfMaterialsRoute()

    const summary = await screen.findByRole('region', {
      name: 'Bills of Materials summary',
    })
    expect(within(summary).getByText('Available BOMs')).toBeInTheDocument()
    expect(within(summary).getByText('2')).toBeInTheDocument()
    expect(
      within(summary).getByText('1 Templates · 1 Implementations'),
    ).toBeInTheDocument()
    expect(within(summary).getByText('1')).toBeInTheDocument()
    expect(
      within(summary).getByText('BOMs pending line verification'),
    ).toBeInTheDocument()

    const table = screen.getByRole('table')
    expect(table.parentElement).toHaveClass('overflow-x-auto')
    for (const column of [
      'Bill of Materials',
      'Kind',
      'Association',
      'Origin',
      'Cost projection',
      'Lines',
      'Actions',
    ]) {
      expect(
        within(table).getByRole('columnheader', { name: column }),
      ).toBeInTheDocument()
    }
    expect(
      screen.queryByRole('columnheader', { name: 'Availability' }),
    ).not.toBeInTheDocument()

    const templateRow = screen
      .getByText('Jackie base construction')
      .closest('tr') as HTMLTableRowElement
    expect(
      within(templateRow).getByRole('button', {
        name: 'Jackie base construction',
      }),
    ).toHaveAttribute('data-variant', 'link')
    expect(within(templateRow).getByText('2')).toBeInTheDocument()
    expect(within(templateRow).getByText('1 verified')).toBeInTheDocument()
    expect(within(templateRow).getByText('1 needs review')).toBeInTheDocument()
    expect(
      within(templateRow).getByText('1 needs attention'),
    ).toBeInTheDocument()
    expect(
      within(templateRow).getByLabelText(
        /Partial projection:.*84\.00.*1 line excluded/,
      ),
    ).toBeInTheDocument()

    const implementationRow = screen
      .getByText('Jackie sample implementation')
      .closest('tr') as HTMLTableRowElement
    expect(
      within(implementationRow).getByText('Archived base'),
    ).toBeInTheDocument()
    expect(implementationRow).toHaveTextContent('Template · Unavailable origin')
    expect(
      within(implementationRow).getByLabelText(/Complete projection:.*42\.00/),
    ).toBeInTheDocument()
  })

  it('hydrates catalog filters from the URL and keeps server requests synchronized', async () => {
    const user = userEvent.setup()
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockImplementation(async (input) => {
        const url = new URL(String(input))
        if (url.pathname === '/auth/me')
          return jsonResponse(sessionFixture('admin'))
        if (url.pathname === '/bills-of-materials') {
          return jsonResponse({
            billsOfMaterials: [],
            summary: {
              totalAvailable: 3,
              templateCount: 2,
              implementationCount: 1,

              withUnverifiedLinesCount: 1,
            },
          })
        }
        throw new Error(`Unexpected request: ${url.pathname}`)
      })

    seedStoredSession('admin')
    const { router } = renderBillsOfMaterialsRoute(
      '/app/bills-of-materials?search=Jackie&catalogKind=implementation&includeDeleted=true',
    )

    expect(
      await screen.findByRole('searchbox', {
        name: 'Search Bills of Materials',
      }),
    ).toHaveValue('Jackie')
    expect(
      screen.getByRole('button', { name: 'Kind: Implementation' }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'Include deleted' }),
    ).toBeInTheDocument()
    await waitFor(() => {
      expect(
        fetchSpy.mock.calls.some(([input]) => {
          const url = new URL(String(input))
          return (
            url.pathname === '/bills-of-materials' &&
            url.searchParams.get('search') === 'Jackie' &&
            url.searchParams.get('kind') === 'implementation' &&
            url.searchParams.get('includeDeleted') === 'true'
          )
        }),
      ).toBe(true)
    })
    expect(
      screen.getByText('No Bills of Materials match this view.'),
    ).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Clear all' }))

    await waitFor(() => {
      expect(router.state.location.search.search).toBeUndefined()
      expect(router.state.location.search.catalogKind).toBeUndefined()
      expect(router.state.location.search.includeDeleted).toBeUndefined()
    })
    const summary = screen.getByRole('region', {
      name: 'Bills of Materials summary',
    })
    expect(summary).toHaveTextContent('3')
    expect(summary).toHaveTextContent('2 Templates · 1 Implementations')
    expect(summary).toHaveTextContent('BOMs pending line verification1')
    await act(async () => router.history.back())
    expect(
      await screen.findByRole('button', { name: 'Kind: Implementation' }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('searchbox', { name: 'Search Bills of Materials' }),
    ).toHaveValue('Jackie')
    expect(
      screen.getByRole('button', { name: 'Include deleted' }),
    ).toBeInTheDocument()
    await act(async () => router.history.forward())
    await waitFor(() => expect(router.state.location.search).toEqual({}))
  })

  it.each([
    '?search=%20%20&catalogKind=invalid&includeDeleted=false&unsupported=old',
    '?search=' +
      'a'.repeat(201) +
      '&catalogKind=invalid&includeDeleted=invalid',
  ])('canonicalizes invalid catalog URL state: %s', async (query) => {
    const fetchSpy = mockCatalogRequests(() =>
      jsonResponse(catalogResponse([])),
    )
    seedStoredSession('admin')
    const { router } = renderBillsOfMaterialsRoute(
      '/app/bills-of-materials' + query,
    )
    await screen.findByText('No Bills of Materials registered yet.')
    await waitFor(() => expect(router.state.location.searchStr).toBe(''))
    expect(
      fetchSpy.mock.calls
        .filter(
          ([input]) =>
            new URL(String(input)).pathname === '/bills-of-materials',
        )
        .every(([input]) => new URL(String(input)).search === ''),
    ).toBe(true)
  })

  it('sanitizes unauthorized Include deleted before querying and omits the criterion', async () => {
    const fetchSpy = mockCatalogRequests(
      () => jsonResponse(catalogResponse([])),
      'operator',
    )
    seedStoredSession()
    const { router } = renderBillsOfMaterialsRoute(
      '/app/bills-of-materials?catalogKind=template&includeDeleted=true',
    )
    await screen.findByText('No Bills of Materials match this view.')
    await waitFor(() =>
      expect(router.state.location.search.includeDeleted).toBeUndefined(),
    )
    expect(router.state.location.search.catalogKind).toBe('template')
    expect(
      fetchSpy.mock.calls
        .filter(
          ([input]) =>
            new URL(String(input)).pathname === '/bills-of-materials',
        )
        .every(
          ([input]) =>
            !new URL(String(input)).searchParams.has('includeDeleted'),
        ),
    ).toBe(true)
    await userEvent
      .setup()
      .click(screen.getByRole('button', { name: 'Filter' }))
    expect(
      screen.queryByRole('button', { name: 'Include deleted' }),
    ).not.toBeInTheDocument()
    expect(
      within(screen.getByRole('dialog', { name: 'Table filters' })).getByRole(
        'button',
        { name: /Kind/ },
      ),
    ).toHaveTextContent('Template')
  })

  it.each(['', '?search=Jackie&catalogKind=template&includeDeleted=true'])(
    'recovers a catalog 403 with Clear all and preserves the session: %s',
    async (query) => {
      let denied = true
      const fetchSpy = mockCatalogRequests(() =>
        denied
          ? jsonResponse({ message: 'Selection forbidden.' }, { status: 403 })
          : jsonResponse(catalogResponse([billOfMaterialsFixture()])),
      )
      seedStoredSession('admin')
      const { router } = renderBillsOfMaterialsRoute(
        '/app/bills-of-materials' + query,
      )
      const alert = await screen.findByRole('alert')
      expect(alert).toHaveTextContent('You do not have permission')
      expect(screen.queryByRole('table')).not.toBeInTheDocument()
      denied = false
      await userEvent
        .setup()
        .click(within(alert).getByRole('button', { name: 'Clear all' }))
      await screen.findByRole('table')
      expect(router.state.location.searchStr).toBe('')
      expect(localStorage.getItem(AUTH_SESSION_STORAGE_KEY)).not.toBeNull()
      const requests = fetchSpy.mock.calls.filter(
        ([input]) => new URL(String(input)).pathname === '/bills-of-materials',
      )
      expect(new URL(String(requests.at(-1)?.[0])).search).toBe('')
      expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    },
  )

  it('expires the session after a catalog refresh 401 and reopens after sign-in', async () => {
    const user = userEvent.setup()
    const template = billOfMaterialsFixture()
    const renewedSession = {
      ...sessionFixture('admin'),
      token: 'renewed-session',
    }
    let deleted = false
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const { pathname } = new URL(String(input))
      if (pathname === '/auth/me') return jsonResponse(sessionFixture('admin'))
      if (pathname === '/auth/login') return jsonResponse(renewedSession)
      if (pathname === '/bills-of-materials' && init?.method === 'GET') {
        if (
          new Headers(init.headers).get('Authorization') ===
          'Bearer renewed-session'
        ) {
          return jsonResponse(catalogResponse([]))
        }
        return deleted
          ? jsonResponse({ message: 'Session expired.' }, { status: 401 })
          : jsonResponse(catalogResponse([template]))
      }
      if (
        pathname === `/bills-of-materials/${template.id}` &&
        init?.method === 'DELETE'
      ) {
        deleted = true
        return new Response(null, { status: 204 })
      }
      throw new Error(`Unexpected request: ${pathname}`)
    })

    seedStoredSession('admin')
    renderBillsOfMaterialsRoute()
    await screen.findByText(template.name)
    await user.click(
      screen.getByRole('button', { name: `Actions for ${template.name}` }),
    )
    await user.click(
      screen.getByRole('menuitem', { name: 'Delete Bill of Materials' }),
    )
    await user.click(screen.getByRole('button', { name: 'Delete BOM' }))
    expect(
      await screen.findByRole('heading', {
        name: /sign in to guardiola foundry/i,
      }),
    ).toBeInTheDocument()
    expect(localStorage.getItem(AUTH_SESSION_STORAGE_KEY)).toBeNull()

    await user.type(screen.getByLabelText('Email Address'), 'admin@example.com')
    await user.type(screen.getByLabelText('Password'), 'Password123')
    await user.click(screen.getByRole('button', { name: 'Sign in' }))
    await user.click(
      await screen.findByRole('link', { name: 'Bills of Materials' }),
    )
    expect(
      await screen.findByText('No Bills of Materials registered yet.'),
    ).toBeInTheDocument()
    expect(localStorage.getItem(AUTH_SESSION_STORAGE_KEY)).toContain(
      'renewed-session',
    )
  })

  it('keeps a late catalog 401 from ending the next session', async () => {
    const user = userEvent.setup()
    const renewedSession = { ...sessionFixture(), token: 'renewed-session' }
    let finishOldCatalog: (response: Response) => void = () => {}
    const oldCatalog = new Promise<Response>((resolve) => {
      finishOldCatalog = resolve
    })
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockImplementation(async (input, init) => {
        const { pathname } = new URL(String(input))
        if (pathname === '/auth/me') return jsonResponse(sessionFixture())
        if (pathname === '/auth/login') return jsonResponse(renewedSession)
        if (pathname === '/products') {
          return jsonResponse({ message: 'Session expired.' }, { status: 401 })
        }
        if (pathname === '/bills-of-materials') {
          if (
            new Headers(init?.headers).get('Authorization') ===
            'Bearer renewed-session'
          ) {
            return jsonResponse(catalogResponse([]))
          }
          return oldCatalog
        }
        throw new Error(`Unexpected request: ${pathname}`)
      })

    seedStoredSession()
    const { router } = renderBillsOfMaterialsRoute()
    await waitFor(() =>
      expect(
        fetchSpy.mock.calls.some(
          ([input]) =>
            new URL(String(input)).pathname === '/bills-of-materials',
        ),
      ).toBe(true),
    )
    await user.click(await screen.findByRole('link', { name: 'Products' }))
    await user.click(await screen.findByRole('link', { name: 'Sign in again' }))
    await user.type(
      await screen.findByLabelText('Email Address'),
      'operator@example.com',
    )
    await user.type(screen.getByLabelText('Password'), 'Password123')
    await user.click(screen.getByRole('button', { name: 'Sign in' }))
    await user.click(
      await screen.findByRole('link', { name: 'Bills of Materials' }),
    )
    await waitFor(() =>
      expect(router.state.location.pathname).toBe('/app/bills-of-materials'),
    )
    await act(async () => {
      finishOldCatalog(
        jsonResponse({ message: 'Session expired.' }, { status: 401 }),
      )
    })

    expect(
      await screen.findByText('No Bills of Materials registered yet.'),
    ).toBeInTheDocument()
    expect(localStorage.getItem(AUTH_SESSION_STORAGE_KEY)).toContain(
      'renewed-session',
    )
  })

  it('debounces remote search, retains rows, and keeps Kind changes in navigable history', async () => {
    let finishSearch: (response: Response) => void = () => {}
    const fetchSpy = mockCatalogRequests((url) =>
      url.searchParams.has('search')
        ? new Promise<Response>((resolve) => {
            finishSearch = resolve
          })
        : jsonResponse(catalogResponse([billOfMaterialsFixture()])),
    )
    seedStoredSession('admin')
    const { router } = renderBillsOfMaterialsRoute()
    await screen.findByRole('table')
    const user = userEvent.setup()
    const search = screen.getByRole('searchbox', {
      name: 'Search Bills of Materials',
    })
    await user.type(search, '  Jackie  ')
    expect(search).toHaveValue('  Jackie  ')
    expect(router.state.location.search.search).toBeUndefined()
    expect(
      fetchSpy.mock.calls.filter(([input]) =>
        new URL(String(input)).searchParams.has('search'),
      ),
    ).toHaveLength(0)
    expect(screen.getByRole('status')).toHaveTextContent(
      'Updating Bills of Materials...',
    )
    expect(screen.getByRole('table')).toHaveTextContent(
      'Jackie base construction',
    )
    await waitFor(() =>
      expect(router.state.location.search.search).toBe('Jackie'),
    )
    await waitFor(() =>
      expect(
        fetchSpy.mock.calls.some(
          ([input]) =>
            new URL(String(input)).searchParams.get('search') === 'Jackie',
        ),
      ).toBe(true),
    )
    expect(router.history.length).toBe(1)
    expect(screen.getByRole('table')).toHaveTextContent(
      'Jackie base construction',
    )
    await act(async () =>
      finishSearch(
        jsonResponse(
          catalogResponse([
            { ...billOfMaterialsFixture(), name: 'Matched BOM' },
          ]),
        ),
      ),
    )
    await screen.findByText('Matched BOM')
    await waitFor(() =>
      expect(screen.queryByRole('status')).not.toBeInTheDocument(),
    )

    await user.click(screen.getByRole('button', { name: 'Filter' }))
    const popover = screen.getByRole('dialog', { name: 'Table filters' })
    await user.click(within(popover).getByRole('button', { name: /Kind/ }))
    await user.click(within(popover).getByRole('button', { name: 'Template' }))
    await user.keyboard('{Escape}')
    expect(router.state.location.search).toMatchObject({
      search: 'Jackie',
      catalogKind: 'template',
    })
    expect(router.history.length).toBe(2)
    await user.click(screen.getByRole('button', { name: 'Kind: Template' }))
    await user.click(
      within(screen.getByRole('dialog', { name: 'Table filters' })).getByRole(
        'button',
        { name: 'Implementation' },
      ),
    )
    await user.keyboard('{Escape}')
    expect(router.state.location.search.catalogKind).toBe('implementation')
    await user.click(screen.getByRole('button', { name: 'Remove Kind filter' }))
    expect(router.state.location.search.catalogKind).toBeUndefined()
    expect(router.state.location.search.search).toBe('Jackie')
    await act(async () => router.history.back())
    expect(
      await screen.findByRole('button', { name: 'Kind: Implementation' }),
    ).toBeInTheDocument()
  })

  it('bounds typed catalog search to the server limit and settles the update', async () => {
    const fetchSpy = mockCatalogRequests(() =>
      jsonResponse(catalogResponse([])),
    )
    seedStoredSession('admin')
    const { router } = renderBillsOfMaterialsRoute()
    const user = userEvent.setup()
    const search = await screen.findByRole('searchbox', {
      name: 'Search Bills of Materials',
    })
    await user.click(search)
    await user.paste('x'.repeat(201))
    expect(search).toHaveValue('x'.repeat(200))
    await waitFor(() =>
      expect(router.state.location.search.search).toBe('x'.repeat(200)),
    )
    await waitFor(() =>
      expect(screen.queryByRole('status')).not.toBeInTheDocument(),
    )
    expect(
      fetchSpy.mock.calls
        .filter(
          ([input]) =>
            new URL(String(input)).pathname === '/bills-of-materials',
        )
        .every(
          ([input]) =>
            (new URL(String(input)).searchParams.get('search') ?? '').length <=
            200,
        ),
    ).toBe(true)
  })

  it('assigns a previously unassociated Template once from the catalog', async () => {
    const user = userEvent.setup()
    let template = {
      ...billOfMaterialsFixture(),
      product: null as null | {
        id: string
        name: string
        availability: 'available' | 'unavailable'
      },
    }
    const associationBodies: unknown[] = []
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = new URL(String(input))
      if (url.pathname === '/auth/me') return jsonResponse(sessionFixture())
      if (url.pathname === '/bills-of-materials' && init?.method === 'GET') {
        return jsonResponse(catalogResponse([template]))
      }
      if (url.pathname === '/products') {
        return jsonResponse({
          products: [productFixture()],
          collections: [],
        })
      }
      if (
        url.pathname === `/bills-of-materials/${template.id}/product` &&
        init?.method === 'POST'
      ) {
        associationBodies.push(JSON.parse(String(init.body)))
        template = {
          ...template,
          product: {
            id: 'P-JACKIE',
            name: 'Jackie',
            availability: 'available',
          },
        }
        return jsonResponse({
          ...template,
          lines: [],
          costProjection: unavailableProjection(),
        })
      }
      throw new Error(`Unexpected request: ${url.pathname}`)
    })

    seedStoredSession()
    renderBillsOfMaterialsRoute()
    await screen.findByText('Jackie base construction')
    await user.click(
      screen.getByRole('button', {
        name: 'Actions for Jackie base construction',
      }),
    )
    await user.click(
      screen.getByRole('menuitem', { name: 'Associate Product' }),
    )
    await user.click(
      await screen.findByRole('button', { name: /Jackie.*P-JACKIE/ }),
    )

    await waitFor(() =>
      expect(associationBodies).toEqual([{ productId: 'P-JACKIE' }]),
    )
    await expectCatalogToast(
      'Jackie base construction associated with Product Jackie.',
    )
    await waitFor(() =>
      expect(
        screen.getByRole('button', {
          name: 'Actions for Jackie base construction',
        }),
      ).toHaveFocus(),
    )
    const row = screen
      .getByText('Jackie base construction')
      .closest('tr') as HTMLTableRowElement
    expect(within(row).getByText('Jackie').closest('p')).toHaveTextContent(
      'Jackie · P-JACKIE',
    )
    expect(within(row).queryByText(/Available/)).not.toBeInTheDocument()
    await user.click(
      within(row).getByRole('button', {
        name: 'Actions for Jackie base construction',
      }),
    )
    expect(
      screen.queryByRole('menuitem', { name: 'Associate Product' }),
    ).not.toBeInTheDocument()
    expect(
      screen.getByRole('menuitem', { name: 'Edit Bill of Materials' }),
    ).toBeInTheDocument()
  })

  it('checks the selected destination after losing a Product association response', async () => {
    const user = userEvent.setup()
    const template = billOfMaterialsFixture()
    const product = productFixture()
    let attempts = 0
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const path = new URL(String(input)).pathname
      if (path === '/auth/me') return jsonResponse(sessionFixture())
      if (path === '/products')
        return jsonResponse({ products: [product], collections: [] })
      if (path === '/bills-of-materials') {
        return jsonResponse(
          catalogResponse([
            {
              ...template,
              product: attempts
                ? {
                    id: product.id,
                    name: product.name,
                    availability: 'available',
                  }
                : null,
            },
          ]),
        )
      }
      if (
        path === `/bills-of-materials/${template.id}/product` &&
        init?.method === 'POST'
      ) {
        attempts++
        throw new TypeError('Lost response')
      }
      throw new Error(`Unexpected request: ${path}`)
    })

    seedStoredSession()
    renderBillsOfMaterialsRoute()
    await user.click(
      await screen.findByRole('button', {
        name: `Actions for ${template.name}`,
      }),
    )
    await user.click(
      screen.getByRole('menuitem', { name: 'Associate Product' }),
    )
    const dialog = within(screen.getByRole('dialog'))
    await user.click(
      await dialog.findByRole('button', { name: /Jackie.*P-JACKIE/ }),
    )
    await user.click(
      await dialog.findByRole('button', { name: 'Check catalog' }),
    )
    expect(
      await dialog.findByText(/Jackie base construction.*Product Jackie/),
    ).toBeVisible()
    expect(attempts).toBe(1)
  })

  it('associates a Product Variant and displays it in the catalog and BOM detail', async () => {
    const user = userEvent.setup()
    const product = productFixture()
    const productReference = {
      id: product.id,
      name: product.name,
      availability: 'available' as const,
    }
    const variant = {
      id: 'PV-CHAPEL',
      productId: product.id,
      name: 'Chapel Train',
      status: 'active',
      deletedAt: null,
      createdAt: product.createdAt,
    }
    const sharedTemplate = {
      ...billOfMaterialsFixture(),
      id: 'BOM-DEF567',
      name: 'Shared construction',
      product: productReference,
    }
    let template: BillOfMaterialsDetail = {
      ...billOfMaterialsFixture(),
      lines: [],
    }
    const associationBodies: unknown[] = []
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = new URL(String(input))
      if (url.pathname === '/auth/me') return jsonResponse(sessionFixture())
      if (url.pathname === '/bills-of-materials') {
        return jsonResponse(catalogResponse([template, sharedTemplate]))
      }
      if (url.pathname === '/products') {
        return jsonResponse({ products: [product], collections: [] })
      }
      if (url.pathname === `/products/${product.id}/variants`) {
        return jsonResponse({ variants: [variant] })
      }
      if (
        url.pathname === `/bills-of-materials/${template.id}/product-variant` &&
        init?.method === 'POST'
      ) {
        associationBodies.push(JSON.parse(String(init.body)))
        template = {
          ...template,
          productVariant: {
            id: variant.id,
            name: variant.name,
            availability: 'available',
            product: productReference,
          },
        }
        return jsonResponse(template)
      }
      if (url.pathname === `/bills-of-materials/${template.id}`) {
        return jsonResponse(template)
      }
      throw new Error(`Unexpected request: ${url.pathname}`)
    })

    seedStoredSession()
    renderBillsOfMaterialsRoute()
    await screen.findByText(template.name)
    const actions = screen.getByRole('button', {
      name: `Actions for ${template.name}`,
    })
    await user.click(actions)
    await user.click(
      screen.getByRole('menuitem', { name: 'Associate Product Variant' }),
    )
    await user.keyboard('{Escape}')
    await waitFor(() => expect(actions).toHaveFocus())

    await user.click(actions)
    await user.click(
      screen.getByRole('menuitem', { name: 'Associate Product Variant' }),
    )
    const picker = within(
      screen.getByRole('dialog', { name: 'Choose Product Variant' }),
    )
    await user.click(await picker.findByRole('combobox', { name: 'Product' }))
    await user.click(
      await screen.findByRole('option', { name: /Jackie.*P-JACKIE/ }),
    )
    await user.click(
      await picker.findByRole('button', { name: /Chapel Train.*PV-CHAPEL/ }),
    )

    const row = within(
      screen.getByRole('row', { name: new RegExp(template.name) }),
    )
    expect(await row.findByText(variant.name)).toBeInTheDocument()
    expect(row.getByText(/Jackie.*P-JACKIE/)).toBeInTheDocument()
    expect(associationBodies).toEqual([{ productVariantId: variant.id }])
    await waitFor(() => expect(actions).toHaveFocus())
    await expectCatalogToast(
      'Jackie base construction associated with Variant Chapel Train of Jackie.',
    )
    await user.click(actions)
    expect(
      screen.queryByRole('menuitem', { name: /^Associate/ }),
    ).not.toBeInTheDocument()
    await user.click(
      screen.getByRole('menuitem', { name: 'Delete Bill of Materials' }),
    )
    const confirmation = screen.getByRole('dialog')
    expect(confirmation).toHaveTextContent(
      'Template · Chapel Train · PV-CHAPEL · Jackie',
    )
    expect(confirmation).toHaveTextContent('releases its Product Variant slot')
    await user.click(within(confirmation).getByRole('button', { name: 'Cancel' }))

    await user.click(actions)
    await user.click(
      screen.getByRole('menuitem', { name: 'Edit Bill of Materials' }),
    )
    expect(await screen.findByText('Assigned Product Variant')).toBeInTheDocument()
    expect(screen.getByText(variant.name)).toBeInTheDocument()
    expect(screen.getByText(/Jackie.*P-JACKIE/)).toBeInTheDocument()
  })

  it('excludes a Product inactivated in the same session when reopening the Variant picker', async () => {
    const user = userEvent.setup()
    const template = billOfMaterialsFixture()
    let product: ProductSummary = productFixture()
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = new URL(String(input))
      if (url.pathname === '/auth/me') return jsonResponse(sessionFixture())
      if (url.pathname === '/bills-of-materials') {
        return jsonResponse(catalogResponse([template]))
      }
      if (url.pathname === '/products') {
        return jsonResponse({ products: [product], collections: [] })
      }
      if (url.pathname === `/products/${product.id}/variants`) {
        return jsonResponse({
          variants: [
            {
              id: 'PV-BASE23',
              productId: product.id,
              name: 'Base',
              status: 'active',
              deletedAt: null,
              createdAt: product.createdAt,
            },
          ],
        })
      }
      if (
        url.pathname === `/products/${product.id}/inactivate` &&
        init?.method === 'POST'
      ) {
        product = { ...product, productStatus: 'inactive' }
        return jsonResponse({ ...product, shortDescription: null, image: null })
      }
      throw new Error(`Unexpected request: ${url.pathname}`)
    })

    seedStoredSession()
    renderBillsOfMaterialsRoute(undefined, false, 30_000)
    await screen.findByText(template.name)
    await user.click(
      screen.getByRole('button', { name: `Actions for ${template.name}` }),
    )
    await user.click(
      screen.getByRole('menuitem', { name: 'Associate Product Variant' }),
    )
    const picker = within(
      screen.getByRole('dialog', { name: 'Choose Product Variant' }),
    )
    await user.click(await picker.findByRole('combobox', { name: 'Product' }))
    expect(
      await screen.findByRole('option', { name: /Jackie.*P-JACKIE/ }),
    ).toBeInTheDocument()
    await user.keyboard('{Escape}')
    await user.keyboard('{Escape}')

    await user.click(
      screen.getByRole('link', { name: 'Products' }),
    )
    await user.click(
      await screen.findByRole('button', { name: 'Actions for Jackie' }),
    )
    await user.click(
      screen.getByRole('menuitem', { name: 'Inactivate Product' }),
    )
    const inactivation = within(
      screen.getByRole('dialog', { name: 'Inactivate Product?' }),
    )
    await user.click(
      await inactivation.findByRole('button', { name: 'Inactivate Product' }),
    )
    await screen.findByText('Jackie inactivated. Variant statuses unchanged.')

    await user.click(screen.getByRole('link', { name: 'Bills of Materials' }))
    await screen.findByText(template.name)
    await user.click(
      screen.getByRole('button', { name: `Actions for ${template.name}` }),
    )
    await user.click(
      screen.getByRole('menuitem', { name: 'Associate Product Variant' }),
    )
    const reopenedPicker = within(
      screen.getByRole('dialog', { name: 'Choose Product Variant' }),
    )
    expect(
      await reopenedPicker.findByText('No active Products available.'),
    ).toBeInTheDocument()
    expect(
      reopenedPicker.queryByRole('combobox', { name: 'Product' }),
    ).not.toBeInTheDocument()
  })

  it('composes, repeats, reorders, and atomically saves BOM Lines from the Construction Board', async () => {
    const user = userEvent.setup()
    const postedBodies: unknown[] = []
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = new URL(String(input))
      if (url.pathname === '/auth/me') return jsonResponse(sessionFixture())
      if (url.pathname === '/bills-of-materials' && init?.method === 'GET') {
        return jsonResponse(catalogResponse([]))
      }
      if (url.pathname === '/materials/search') {
        return jsonResponse(materialSearchFixture())
      }
      if (url.pathname === '/bills-of-materials' && init?.method === 'POST') {
        postedBodies.push(JSON.parse(String(init.body)))
        return jsonResponse(
          {
            ...billOfMaterialsFixture(),
            lines: [],
            costProjection: unavailableProjection(),
          },
          { status: 201 },
        )
      }
      throw new Error(`Unexpected request: ${url.pathname}`)
    })

    seedStoredSession()
    renderBillsOfMaterialsRoute()
    await screen.findByText('No Bills of Materials registered yet.')
    await user.click(screen.getByRole('button', { name: 'Create Template' }))
    await user.type(
      screen.getByRole('textbox', { name: 'BOM Name' }),
      'Layered skirt',
    )
    await user.click(screen.getByRole('button', { name: 'Add BOM line' }))
    await user.click(screen.getByRole('button', { name: 'Save BOM' }))
    expect(
      await screen.findByText('Construction Piece is required.'),
    ).toBeInTheDocument()
    expect(postedBodies).toHaveLength(0)
    await user.type(screen.getByLabelText('Construction Piece'), 'Outer skirt')
    await user.click(screen.getByRole('combobox', { name: 'Choose Material' }))
    expect(
      screen.getByText('Type to search the Material catalog.'),
    ).toBeInTheDocument()
    await user.type(screen.getByLabelText('Search Material'), 'ivory casa')
    const materialResult = await screen.findByRole('button', {
      name: /Ivory Silk Crepe M-0001/i,
    })
    expect(materialResult).toHaveTextContent('S-0001')
    expect(materialResult).toHaveTextContent(
      'Description: Silk crepe for bridal base fabric.',
    )
    await user.click(materialResult)
    await user.type(screen.getByLabelText('Final meters'), '1.2345')
    await user.type(screen.getByLabelText('Line Note'), 'Cut on grain')
    await user.click(screen.getByRole('button', { name: 'Save BOM' }))
    expect(
      await screen.findByText(
        'Final meters must have at most three decimal places.',
      ),
    ).toBeInTheDocument()
    expect(postedBodies).toHaveLength(0)

    await user.clear(screen.getByLabelText('Final meters'))
    await user.type(screen.getByLabelText('Final meters'), '1.234')
    await waitFor(() => {
      expect(
        screen.queryByText(
          'Final meters must have at most three decimal places.',
        ),
      ).not.toBeInTheDocument()
    })
    await user.click(screen.getByRole('button', { name: 'Duplicate line' }))
    await user.clear(screen.getByLabelText('Construction Piece'))
    await user.type(screen.getByLabelText('Construction Piece'), 'Lining')
    await user.click(screen.getByLabelText('Reorder Lining'))
    await user.keyboard('{ArrowUp}')
    await user.click(screen.getByRole('button', { name: 'Save BOM' }))

    await waitFor(() => expect(postedBodies).toHaveLength(1))
    expect(postedBodies[0]).toEqual({
      kind: 'template',
      name: 'Layered skirt',
      description: null,
      productId: null,
      lines: [
        {
          constructionPiece: 'Lining',
          materialId: 'M-0001',
          materialQuantity: 1.234,
          patternSetId: null,
          lineNote: 'Cut on grain',
          verified: false,
        },
        {
          constructionPiece: 'Outer skirt',
          materialId: 'M-0001',
          materialQuantity: 1.234,
          patternSetId: null,
          lineNote: 'Cut on grain',
          verified: false,
        },
      ],
    })
  })

  it('normalizes delayed Material searches and announces a focused successful selection', async () => {
    const user = userEvent.setup()
    const materialSearches: string[] = []
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = new URL(String(input))
      if (url.pathname === '/auth/me') return jsonResponse(sessionFixture())
      if (url.pathname === '/bills-of-materials' && init?.method === 'GET') {
        return jsonResponse(catalogResponse([]))
      }
      if (url.pathname === '/materials/search') {
        materialSearches.push(url.searchParams.get('search') ?? '')
        return jsonResponse(materialSearchFixture())
      }
      throw new Error(`Unexpected request: ${url.pathname}`)
    })

    seedStoredSession()
    renderBillsOfMaterialsRoute()
    await screen.findByText('No Bills of Materials registered yet.')
    await user.click(screen.getByRole('button', { name: 'Create Template' }))
    await user.click(screen.getByRole('button', { name: 'Add BOM line' }))
    const trigger = screen.getByRole('combobox', { name: 'Choose Material' })
    await user.click(trigger)
    await user.type(
      screen.getByLabelText('Search Material'),
      '  ÍVORY   casa  ',
    )

    expect(materialSearches).toHaveLength(0)
    await user.click(
      await screen.findByRole('button', { name: /Ivory Silk Crepe M-0001/i }),
    )

    expect(materialSearches).toEqual(['ivory casa'])
    expect(trigger).toHaveFocus()
    expect(
      screen.getByText('Ivory Silk Crepe selected.', {
        selector: '[role="status"]',
      }),
    ).toBeInTheDocument()
  })

  it('keeps the Material selection through loading, more, empty, authentication, and authorization states', async () => {
    const user = userEvent.setup()
    let resolveLoading!: (response: Response) => void
    let loadingStarted = false
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = new URL(String(input))
      if (url.pathname === '/auth/me') return jsonResponse(sessionFixture())
      if (url.pathname === '/bills-of-materials' && init?.method === 'GET') {
        return jsonResponse(catalogResponse([]))
      }
      if (url.pathname === '/materials/search') {
        const search = url.searchParams.get('search')
        if (search === 'silk') return jsonResponse(materialSearchFixture())
        if (search === 'loading') {
          loadingStarted = true
          return await new Promise<Response>((resolve) => {
            resolveLoading = resolve
          })
        }
        if (search === 'empty') {
          return jsonResponse({ items: [], hasMore: false })
        }
        if (search === 'authentication') {
          return jsonResponse(
            { message: 'Your session has expired.' },
            { status: 401 },
          )
        }
        return jsonResponse(
          { message: 'You cannot search Materials.' },
          { status: 403 },
        )
      }
      throw new Error(`Unexpected request: ${url.pathname}`)
    })

    seedStoredSession()
    renderBillsOfMaterialsRoute()
    await screen.findByText('No Bills of Materials registered yet.')
    await user.click(screen.getByRole('button', { name: 'Create Template' }))
    await user.click(screen.getByRole('button', { name: 'Add BOM line' }))
    await user.click(screen.getByRole('combobox', { name: 'Choose Material' }))
    await user.type(screen.getByLabelText('Search Material'), 'silk')
    await user.click(
      await screen.findByRole('button', { name: /Ivory Silk Crepe M-0001/i }),
    )

    await user.click(screen.getByRole('combobox', { name: 'Choose Material' }))
    const input = screen.getByLabelText('Search Material')
    await user.type(input, 'loading')
    await waitFor(() => expect(loadingStarted).toBe(true))
    expect(screen.getByText('Searching Materials...')).toBeInTheDocument()
    resolveLoading(
      jsonResponse({ ...materialSearchFixture(true), hasMore: true }),
    )
    expect(
      await screen.findByText('More matches exist. Refine your search.'),
    ).toBeInTheDocument()

    await user.clear(input)
    await user.type(input, 'empty')
    expect(
      await screen.findByText('No matches for “empty”. Check the name or ID.'),
    ).toBeInTheDocument()

    await user.clear(input)
    await user.type(input, 'authentication')
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Your session has expired.',
    )
    expect(
      screen.queryByRole('button', { name: 'Try again' }),
    ).not.toBeInTheDocument()

    await user.clear(input)
    await user.type(input, 'restricted')
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'You cannot search Materials.',
    )
    expect(
      screen.queryByRole('button', { name: 'Try again' }),
    ).not.toBeInTheDocument()
    await user.keyboard('{Escape}')
    const trigger = screen.getByRole('combobox', { name: 'Choose Material' })
    expect(trigger).toHaveFocus()
    expect(trigger).toHaveTextContent('Ivory Silk Crepe')
  })

  it('ignores a late superseded Material response and clearing returns to idle', async () => {
    const user = userEvent.setup()
    let resolveFirstSearch!: (response: Response) => void
    let firstSearchStarted = false
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = new URL(String(input))
      if (url.pathname === '/auth/me') return jsonResponse(sessionFixture())
      if (url.pathname === '/bills-of-materials' && init?.method === 'GET') {
        return jsonResponse(catalogResponse([]))
      }
      if (url.pathname === '/materials/search') {
        if (url.searchParams.get('search') === 'silk') {
          firstSearchStarted = true
          return await new Promise<Response>((resolve) => {
            resolveFirstSearch = resolve
          })
        }
        return jsonResponse(materialSearchFixture())
      }
      throw new Error(`Unexpected request: ${url.pathname}`)
    })

    seedStoredSession()
    renderBillsOfMaterialsRoute()
    await screen.findByText('No Bills of Materials registered yet.')
    await user.click(screen.getByRole('button', { name: 'Create Template' }))
    await user.click(screen.getByRole('button', { name: 'Add BOM line' }))
    await user.click(screen.getByRole('combobox', { name: 'Choose Material' }))
    const input = screen.getByLabelText('Search Material')
    await user.type(input, 'silk')
    await waitFor(() => expect(firstSearchStarted).toBe(true))
    await user.type(input, ' casa')
    expect(
      await screen.findByRole('button', { name: /Ivory Silk Crepe M-0001/i }),
    ).toBeInTheDocument()

    resolveFirstSearch(jsonResponse(materialSearchFixture(true)))
    await waitFor(() => {
      expect(
        screen.queryByRole('button', {
          name: /Champagne Structure Satin M-0002/i,
        }),
      ).not.toBeInTheDocument()
    })

    await user.clear(input)
    expect(
      screen.getByText('Type to search the Material catalog.'),
    ).toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: /Ivory Silk Crepe M-0001/i }),
    ).not.toBeInTheDocument()
  })

  it('recovers Pattern Set search after superseding a late request and supports native keys', async () => {
    const user = userEvent.setup()
    let resolveFirstSearch!: (response: Response) => void
    let resolveLoading!: (response: Response) => void
    let firstSearchStarted = false
    let loadingStarted = false
    let currentSearchAttempts = 0
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = new URL(String(input))
      if (url.pathname === '/auth/me') return jsonResponse(sessionFixture())
      if (url.pathname === '/bills-of-materials' && init?.method === 'GET') {
        return jsonResponse(catalogResponse([]))
      }
      if (url.pathname === '/pattern-sets/search') {
        const search = url.searchParams.get('search')
        if (search === 'skirt') {
          firstSearchStarted = true
          return await new Promise<Response>((resolve) => {
            resolveFirstSearch = resolve
          })
        }
        if (search === 'loading') {
          loadingStarted = true
          return await new Promise<Response>((resolve) => {
            resolveLoading = resolve
          })
        }
        if (search === 'empty') {
          return jsonResponse({ items: [], hasMore: false })
        }
        if (search === 'authentication') {
          return jsonResponse(
            { message: 'Your session has expired.' },
            { status: 401 },
          )
        }
        currentSearchAttempts += 1
        if (currentSearchAttempts === 1) {
          return jsonResponse(
            { message: 'Pattern Set search temporarily unavailable.' },
            { status: 503 },
          )
        }
        return jsonResponse({
          items: [
            {
              id: 'PS-SKRT23',
              name: 'Skirt cape patterns',
              quantityProposalCount: 0,
            },
          ],
          hasMore: false,
        })
      }
      throw new Error(`Unexpected request: ${url.pathname}`)
    })

    seedStoredSession()
    renderBillsOfMaterialsRoute()
    await screen.findByText('No Bills of Materials registered yet.')
    await user.click(screen.getByRole('button', { name: 'Create Template' }))
    await user.click(screen.getByRole('button', { name: 'Add BOM line' }))
    const trigger = screen.getByRole('combobox', {
      name: 'Choose Pattern Set',
    })
    await user.click(trigger)
    const input = screen.getByLabelText('Search Pattern Set')
    await user.type(input, 'skirt')
    await waitFor(() => expect(firstSearchStarted).toBe(true))
    await user.type(input, ' cape')

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Pattern Set search temporarily unavailable.',
    )
    await user.click(screen.getByRole('button', { name: 'Try again' }))
    const result = await screen.findByRole('button', {
      name: /Skirt cape patterns PS-SKRT23 0 proposals/i,
    })
    resolveFirstSearch(
      jsonResponse({
        items: [
          {
            id: 'PS-LATE24',
            name: 'Late Pattern Set',
            quantityProposalCount: 0,
          },
        ],
        hasMore: false,
      }),
    )
    await waitFor(() => {
      expect(
        screen.queryByRole('button', { name: /Late Pattern Set/i }),
      ).not.toBeInTheDocument()
    })

    await user.tab()
    expect(input).toHaveFocus()
    await user.tab()
    expect(screen.getByRole('button', { name: 'No Pattern Set' })).toHaveFocus()
    await user.tab()
    expect(result).toHaveFocus()
    await user.keyboard('{Enter}')
    expect(trigger).toHaveFocus()
    expect(trigger).toHaveTextContent('Skirt cape patterns')
    await user.click(trigger)
    const reopenedInput = screen.getByLabelText('Search Pattern Set')
    await user.type(reopenedInput, 'loading')
    await waitFor(() => expect(loadingStarted).toBe(true))
    expect(screen.getByText('Searching Pattern Sets...')).toBeInTheDocument()
    resolveLoading(
      jsonResponse({
        items: [
          {
            id: 'PS-SKRT23',
            name: 'Skirt cape patterns',
            quantityProposalCount: 0,
          },
        ],
        hasMore: true,
      }),
    )
    expect(
      await screen.findByText('More matches exist. Refine your search.'),
    ).toBeInTheDocument()
    await user.clear(reopenedInput)
    await user.type(reopenedInput, 'empty')
    expect(
      await screen.findByText('No matches for “empty”. Check the name or ID.'),
    ).toBeInTheDocument()
    await user.clear(reopenedInput)
    await user.type(reopenedInput, 'authentication')
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Your session has expired.',
    )
    expect(
      screen.queryByRole('button', { name: 'Try again' }),
    ).not.toBeInTheDocument()
    expect(trigger).toHaveTextContent('Skirt cape patterns')

    const clear = screen.getByRole('button', { name: 'No Pattern Set' })
    clear.focus()
    await user.keyboard(' ')
    expect(trigger).toHaveFocus()
    expect(trigger).toHaveTextContent('Choose Pattern Set')
  })

  it('verifies only Complete lines and resets only when reviewed construction facts change', async () => {
    const user = userEvent.setup()
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = new URL(String(input))
      if (url.pathname === '/auth/me') return jsonResponse(sessionFixture())
      if (url.pathname === '/bills-of-materials' && init?.method === 'GET') {
        return jsonResponse(catalogResponse([]))
      }
      if (url.pathname === '/materials/search') {
        return jsonResponse(materialSearchFixture(true))
      }
      throw new Error(`Unexpected request: ${url.pathname}`)
    })

    seedStoredSession()
    renderBillsOfMaterialsRoute()
    await screen.findByText('No Bills of Materials registered yet.')
    await user.click(screen.getByRole('button', { name: 'Create Template' }))
    await user.click(screen.getByRole('button', { name: 'Add BOM line' }))

    const verification = screen.getByRole('checkbox', {
      name: 'Manually verified',
    })
    expect(verification).toBeDisabled()
    await user.type(screen.getByLabelText('Construction Piece'), 'Outer skirt')
    await user.click(screen.getByRole('combobox', { name: 'Choose Material' }))
    await user.type(screen.getByLabelText('Search Material'), 'silk')
    await user.click(
      await screen.findByRole('button', { name: /Ivory Silk Crepe M-0001/i }),
    )
    await user.type(screen.getByLabelText('Final meters'), '3.125')

    expect(verification).toBeEnabled()
    await user.click(verification)
    expect(verification).toBeChecked()
    const wholeBom = screen.getByText('Whole BOM').closest('[data-slot="card"]')
    expect(
      within(wholeBom as HTMLElement).getByText('Complete').parentElement,
    ).toHaveTextContent('Complete1')
    expect(
      within(wholeBom as HTMLElement).getByText('Verified').parentElement,
    ).toHaveTextContent('Verified1')

    await user.type(screen.getByLabelText('Line Note'), 'Cut on grain')
    await user.type(
      screen.getByRole('textbox', { name: 'BOM Name' }),
      'Reviewed',
    )
    await user.type(screen.getByLabelText('Description'), 'Stable context')
    expect(verification).toBeChecked()

    await user.click(screen.getByRole('button', { name: 'Add BOM line' }))
    await user.type(screen.getByLabelText('Construction Piece'), 'Lining')
    await user.click(screen.getByLabelText('Reorder Lining'))
    await user.keyboard('{ArrowUp}')
    await user.click(screen.getAllByText('Outer skirt')[0])
    expect(
      screen.getByRole('checkbox', { name: 'Manually verified' }),
    ).toBeChecked()

    await user.click(screen.getByRole('button', { name: 'Duplicate line' }))
    expect(
      screen.getByRole('checkbox', { name: 'Manually verified' }),
    ).not.toBeChecked()
    await user.click(screen.getAllByText('Outer skirt')[0])
    await user.clear(screen.getByLabelText('Construction Piece'))
    await user.type(
      screen.getByLabelText('Construction Piece'),
      'Outer overskirt',
    )
    expect(
      screen.getByRole('checkbox', { name: 'Manually verified' }),
    ).not.toBeChecked()

    await user.click(
      screen.getByRole('checkbox', { name: 'Manually verified' }),
    )
    await user.clear(screen.getByLabelText('Final meters'))
    await user.type(screen.getByLabelText('Final meters'), '3.25')
    expect(
      screen.getByRole('checkbox', { name: 'Manually verified' }),
    ).not.toBeChecked()

    await user.click(
      screen.getByRole('checkbox', { name: 'Manually verified' }),
    )
    await user.click(
      screen.getByRole('checkbox', { name: 'Manually verified' }),
    )
    expect(
      screen.getByRole('checkbox', { name: 'Manually verified' }),
    ).not.toBeChecked()

    await user.click(
      screen.getByRole('checkbox', { name: 'Manually verified' }),
    )
    await user.click(screen.getByRole('combobox', { name: 'Choose Material' }))
    await user.type(screen.getByLabelText('Search Material'), 'satin')
    await user.click(
      await screen.findByRole('button', {
        name: /Champagne Structure Satin M-0002/i,
      }),
    )
    expect(
      screen.getByRole('checkbox', { name: 'Manually verified' }),
    ).toBeDisabled()
    expect(
      screen.getByRole('checkbox', { name: 'Manually verified' }),
    ).not.toBeChecked()
  })

  it('selects Pattern Sets and explicitly copies proposal evidence into Final meters', async () => {
    const user = userEvent.setup()
    const postedBodies: unknown[] = []
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = new URL(String(input))
      if (url.pathname === '/auth/me') return jsonResponse(sessionFixture())
      if (url.pathname === '/bills-of-materials' && init?.method === 'GET') {
        return jsonResponse(catalogResponse([]))
      }
      if (url.pathname === '/materials/search') {
        return jsonResponse(materialSearchFixture())
      }
      if (url.pathname === '/pattern-sets/search') {
        return jsonResponse({
          items: [
            {
              id: 'PS-SKRT23',
              name: 'Skirt patterns',
              quantityProposalCount: 2,
            },
          ],
          hasMore: false,
        })
      }
      if (url.pathname === '/pattern-sets/PS-SKRT23') {
        return jsonResponse(patternSetFixture())
      }
      if (url.pathname === '/bills-of-materials' && init?.method === 'POST') {
        postedBodies.push(JSON.parse(String(init.body)))
        return jsonResponse(
          {
            ...billOfMaterialsFixture(),
            lines: [],
            costProjection: unavailableProjection(),
          },
          { status: 201 },
        )
      }
      throw new Error(`Unexpected request: ${url.pathname}`)
    })

    seedStoredSession()
    renderBillsOfMaterialsRoute()
    await screen.findByText('No Bills of Materials registered yet.')
    await user.click(screen.getByRole('button', { name: 'Create Template' }))
    await user.type(screen.getByLabelText('BOM Name'), 'Pattern-aware skirt')
    await user.click(screen.getByRole('button', { name: 'Add BOM line' }))
    await user.type(screen.getByLabelText('Construction Piece'), 'Outer skirt')
    await user.click(screen.getByRole('combobox', { name: 'Choose Material' }))
    await user.type(screen.getByLabelText('Search Material'), 'silk')
    await user.click(
      await screen.findByRole('button', { name: /Ivory Silk Crepe M-0001/i }),
    )
    await user.type(screen.getByLabelText('Final meters'), '3.125')
    await user.click(screen.getByLabelText('Manually verified'))

    await user.click(
      screen.getByRole('combobox', { name: 'Choose Pattern Set' }),
    )
    expect(
      screen.getByText('Type to search the Pattern Set catalog.'),
    ).toBeInTheDocument()
    await user.type(screen.getByLabelText('Search Pattern Set'), 'skirt')
    await user.click(
      await screen.findByRole('button', {
        name: /Skirt patterns PS-SKRT23 2 proposals/i,
      }),
    )

    expect(
      screen.getByRole('combobox', { name: 'Choose Pattern Set' }),
    ).toHaveFocus()
    expect(
      screen.getByText('Skirt patterns selected.', {
        selector: '[role="status"]',
      }),
    ).toBeInTheDocument()
    expect(screen.getByLabelText('Final meters')).toHaveValue(3.125)
    expect(screen.getByLabelText('Manually verified')).toBeChecked()
    await user.click(screen.getByRole('button', { name: '2 proposals' }))
    expect(await screen.findByText('Assumes 140 cm')).toBeInTheDocument()
    expect(screen.getByText('Marker study')).toBeInTheDocument()
    await user.click(
      screen.getByRole('button', {
        name: 'Use proposed quantity 3.25 meters',
      }),
    )
    expect(screen.getByLabelText('Final meters')).toHaveValue(3.25)
    expect(screen.getByLabelText('Manually verified')).not.toBeChecked()

    await user.click(screen.getByLabelText('Manually verified'))
    await user.click(
      screen.getByRole('combobox', { name: 'Choose Pattern Set' }),
    )
    await user.click(screen.getByRole('button', { name: 'No Pattern Set' }))
    expect(screen.getByLabelText('Final meters')).toHaveValue(3.25)
    expect(screen.getByLabelText('Manually verified')).toBeChecked()

    await user.click(
      screen.getByRole('combobox', { name: 'Choose Pattern Set' }),
    )
    await user.type(screen.getByLabelText('Search Pattern Set'), 'skirt')
    await user.click(
      await screen.findByRole('button', {
        name: /Skirt patterns PS-SKRT23 2 proposals/i,
      }),
    )
    await user.click(screen.getByRole('button', { name: 'Save BOM' }))

    await waitFor(() => expect(postedBodies).toHaveLength(1))
    expect(postedBodies[0]).toMatchObject({
      lines: [
        {
          materialQuantity: 3.25,
          patternSetId: 'PS-SKRT23',
          verified: true,
        },
      ],
    })
  })

  it('keeps a stale Pattern Set rejection on its field without discarding the draft', async () => {
    const user = userEvent.setup()
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = new URL(String(input))
      if (url.pathname === '/auth/me') return jsonResponse(sessionFixture())
      if (url.pathname === '/bills-of-materials' && init?.method === 'GET') {
        return jsonResponse(catalogResponse([]))
      }
      if (url.pathname === '/pattern-sets/search') {
        return jsonResponse({
          items: [
            {
              id: 'PS-SKRT23',
              name: 'Skirt patterns',
              quantityProposalCount: 2,
            },
          ],
          hasMore: false,
        })
      }
      if (url.pathname === '/bills-of-materials' && init?.method === 'POST') {
        return jsonResponse(
          {
            errors: {
              'lines.0.patternSetId': [
                'The selected Pattern Set is no longer available.',
              ],
            },
          },
          { status: 422 },
        )
      }
      throw new Error(`Unexpected request: ${url.pathname}`)
    })

    seedStoredSession()
    renderBillsOfMaterialsRoute()
    await screen.findByText('No Bills of Materials registered yet.')
    await user.click(screen.getByRole('button', { name: 'Create Template' }))
    await user.type(screen.getByLabelText('BOM Name'), 'Preserved draft')
    await user.click(screen.getByRole('button', { name: 'Add BOM line' }))
    await user.type(screen.getByLabelText('Construction Piece'), 'Outer skirt')
    await user.click(
      screen.getByRole('combobox', { name: 'Choose Pattern Set' }),
    )
    await user.type(screen.getByLabelText('Search Pattern Set'), 'skirt')
    await user.click(
      await screen.findByRole('button', {
        name: /Skirt patterns PS-SKRT23 2 proposals/i,
      }),
    )
    await user.click(screen.getByRole('button', { name: 'Save BOM' }))

    expect(
      await screen.findByText(
        'The selected Pattern Set is no longer available.',
      ),
    ).toBeInTheDocument()
    expect(screen.getByLabelText('BOM Name')).toHaveValue('Preserved draft')
    expect(
      screen.getByRole('combobox', { name: 'Choose Pattern Set' }),
    ).toHaveTextContent('Skirt patterns')
  })

  it('keeps a stale Material rejection on its field without discarding the draft', async () => {
    const user = userEvent.setup()
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = new URL(String(input))
      if (url.pathname === '/auth/me') return jsonResponse(sessionFixture())
      if (url.pathname === '/bills-of-materials' && init?.method === 'GET') {
        return jsonResponse(catalogResponse([]))
      }
      if (url.pathname === '/materials/search') {
        return jsonResponse(materialSearchFixture())
      }
      if (url.pathname === '/bills-of-materials' && init?.method === 'POST') {
        return jsonResponse(
          {
            errors: {
              'lines.0.materialId': [
                'The selected Material is no longer available.',
              ],
            },
          },
          { status: 422 },
        )
      }
      throw new Error(`Unexpected request: ${url.pathname}`)
    })

    seedStoredSession()
    renderBillsOfMaterialsRoute()
    await screen.findByText('No Bills of Materials registered yet.')
    await user.click(screen.getByRole('button', { name: 'Create Template' }))
    await user.type(screen.getByLabelText('BOM Name'), 'Preserved draft')
    await user.click(screen.getByRole('button', { name: 'Add BOM line' }))
    await user.type(screen.getByLabelText('Construction Piece'), 'Outer skirt')
    await user.click(screen.getByRole('combobox', { name: 'Choose Material' }))
    await user.type(screen.getByLabelText('Search Material'), 'silk')
    await user.click(
      await screen.findByRole('button', { name: /Ivory Silk Crepe M-0001/i }),
    )
    await user.click(screen.getByRole('button', { name: 'Save BOM' }))

    expect(
      await screen.findByText('The selected Material is no longer available.'),
    ).toBeInTheDocument()
    expect(screen.getByLabelText('BOM Name')).toHaveValue('Preserved draft')
    expect(
      screen.getByRole('combobox', { name: 'Choose Material' }),
    ).toHaveTextContent('Ivory Silk Crepe')
  })

  it('previews live line context, rounded BOM projections, exclusions, and sourcing attention', async () => {
    const user = userEvent.setup()
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = new URL(String(input))
      if (url.pathname === '/auth/me') return jsonResponse(sessionFixture())
      if (url.pathname === '/bills-of-materials' && init?.method === 'GET') {
        return jsonResponse(catalogResponse([]))
      }
      if (url.pathname === '/materials/search') {
        return jsonResponse(materialSearchFixture(true, true))
      }
      throw new Error(`Unexpected request: ${url.pathname}`)
    })

    seedStoredSession()
    renderBillsOfMaterialsRoute()
    await screen.findByText('No Bills of Materials registered yet.')
    await user.click(screen.getByRole('button', { name: 'Create Template' }))
    const wholeBom = screen.getByText('Whole BOM').closest('[data-slot="card"]')
    expect(wholeBom).toHaveTextContent('Material projectionUnavailable')

    await user.click(screen.getByRole('button', { name: 'Add BOM line' }))
    await user.type(screen.getByLabelText('Construction Piece'), 'Outer skirt')
    await user.click(screen.getByRole('combobox', { name: 'Choose Material' }))
    await user.type(screen.getByLabelText('Search Material'), 'silk')
    await user.click(
      await screen.findByRole('button', { name: /Ivory Silk Crepe M-0001/i }),
    )

    expect(
      screen.getByText(/140 cm width · Italian Silk Crepe/),
    ).toHaveTextContent('Casa Tessile · Ivory 100 · $42.00/m')
    expect(wholeBom).toHaveTextContent('1 line excluded from projection.')

    await user.type(screen.getByLabelText('Final meters'), '1.111')
    expect(screen.getAllByText('$46.66')).toHaveLength(2)
    expect(wholeBom).not.toHaveTextContent('excluded from projection')

    await user.click(screen.getByRole('button', { name: 'Duplicate line' }))
    expect(wholeBom).toHaveTextContent('Material projection$93.32')
    await user.click(screen.getByRole('button', { name: 'Add BOM line' }))
    expect(wholeBom).toHaveTextContent('Material projection$93.32 · partial')
    expect(wholeBom).toHaveTextContent('1 line excluded from projection.')

    await user.type(screen.getByLabelText('Construction Piece'), 'Structure')
    await user.click(screen.getByRole('combobox', { name: 'Choose Material' }))
    await user.type(screen.getByLabelText('Search Material'), 'satin')
    await user.click(
      await screen.findByRole('button', {
        name: /Champagne Structure Satin M-0002/i,
      }),
    )
    await user.type(screen.getByLabelText('Final meters'), '1')
    expect(screen.getAllByText('$0.00')).toHaveLength(1)
    expect(wholeBom).toHaveTextContent('Material projection$93.32')

    await user.click(screen.getByRole('combobox', { name: 'Choose Material' }))
    await user.type(screen.getByLabelText('Search Material'), 'lace')
    await user.click(
      await screen.findByRole('button', {
        name: /White Chantilly Lace M-0003/i,
      }),
    )
    await user.type(screen.getByLabelText('Final meters'), '1')
    expect(screen.getByText('Source needs attention')).toBeInTheDocument()
    expect(screen.queryByText('$0.00')).not.toBeInTheDocument()
    expect(wholeBom).toHaveTextContent('Material projection$93.32 · partial')
  })

  it('clears Final meters when Material changes and supports removing a line', async () => {
    const user = userEvent.setup()
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = new URL(String(input))
      if (url.pathname === '/auth/me') return jsonResponse(sessionFixture())
      if (url.pathname === '/bills-of-materials' && init?.method === 'GET') {
        return jsonResponse(catalogResponse([]))
      }
      if (url.pathname === '/materials/search') {
        return jsonResponse(materialSearchFixture(true))
      }
      throw new Error(`Unexpected request: ${url.pathname}`)
    })

    seedStoredSession()
    renderBillsOfMaterialsRoute()
    await screen.findByText('No Bills of Materials registered yet.')
    await user.click(screen.getByRole('button', { name: 'Create Template' }))
    await user.click(screen.getByRole('button', { name: 'Add BOM line' }))
    await user.click(screen.getByRole('combobox', { name: 'Choose Material' }))
    await user.type(screen.getByLabelText('Search Material'), 'silk')
    await user.click(
      await screen.findByRole('button', { name: /Ivory Silk Crepe M-0001/i }),
    )
    await user.type(screen.getByLabelText('Final meters'), '2.5')

    await user.click(screen.getByRole('combobox', { name: 'Choose Material' }))
    await user.type(screen.getByLabelText('Search Material'), 'satin')
    await user.click(
      await screen.findByRole('button', {
        name: /Champagne Structure Satin M-0002/i,
      }),
    )
    expect(screen.getByLabelText('Final meters')).toHaveValue(null)

    await user.click(screen.getByRole('button', { name: 'Remove line' }))
    expect(screen.getByText('No BOM Lines yet.')).toBeInTheDocument()
  })

  it('shows a recoverable catalog loading error', async () => {
    const user = userEvent.setup()
    let catalogLoads = 0
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = new URL(String(input))
      if (url.pathname === '/auth/me') return jsonResponse(sessionFixture())
      if (url.pathname === '/bills-of-materials') {
        catalogLoads += 1
        if (catalogLoads > 1) return jsonResponse(catalogResponse([]))
        return jsonResponse(
          { message: 'Catalog temporarily unavailable.' },
          { status: 503 },
        )
      }
      throw new Error(`Unexpected request: ${url.pathname}`)
    })

    seedStoredSession()
    renderBillsOfMaterialsRoute()

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Catalog temporarily unavailable.',
    )
    await user.click(screen.getByRole('button', { name: 'Try again' }))
    expect(
      await screen.findByText('No Bills of Materials registered yet.'),
    ).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('checks the active catalog after a lost delete response without repeating the write', async () => {
    const user = userEvent.setup()
    const template = billOfMaterialsFixture()
    let attempts = 0
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const path = new URL(String(input)).pathname
      if (path === '/auth/me') return jsonResponse(sessionFixture())
      if (path === '/bills-of-materials') {
        return jsonResponse(catalogResponse(attempts ? [] : [template]))
      }
      if (
        path === `/bills-of-materials/${template.id}` &&
        init?.method === 'DELETE'
      ) {
        attempts++
        throw new TypeError('Lost response')
      }
      throw new Error(`Unexpected request: ${path}`)
    })

    seedStoredSession()
    renderBillsOfMaterialsRoute()
    await user.click(
      await screen.findByRole('button', {
        name: `Actions for ${template.name}`,
      }),
    )
    await user.click(
      screen.getByRole('menuitem', { name: 'Delete Bill of Materials' }),
    )
    const dialog = within(screen.getByRole('dialog'))
    await user.click(dialog.getByRole('button', { name: 'Delete BOM' }))
    expect(await dialog.findByRole('alert')).toHaveTextContent(
      'Could not confirm the change.',
    )
    await user.click(dialog.getByRole('button', { name: 'Check catalog' }))
    expect(
      await dialog.findByText('No matching BOM in the active catalog.'),
    ).toBeVisible()
    expect(attempts).toBe(1)
  })

  it('confirms deletion with Association and descendant lineage', async () => {
    const user = userEvent.setup()
    const template = {
      ...billOfMaterialsFixture(),
      product: {
        id: 'P-JACKIE',
        name: 'Jackie',
        availability: 'available' as const,
      },
      descendantCount: 2,
    }
    let deleted = false
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = new URL(String(input))
      if (url.pathname === '/auth/me') return jsonResponse(sessionFixture())
      if (url.pathname === '/bills-of-materials' && init?.method === 'GET') {
        return jsonResponse(catalogResponse(deleted ? [] : [template]))
      }
      if (
        url.pathname === `/bills-of-materials/${template.id}` &&
        init?.method === 'DELETE'
      ) {
        deleted = true
        return new Response(null, { status: 204 })
      }
      throw new Error(`Unexpected request: ${url.pathname}`)
    })

    seedStoredSession()
    renderBillsOfMaterialsRoute()
    await screen.findByText(template.name)
    await user.click(
      screen.getByRole('button', { name: `Actions for ${template.name}` }),
    )
    await user.click(
      screen.getByRole('menuitem', { name: 'Delete Bill of Materials' }),
    )
    expect(screen.getByRole('dialog')).toHaveTextContent('Template · Jackie')
    expect(screen.getByRole('dialog')).toHaveTextContent(
      '2 descendants retain this BOM as Origin.',
    )
    await user.click(screen.getByRole('button', { name: 'Delete BOM' }))
    expect(
      await screen.findByText('No Bills of Materials registered yet.'),
    ).toBeInTheDocument()
    await expectCatalogToast('Jackie base construction deleted.')
    await waitFor(() =>
      expect(
        screen.getByRole('button', { name: 'Create Template' }),
      ).toHaveFocus(),
    )
  })

  it('restores an Implementation and returns focus to the row actions', async () => {
    const user = userEvent.setup()
    const implementation = {
      ...billOfMaterialsDetailFixture(),
      kind: 'implementation' as const,
      product: null,
      name: 'Atelier sample',
      productionOrder: { number: 1042, name: 'Atelier order' },
    }
    let restored = false
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = new URL(String(input))
      if (url.pathname === '/auth/me')
        return jsonResponse(sessionFixture('admin'))
      if (url.pathname === '/bills-of-materials') {
        return jsonResponse(
          catalogResponse(
            restored
              ? [implementation]
              : [
                  {
                    ...implementation,
                    deletedAt: '2026-09-11T12:00:00.000Z',
                    readOnlyReason: 'bom-deleted',
                  },
                ],
          ),
        )
      }
      if (
        url.pathname === `/bills-of-materials/${implementation.id}/restore` &&
        init?.method === 'POST'
      ) {
        restored = true
        return jsonResponse(implementation)
      }
      throw new Error(`Unexpected request: ${url.pathname}`)
    })

    seedStoredSession('admin')
    renderBillsOfMaterialsRoute()
    await includeDeletedBillsOfMaterials(user)
    const actions = screen.getByRole('button', {
      name: 'Actions for Atelier sample',
    })
    await user.click(actions)
    await user.click(
      screen.getByRole('menuitem', { name: 'Restore Bill of Materials' }),
    )
    await user.click(screen.getByRole('button', { name: 'Restore BOM' }))
    await expectCatalogToast('Atelier sample restored.')
    await waitFor(() => expect(actions).toHaveFocus())
  })

  it('lets an Admin include and open a deleted Bill of Materials read-only', async () => {
    const user = userEvent.setup()
    const deletedTemplate = {
      ...billOfMaterialsDetailFixture(),
      deletedAt: '2026-09-11T12:00:00.000Z',
      readOnlyReason: 'bom-deleted' as const,
    }
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = new URL(String(input))
      if (url.pathname === '/auth/me')
        return jsonResponse(sessionFixture('admin'))
      if (url.pathname === '/bills-of-materials' && init?.method === 'GET') {
        return jsonResponse(
          catalogResponse(
            url.searchParams.get('includeDeleted') === 'true'
              ? [
                  deletedTemplate,
                  {
                    ...billOfMaterialsFixture(),
                    id: 'BOM-CURRENT',
                    name: 'Current construction',
                  },
                ]
              : [],
          ),
        )
      }
      if (url.pathname === `/bills-of-materials/${deletedTemplate.id}`) {
        return jsonResponse(deletedTemplate)
      }
      throw new Error(`Unexpected request: ${url.pathname}`)
    })

    seedStoredSession('admin')
    renderBillsOfMaterialsRoute()
    await includeDeletedBillsOfMaterials(user)
    await screen.findByText(deletedTemplate.name)
    const table = screen.getByRole('table')
    expect(within(table).getAllByText('Deleted')).toHaveLength(1)
    expect(
      within(table).getByText('Current construction').closest('tr'),
    ).not.toHaveTextContent('Deleted')
    expect(
      within(table).queryByText('Current', { exact: true }),
    ).not.toBeInTheDocument()
    await user.click(
      screen.getByRole('button', {
        name: `Actions for ${deletedTemplate.name}`,
      }),
    )
    await user.click(
      screen.getByRole('menuitem', { name: 'View Bill of Materials' }),
    )
    expect(await screen.findByRole('status')).toHaveTextContent(
      'This Bill of Materials is deleted. Restore it before editing.',
    )
    expect(screen.getByRole('button', { name: 'Read only' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Add BOM line' })).toBeDisabled()
  })

  it.each([
    ['archived', null],
    ['archived', '2026-09-11T12:00:00.000Z'],
    ['deleted', '2026-09-11T12:00:00.000Z'],
  ])(
    'keeps a %s order Implementation consultable with deletion date %s',
    async (orderState, deletedAt) => {
      const user = userEvent.setup()
      const bom = {
        ...billOfMaterialsDetailFixture(),
        kind: 'implementation',
        productionOrder: { number: 1042, name: 'Finished veil' },
        readOnlyReason: `production-order-${orderState}`,
        deletedAt,
      }
      vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
        const url = new URL(String(input))
        if (url.pathname === '/auth/me')
          return jsonResponse(sessionFixture('admin'))
        if (url.pathname === '/bills-of-materials') {
          return jsonResponse(
            catalogResponse(
              !deletedAt || url.searchParams.get('includeDeleted') === 'true'
                ? [bom]
                : [],
            ),
          )
        }
        if (url.pathname === `/bills-of-materials/${bom.id}`)
          return jsonResponse(bom)
        throw new Error(`Unexpected request: ${url.pathname}`)
      })
      seedStoredSession('admin')
      renderBillsOfMaterialsRoute()
      if (deletedAt) await includeDeletedBillsOfMaterials(user)
      if (orderState === 'deleted') {
        expect(await screen.findByText('01042 · Finished veil')).toBeVisible()
        expect(screen.queryByRole('link', { name: /Finished veil/ })).toBeNull()
      }
      await user.click(
        await screen.findByRole('button', { name: `Actions for ${bom.name}` }),
      )
      expect(
        screen.queryByRole('menuitem', { name: /Delete Bill|Restore Bill/ }),
      ).not.toBeInTheDocument()
      await user.click(
        screen.getByRole('menuitem', { name: 'View Bill of Materials' }),
      )
      expect(
        await screen.findByText(
          orderState === 'deleted'
            ? 'Restore the deleted Production Order before working with its Bill of Materials.'
            : 'Unarchive the Production Order before editing its Bill of Materials.',
        ),
      ).toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Read only' })).toBeDisabled()
    },
  )

  it('locks every Builder mutation when its Product is deleted', async () => {
    const user = userEvent.setup()
    const readOnlyBillOfMaterials = {
      ...billOfMaterialsDetailFixture(),
      readOnlyReason: 'product-deleted' as const,
      product: {
        id: 'P-JACKIE',
        name: 'Jackie',
        availability: 'unavailable' as const,
      },
      lines: billOfMaterialsDetailFixture().lines.map((line) => ({
        ...line,
        patternSet: {
          id: 'PS-SKRT23',
          name: 'Skirt patterns',
          status: 'active' as const,
          quantityProposalCount: 1,
        },
      })),
    }
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockImplementation(async (input, init) => {
        const url = new URL(String(input))
        if (url.pathname === '/auth/me')
          return jsonResponse(sessionFixture('admin'))
        if (url.pathname === '/bills-of-materials' && init?.method === 'GET') {
          return jsonResponse(catalogResponse([readOnlyBillOfMaterials]))
        }
        if (
          url.pathname ===
            `/bills-of-materials/${readOnlyBillOfMaterials.id}` &&
          init?.method === 'GET'
        ) {
          return jsonResponse(readOnlyBillOfMaterials)
        }
        throw new Error(`Unexpected request: ${url.pathname}`)
      })

    seedStoredSession('admin')
    renderBillsOfMaterialsRoute()
    await screen.findByText(readOnlyBillOfMaterials.name)
    await user.click(
      screen.getByRole('button', {
        name: `Actions for ${readOnlyBillOfMaterials.name}`,
      }),
    )
    await user.click(
      screen.getByRole('menuitem', { name: 'View Bill of Materials' }),
    )

    expect(await screen.findByRole('status')).toHaveTextContent(
      'The assigned Product is deleted. Restore it before editing this Bill of Materials.',
    )
    const name = screen.getByRole('textbox', { name: 'BOM Name' })
    expect(name).toBeDisabled()
    expect(screen.getByLabelText('Description')).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Add BOM line' })).toBeDisabled()
    expect(
      screen.getByRole('button', { name: 'Reorder Outer skirt' }),
    ).toBeDisabled()
    expect(
      screen.queryByRole('button', { name: 'Duplicate line' }),
    ).not.toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: 'Remove line' }),
    ).not.toBeInTheDocument()
    expect(screen.getByLabelText('Construction Piece')).toBeDisabled()
    expect(
      screen.queryByRole('combobox', { name: 'Choose Material' }),
    ).not.toBeInTheDocument()
    expect(
      screen.queryByRole('combobox', { name: 'Choose Pattern Set' }),
    ).not.toBeInTheDocument()
    expect(screen.getByLabelText('Final meters')).toBeDisabled()
    expect(
      screen.getByRole('checkbox', { name: 'Manually verified' }),
    ).toBeDisabled()
    expect(screen.getByLabelText('Line Note')).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Read only' })).toBeDisabled()
    expect(fetchSpy.mock.calls.some(([, init]) => init?.method === 'PUT')).toBe(
      false,
    )
  })

  it.each(['Product', 'Product Variant'] as const)(
    'shows a %s restore conflict and links to the occupying Bill of Materials',
    async (owner) => {
      const user = userEvent.setup()
      const product = {
        id: 'P-JACKIE',
        name: 'Jackie',
        availability: 'available' as const,
      }
      const productVariant =
        owner === 'Product Variant'
          ? {
              id: 'PV-CHAPEL',
              name: 'Chapel Train',
              availability: 'available' as const,
              product,
            }
          : null
      const deletedTemplate = {
        ...billOfMaterialsFixture(),
        deletedAt: '2026-09-11T12:00:00.000Z',
        readOnlyReason: 'bom-deleted' as const,
        product: productVariant ? null : product,
        productVariant,
      }
      vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
        const url = new URL(String(input))
        if (url.pathname === '/auth/me')
          return jsonResponse(sessionFixture('admin'))
        if (url.pathname === '/bills-of-materials' && init?.method === 'GET') {
          return jsonResponse(catalogResponse([deletedTemplate]))
        }
        if (
          url.pathname ===
            `/bills-of-materials/${deletedTemplate.id}/restore` &&
          init?.method === 'POST'
        ) {
          return jsonResponse(
            {
              message: `The original ${owner} slot is occupied.`,
              conflictingBillOfMaterials: {
                id: 'BOM-OCCUP2',
                name: 'Jackie replacement',
              },
            },
            { status: 409 },
          )
        }
        throw new Error(`Unexpected request: ${url.pathname}`)
      })

      seedStoredSession('admin')
      renderBillsOfMaterialsRoute()
      await includeDeletedBillsOfMaterials(user)
      await user.click(
        screen.getByRole('button', {
          name: `Actions for ${deletedTemplate.name}`,
        }),
      )
      await user.click(
        screen.getByRole('menuitem', { name: 'Restore Bill of Materials' }),
      )
      const dialog = screen.getByRole('dialog')
      expect(dialog).toHaveTextContent(
        productVariant
          ? 'Template · Chapel Train · PV-CHAPEL · Jackie'
          : 'Template · Jackie',
      )
      expect(dialog).toHaveTextContent(`reclaims its ${owner} slot`)
      await user.click(screen.getByRole('button', { name: 'Restore BOM' }))
      expect(await within(dialog).findByRole('alert')).toHaveTextContent(
        'Restore blocked by Jackie replacement.',
      )
      expect(
        within(dialog).getByRole('button', { name: 'Open Jackie replacement' }),
      ).toBeInTheDocument()
    },
  )

  it('does not create a typed restore conflict from an invalid 409 response', async () => {
    const user = userEvent.setup()
    const deletedTemplate = {
      ...billOfMaterialsFixture(),
      deletedAt: '2026-09-11T12:00:00.000Z',
      readOnlyReason: 'bom-deleted' as const,
    }
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = new URL(String(input))
      if (url.pathname === '/auth/me')
        return jsonResponse(sessionFixture('admin'))
      if (url.pathname === '/bills-of-materials' && init?.method === 'GET') {
        return jsonResponse(catalogResponse([deletedTemplate]))
      }
      if (
        url.pathname === `/bills-of-materials/${deletedTemplate.id}/restore` &&
        init?.method === 'POST'
      ) {
        return jsonResponse(
          {
            message: 'Restore conflict response was incomplete.',
            conflictingBillOfMaterials: { id: 42, name: '' },
          },
          { status: 409 },
        )
      }
      throw new Error(`Unexpected request: ${url.pathname}`)
    })

    seedStoredSession('admin')
    renderBillsOfMaterialsRoute()
    await includeDeletedBillsOfMaterials(user)
    await user.click(
      screen.getByRole('button', {
        name: `Actions for ${deletedTemplate.name}`,
      }),
    )
    await user.click(
      screen.getByRole('menuitem', { name: 'Restore Bill of Materials' }),
    )
    await user.click(screen.getByRole('button', { name: 'Restore BOM' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Restore conflict response was incomplete.',
    )
    expect(
      screen.queryByRole('button', { name: /^Open / }),
    ).not.toBeInTheDocument()
  })

  it('keeps the draft visible when authorization expires during Save', async () => {
    const user = userEvent.setup()
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = new URL(String(input))
      if (url.pathname === '/auth/me') return jsonResponse(sessionFixture())
      if (url.pathname === '/bills-of-materials' && init?.method === 'GET') {
        return jsonResponse(catalogResponse([]))
      }
      if (url.pathname === '/bills-of-materials' && init?.method === 'POST') {
        return jsonResponse(
          { message: 'Authentication is required.' },
          { status: 401 },
        )
      }
      throw new Error(`Unexpected request: ${url.pathname}`)
    })

    seedStoredSession()
    renderBillsOfMaterialsRoute()
    await screen.findByText('No Bills of Materials registered yet.')
    await user.click(screen.getByRole('button', { name: 'Create Template' }))
    await user.type(
      screen.getByRole('textbox', { name: 'BOM Name' }),
      'Preserved draft',
    )
    await user.click(screen.getByRole('button', { name: 'Save BOM' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Authentication is required.',
    )
    expect(screen.getByRole('textbox', { name: 'BOM Name' })).toHaveValue(
      'Preserved draft',
    )
    expect(
      screen.getByRole('heading', { name: 'Preserved draft' }),
    ).toBeInTheDocument()
  })
})

async function waitForRevisionNoticeToClose() {
  await waitFor(() =>
    expect(screen.queryByText('Reload latest version')).toBeNull(),
  )
}

async function returnToBuilderTab() {
  vi.setSystemTime(Date.now() + 31_000)
  await act(async () => {
    window.dispatchEvent(new Event('visibilitychange'))
    // Let both the HTTP response and the batched query notification reach React.
    await new Promise((resolve) => setTimeout(resolve, 0))
    await new Promise((resolve) => setTimeout(resolve, 0))
  })
}

async function includeDeletedBillsOfMaterials(
  user: ReturnType<typeof userEvent.setup>,
) {
  await user.click(await screen.findByRole('button', { name: 'Filter' }))
  const popover = screen.getByRole('dialog', { name: 'Table filters' })
  await user.click(
    within(popover).getByRole('button', { name: /Include deleted/ }),
  )
  await user.keyboard('{Escape}')
}

function mockCatalogRequests(
  respond: (url: URL) => Response | Promise<Response>,
  role: 'admin' | 'operator' = 'admin',
) {
  return vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
    const url = new URL(String(input))
    if (url.pathname === '/auth/me') return jsonResponse(sessionFixture(role))
    if (url.pathname === '/bills-of-materials') return respond(url)
    throw new Error(`Unexpected request: ${url.pathname}`)
  })
}

async function expectCatalogToast(message: string) {
  expect(await screen.findByText(message)).toBeVisible()
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  expect(
    screen.getAllByRole('button', { name: 'Dismiss notification' }),
  ).toHaveLength(1)
}

function renderBillsOfMaterialsRoute(
  initialEntry = '/app/bills-of-materials',
  queryRetry: boolean | number = false,
  staleTime = 0,
) {
  const router = createRouter({
    routeTree,
    history: createMemoryHistory({
      initialEntries: [initialEntry],
    }),
  })
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: queryRetry, retryDelay: 0, staleTime },
      mutations: { retry: false },
    },
  })
  return {
    queryClient,
    router,
    ...render(
      <QueryClientProvider client={queryClient}>
        <RouterProvider router={router} />
      </QueryClientProvider>,
    ),
  }
}

function seedStoredSession(role: 'admin' | 'operator' = 'operator') {
  localStorage.setItem(
    AUTH_SESSION_STORAGE_KEY,
    JSON.stringify(sessionFixture(role)),
  )
}

function sessionFixture(role: 'admin' | 'operator' = 'operator') {
  return {
    token: 'session-token',
    tokenType: 'Bearer' as const,
    expiresAt: '2026-09-09T12:00:00.000Z',
    user: {
      id: 1,
      email: `${role}@example.com`,
      role,
      active: true,
    },
  }
}

function billOfMaterialsFixture() {
  return {
    id: 'BOM-ABC234',
    kind: 'template' as const,
    name: 'Jackie base construction',
    description: 'Reusable starting point',
    product: null,
    productVariant: null,
    productionOrder: null,
    origin: null,
    deletedAt: null,
    descendantCount: 0,
    readOnlyReason: null,
    lineCount: 0,
    verifiedLineCount: 0,
    costProjection: unavailableProjection(),
    createdBy: { id: 1, email: 'operator@example.com' },
    createdAt: '2026-09-08T12:00:00.000Z',
    updatedAt: '2026-09-08T12:00:00.000Z',
    attentionCount: 0,
  }
}

function billOfMaterialsDetailFixture() {
  return {
    ...billOfMaterialsFixture(),
    lines: [
      {
        id: 'BML-SKRT23',
        constructionPiece: 'Outer skirt',
        materialId: 'M-0001',
        material: {
          id: 'M-0001',
          name: 'Ivory Silk Crepe',
          preferredSource: {
            id: 'S-0001',
            name: 'Italian Silk Crepe',
            vendor: 'Casa Tessile',
            vendorShadeOrDetail: 'Ivory 100',
            widthCentimeters: 140,
            landedUnitCostCents: 4200,
          },
        },
        materialQuantity: 3.125,
        patternSetId: null,
        patternSet: null,
        lineNote: 'Cut on grain',
        order: 0,
        completeness: 'complete' as const,
        verification: {
          status: 'verified' as const,
          verifiedBy: { id: 1, email: 'operator@example.com' },
          verifiedAt: '2026-09-08T12:00:00.000Z',
        },
        attention: [],
        costProjection: { amountCents: 13125, exclusionReason: null },
      },
    ],
    costProjection: {
      availability: 'complete' as const,
      amountCents: 13125,
      excludedLineCount: 0,
    },
  }
}

function productFixture() {
  return {
    id: 'P-JACKIE',
    name: 'Jackie',
    lifecycleStatus: 'finished' as const,
    productStatus: 'active' as const,
    productCategory: 'dress' as const,
    collection: null,
    createdAt: '2026-09-08T12:00:00.000Z',
    createdBy: { id: 1, email: 'operator@example.com' },
  }
}

function materialSearchFixture(
  includeSecond = false,
  includeUnavailable = false,
) {
  const items: Array<{
    id: string
    name: string
    materialColor: 'ivory' | 'champagne' | 'white'
    materialUse: 'base-fabric' | 'structure' | 'lace'
    preferredSource: {
      id: string
      name: string
      vendor: string
      vendorShadeOrDetail: string | null
      description: string | null
      widthCentimeters: number | null
      landedUnitCostCents: number | null
    }
    attention: Array<'source-needs-attention'>
  }> = [
    {
      id: 'M-0001',
      name: 'Ivory Silk Crepe',
      materialColor: 'ivory',
      materialUse: 'base-fabric',
      preferredSource: {
        id: 'S-0001',
        name: 'Italian Silk Crepe',
        vendor: 'Casa Tessile',
        vendorShadeOrDetail: 'Ivory 100',
        description: 'Silk crepe for bridal base fabric.',
        widthCentimeters: 140,
        landedUnitCostCents: 4200,
      },
      attention: [],
    },
  ]
  if (includeSecond) {
    items.push({
      id: 'M-0002',
      name: 'Champagne Structure Satin',
      materialColor: 'champagne',
      materialUse: 'structure',
      preferredSource: {
        id: 'S-0003',
        name: 'Structured Satin',
        vendor: 'Atelier Supply',
        vendorShadeOrDetail: null,
        description: null,
        widthCentimeters: 150,
        landedUnitCostCents: 0,
      },
      attention: [],
    })
  }
  if (includeUnavailable) {
    items.push({
      id: 'M-0003',
      name: 'White Chantilly Lace',
      materialColor: 'white',
      materialUse: 'lace',
      preferredSource: {
        id: 'S-0004',
        name: 'White Chantilly Lace',
        vendor: 'Dentelle House',
        vendorShadeOrDetail: null,
        description: null,
        widthCentimeters: 120,
        landedUnitCostCents: null,
      },
      attention: ['source-needs-attention'],
    })
  }
  return { items, hasMore: false }
}

function patternSetFixture() {
  return {
    id: 'PS-SKRT23',
    name: 'Skirt patterns',
    description: 'Floor-length configuration',
    status: 'active' as const,
    quantityProposals: [
      {
        assumedWidthCm: 140,
        quantityMeters: 3.25,
        evidenceNote: 'Marker study',
      },
      {
        assumedWidthCm: 150,
        quantityMeters: 2.875,
        evidenceNote: null,
      },
    ],
    createdBy: { id: 1, email: 'operator@example.com' },
    createdAt: '2026-09-08T15:00:00.000Z',
  }
}

function unavailableProjection() {
  return {
    availability: 'unavailable' as const,
    amountCents: null,
    excludedLineCount: 0,
  }
}

function catalogResponse(billsOfMaterials: unknown[]) {
  const available = billsOfMaterials.filter(
    (item) =>
      typeof item === 'object' &&
      item !== null &&
      'deletedAt' in item &&
      item.deletedAt === null,
  )
  const read = (item: unknown, key: string) =>
    typeof item === 'object' && item !== null && key in item
      ? item[key as keyof typeof item]
      : undefined

  return {
    billsOfMaterials,
    summary: {
      totalAvailable: available.length,
      templateCount: available.filter(
        (item) => read(item, 'kind') === 'template',
      ).length,
      implementationCount: available.filter(
        (item) => read(item, 'kind') === 'implementation',
      ).length,
      withUnverifiedLinesCount: available.filter((item) => {
        const lineCount = read(item, 'lineCount')
        const verifiedLineCount = read(item, 'verifiedLineCount')
        return (
          typeof lineCount === 'number' &&
          typeof verifiedLineCount === 'number' &&
          verifiedLineCount < lineCount
        )
      }).length,
    },
  }
}

function jsonResponse(body: unknown, init?: ResponseInit) {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
    ...init,
  })
}
