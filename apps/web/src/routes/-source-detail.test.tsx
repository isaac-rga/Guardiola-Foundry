import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import {
  createMemoryHistory,
  createRouter,
  RouterProvider,
} from '@tanstack/react-router'
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { AUTH_SESSION_STORAGE_KEY } from '@/lib/auth/session-storage'
import { routeTree } from '../routeTree.gen'

describe('Source detail route', () => {
  afterEach(() => {
    cleanup()
    localStorage.clear()
    vi.restoreAllMocks()
  })

  it('shows the complete read-only Source record and active and historical Material usage', async () => {
    mockAuthenticatedSourceDetail(sourceDetailResponse())
    seedStoredSession('operator')

    renderSourceDetailRoute('/app/sources/S-0001')

    expect(
      await screen.findByRole('heading', { name: 'Italian Silk Crepe' }),
    ).toBeInTheDocument()
    expect(screen.getByText('S-0001')).toBeInTheDocument()
    expect(screen.getAllByText('Active')).toHaveLength(2)
    expect(screen.getByText('Complete')).toBeInTheDocument()

    const commercial = screen.getByRole('region', { name: 'Commercial data' })
    expect(commercial).toHaveTextContent('Casa Tessile')
    expect(commercial).toHaveTextContent('Crepe')
    expect(commercial).toHaveTextContent('Roll')
    expect(commercial).toHaveTextContent('Yard')
    expect(commercial).toHaveTextContent('USD 36.00')
    expect(commercial).toHaveTextContent('MX$42.00 / meter')
    expect(commercial).toHaveTextContent('July 1, 2026')

    const technical = screen.getByRole('region', { name: 'Technical data' })
    expect(technical).toHaveTextContent('100% silk')
    expect(technical).toHaveTextContent('120 g/m²')
    expect(technical).toHaveTextContent('140 cm')
    expect(technical).toHaveTextContent('Ivory 100')

    const costing = screen.getByRole('region', { name: 'Future costing inputs' })
    expect(costing).toHaveTextContent('These inputs do not recalculate Landed Unit Cost.')
    expect(costing).toHaveTextContent('USD $15.00 / kg')
    expect(costing).toHaveTextContent('IGI 15%')
    expect(costing).toHaveTextContent('IVA 16% fixed business rule')

    const materials = screen.getByRole('region', { name: 'Linked Materials' })
    const linkedMaterial = within(materials).getByRole('link', {
      name: 'Ivory Silk Crepe',
    })
    expect(linkedMaterial).toHaveAttribute('href', '/app/materials?materialId=M-0001')
    expect(linkedMaterial.querySelector('.lucide-arrow-right')).toBeInTheDocument()
    expect(within(materials).getByText('Champagne Crepe')).toBeInTheDocument()
    expect(within(materials).getByText('Preferred')).toBeInTheDocument()
    expect(within(materials).getByText('Alternate')).toBeInTheDocument()
    expect(within(materials).getByText('Historical')).toBeInTheDocument()

    expect(screen.getByRole('link', { name: 'Back to Sources' })).toHaveAttribute(
      'href',
      '/app/sources',
    )
    expect(screen.getByRole('link', { name: 'Edit Source' })).toHaveAttribute(
      'href',
      '/app/sources/S-0001/edit',
    )
    expect(screen.queryByRole('button', { name: /link|unlink|preferred/i })).not.toBeInTheDocument()
  })

  it('shows every affected Active Material before retiring an alternate Source', async () => {
    const user = userEvent.setup()
    const activeSource = sourceDetailResponse()
    activeSource.source.linkedMaterials[0].relationship = 'alternate'
    const retiredSource = sourceDetailResponse()
    retiredSource.source.sourceStatus = 'retired'
    retiredSource.source.linkedMaterials[0].relationship = 'alternate'
    retiredSource.source.linkedMaterials[0].relationshipStatus = 'historical'

    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = new URL(String(input))
      if (url.pathname === '/auth/me') return sessionResponse('operator')
      if (url.pathname === '/sources/S-0001' && init?.method === 'GET') {
        return jsonResponse(activeSource)
      }
      if (url.pathname === '/sources/S-0001' && init?.method === 'DELETE') {
        return jsonResponse(retiredSource)
      }
      if (url.pathname === '/currency-conversion-rate') {
        return jsonResponse({ state: 'missing' })
      }
      if (url.pathname === '/sources' && init?.method === 'GET') {
        return jsonResponse({ sources: [] })
      }
      throw new Error(`Unexpected request: ${url}`)
    })
    seedStoredSession('operator')

    renderSourceDetailRoute('/app/sources/S-0001')

    await user.click(await screen.findByRole('button', { name: 'Retire Source' }))

    const dialog = screen.getByRole('dialog', { name: 'Retire Italian Silk Crepe?' })
    expect(within(dialog).getByText('Ivory Silk Crepe')).toBeInTheDocument()
    expect(within(dialog).queryByText('Champagne Crepe')).not.toBeInTheDocument()
    expect(within(dialog).getByText('M-0001')).toBeInTheDocument()

    await user.click(within(dialog).getByRole('button', { name: 'Confirm retirement' }))

    expect(await screen.findByRole('heading', { name: 'Sources' })).toBeInTheDocument()
    expect(await screen.findByText('Source Italian Silk Crepe retired.')).toBeVisible()
    expect(screen.getAllByRole('button', { name: 'Dismiss notification' })).toHaveLength(1)
    await waitFor(() =>
      expect(screen.getByRole('link', { name: 'Create Source' })).toHaveFocus(),
    )
    expect(fetchSpy).toHaveBeenCalledWith(
      'http://localhost:3333/sources/S-0001',
      expect.objectContaining({
        method: 'DELETE',
        headers: expect.objectContaining({ Authorization: 'Bearer opaque-access-token' }),
      }),
    )
  })

  it('blocks known Preferred retirement and names the Active Materials requiring replacements', async () => {
    const user = userEvent.setup()
    const fetchSpy = mockAuthenticatedSourceDetail(sourceDetailResponse())
    seedStoredSession('operator')

    renderSourceDetailRoute('/app/sources/S-0001')

    await user.click(await screen.findByRole('button', { name: 'Retire Source' }))

    const dialog = screen.getByRole('dialog', { name: 'Retire Italian Silk Crepe?' })
    expect(within(dialog).getByText('Ivory Silk Crepe')).toBeInTheDocument()
    expect(within(dialog).getByText('Preferred')).toBeInTheDocument()
    expect(dialog).toHaveTextContent(
      'Assign eligible replacements for every Preferred relationship before retiring this Source.',
    )
    expect(within(dialog).getByRole('button', { name: 'Retirement blocked' })).toBeDisabled()
    expect(
      fetchSpy.mock.calls.some(([, init]) => init?.method === 'DELETE'),
    ).toBe(false)
  })

  it('keeps the retirement dialog open and shows newly affected Materials after a conflict', async () => {
    const user = userEvent.setup()
    const activeSource = sourceDetailResponse()
    activeSource.source.linkedMaterials[0].relationship = 'alternate'

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = new URL(String(input))
      if (url.pathname === '/auth/me') return sessionResponse('operator')
      if (url.pathname === '/sources/S-0001' && init?.method === 'GET') {
        return jsonResponse(activeSource)
      }
      if (url.pathname === '/sources/S-0001' && init?.method === 'DELETE') {
        return jsonResponse(
          {
            message:
              'Replace this Preferred Source for every affected Active Material before retiring it.',
            affectedMaterials: [{ id: 'M-0002', name: 'Champagne Structure Satin' }],
          },
          { status: 409 },
        )
      }
      throw new Error(`Unexpected request: ${url}`)
    })
    seedStoredSession('operator')

    renderSourceDetailRoute('/app/sources/S-0001')

    await user.click(await screen.findByRole('button', { name: 'Retire Source' }))
    const dialog = screen.getByRole('dialog', { name: 'Retire Italian Silk Crepe?' })
    await user.click(within(dialog).getByRole('button', { name: 'Confirm retirement' }))

    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      'Replace this Preferred Source for every affected Active Material before retiring it.',
    )
    expect(within(dialog).getByText('Champagne Structure Satin')).toBeInTheDocument()
    expect(within(dialog).getByText('M-0002')).toBeInTheDocument()
  })

  it('offers a status check inside the dialog after an uncertain retirement', async () => {
    const user = userEvent.setup()
    const active = sourceDetailResponse()
    active.source.linkedMaterials[0].relationship = 'alternate'
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = new URL(String(input))
      if (url.pathname === '/auth/me') return sessionResponse('admin')
      if (url.pathname === '/sources/S-0001' && init?.method === 'GET') {
        return jsonResponse(active)
      }
      if (url.pathname === '/sources/S-0001' && init?.method === 'DELETE') {
        return jsonResponse({ message: 'Service unavailable' }, { status: 503 })
      }
      throw new Error(`Unexpected request: ${url}`)
    })
    seedStoredSession('admin')
    renderSourceDetailRoute('/app/sources/S-0001')

    const trigger = await screen.findByRole('button', { name: 'Retire Source' })
    await user.click(trigger)
    const dialog = within(screen.getByRole('dialog'))
    await user.click(dialog.getByRole('button', { name: 'Confirm retirement' }))

    const alert = await dialog.findByRole('alert')
    expect(alert).toHaveTextContent('Could not confirm retirement')
    expect(within(alert).getByRole('link')).toHaveAttribute('href', '/app/sources/S-0001')
    await user.click(dialog.getByRole('button', { name: 'Cancel' }))
    await waitFor(() => expect(trigger).toHaveFocus())
  })

  it('shows the reason for a rejected restore in one notice', async () => {
    const user = userEvent.setup()
    const retired = sourceDetailResponse()
    retired.source.sourceStatus = 'retired'
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = new URL(String(input))
      if (url.pathname === '/auth/me') return sessionResponse('admin')
      if (url.pathname === '/sources/S-0001') return jsonResponse(retired)
      if (url.pathname === '/sources/S-0001/restore' && init?.method === 'POST') {
        return jsonResponse({ message: 'Source no longer exists.' }, { status: 404 })
      }
      throw new Error(`Unexpected request: ${url}`)
    })
    seedStoredSession('admin')
    renderSourceDetailRoute('/app/sources/S-0001')

    await user.click(await screen.findByRole('button', { name: 'Restore Source' }))

    expect(await screen.findByText('Could not restore Source Italian Silk Crepe.')).toBeVisible()
    expect(screen.getByText('Source no longer exists.')).toBeVisible()
    expect(screen.getByRole('button', { name: 'Dismiss notification' })).toBeVisible()
    expect(screen.getByText('Retired')).toBeVisible()
  })

  it('checks status after a lost restore response without restoring twice', async () => {
    const user = userEvent.setup()
    const detail = sourceDetailResponse()
    detail.source.sourceStatus = 'retired'
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = new URL(String(input))
      if (url.pathname === '/auth/me') return sessionResponse('admin')
      if (url.pathname === '/sources/S-0001' && init?.method === 'GET') {
        return jsonResponse(detail)
      }
      if (url.pathname === '/sources/S-0001/restore' && init?.method === 'POST') {
        detail.source.sourceStatus = 'active'
        throw new TypeError('Failed to fetch')
      }
      throw new Error(`Unexpected request: ${url}`)
    })
    seedStoredSession('admin')
    renderSourceDetailRoute('/app/sources/S-0001')

    await user.click(await screen.findByRole('button', { name: 'Restore Source' }))

    expect(await screen.findByText('Could not confirm restoration of Source Italian Silk Crepe.')).toBeVisible()
    expect(screen.getByText('Retired')).toBeVisible()
    await user.click(screen.getByRole('button', { name: 'Refresh Source' }))
    expect(await screen.findByRole('button', { name: 'Retire Source' })).toBeVisible()
    expect(fetchSpy.mock.calls.filter(([, init]) => init?.method === 'POST')).toHaveLength(1)
  })

  it('lets Admins restore a Retired Source without reinstating Preferred status', async () => {
    const user = userEvent.setup()
    const retiredSource = sourceDetailResponse()
    retiredSource.source.sourceStatus = 'retired'
    retiredSource.source.linkedMaterials[0].relationship = 'alternate'
    retiredSource.source.linkedMaterials[0].relationshipStatus = 'historical'
    const restoredSource = sourceDetailResponse()
    restoredSource.source.linkedMaterials[0].relationship = 'alternate'

    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = new URL(String(input))
      if (url.pathname === '/auth/me') return sessionResponse('admin')
      if (url.pathname === '/sources/S-0001' && init?.method === 'GET') {
        return jsonResponse(retiredSource)
      }
      if (url.pathname === '/sources/S-0001/restore' && init?.method === 'POST') {
        return jsonResponse(restoredSource)
      }
      throw new Error(`Unexpected request: ${url}`)
    })
    seedStoredSession('admin')

    renderSourceDetailRoute('/app/sources/S-0001')

    expect(await screen.findByText('Retired')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Edit Source' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Restore Source' }))

    expect(await screen.findByRole('link', { name: 'Edit Source' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Restore Source' })).not.toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'Linked Materials' })).toHaveTextContent('Alternate')
    expect(fetchSpy).toHaveBeenCalledWith(
      'http://localhost:3333/sources/S-0001/restore',
      expect.objectContaining({ method: 'POST' }),
    )
  })

  it('explains loading and permission-safe missing states with a route back to the catalog', async () => {
    let resolveDetailRequest!: (response: Response) => void
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input)
      if (url.endsWith('/auth/me')) return sessionResponse('operator')
      if (url.endsWith('/sources/S-9999') && init?.method === 'GET') {
        return await new Promise<Response>((resolve) => {
          resolveDetailRequest = resolve
        })
      }
      throw new Error(`Unexpected request: ${url}`)
    })
    seedStoredSession('operator')

    renderSourceDetailRoute('/app/sources/S-9999')

    expect(await screen.findByText('Loading Source detail...')).toBeInTheDocument()

    resolveDetailRequest(jsonResponse({ message: 'Source not found.' }, { status: 404 }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Source not found.')
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Return to the catalog or try this request again.',
    )
    expect(screen.getByRole('link', { name: 'Back to Sources' })).toHaveAttribute(
      'href',
      '/app/sources',
    )
  })

  it('recovers from a Source service error when the user retries', async () => {
    const user = userEvent.setup()
    let detailRequestCount = 0
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input)
      if (url.endsWith('/auth/me')) return sessionResponse('admin')
      if (url.endsWith('/sources/S-0001') && init?.method === 'GET') {
        detailRequestCount += 1
        return detailRequestCount === 1
          ? jsonResponse({ message: 'Source catalog unavailable.' }, { status: 503 })
          : jsonResponse(sourceDetailResponse())
      }
      throw new Error(`Unexpected request: ${url}`)
    })
    seedStoredSession('admin')

    renderSourceDetailRoute('/app/sources/S-0001')

    expect(await screen.findByRole('alert')).toHaveTextContent('Source catalog unavailable.')
    await user.click(screen.getByRole('button', { name: 'Try again' }))

    expect(
      await screen.findByRole('heading', { name: 'Italian Silk Crepe' }),
    ).toBeInTheDocument()
    await waitFor(() => expect(detailRequestCount).toBe(2))
  })
})

function renderSourceDetailRoute(initialEntry: string) {
  const router = createRouter({
    routeTree,
    history: createMemoryHistory({ initialEntries: [initialEntry] }),
  })
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })

  return render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  )
}

function mockAuthenticatedSourceDetail(body: unknown) {
  return vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
    const url = String(input)
    if (url.endsWith('/auth/me')) return sessionResponse('operator')
    if (url.endsWith('/sources/S-0001') && init?.method === 'GET') return jsonResponse(body)
    throw new Error(`Unexpected request: ${url}`)
  })
}

function sourceDetailResponse() {
  return {
    source: {
      id: 'S-0001',
      legacySourceId: 'SRC-100',
      name: 'Italian Silk Crepe',
      vendor: 'Casa Tessile',
      textileFamily: 'Crepe',
      purchasePresentation: 'roll',
      fixedPieceLength: null,
      purchaseUnit: 'yard',
      minimumPurchaseQuantity: 1,
      purchasePriceCents: 3600,
      priceDate: '2026-07-01',
      vendorCurrency: 'USD',
      landedUnitCostCents: 4200,
      sourceStatus: 'active',
      normalizedUnit: 'meter',
      vendorSku: 'CREPE-IVORY-01',
      url: 'https://vendor.example/italian-silk-crepe',
      description: 'Silk crepe for bridal base fabric.',
      manufacturer: 'Casa Tessile Mill',
      fiber: 'Silk',
      composition: '100% silk',
      gsmGramsPerSquareMeter: 120,
      widthCentimeters: 140,
      finish: 'Matte',
      weave: 'Crepe weave',
      presentationNotes: 'Rolled on a cardboard tube.',
      countryOfOrigin: 'Italy',
      comments: 'Complete fixture.',
      estimatedShippingUsdPerKilogramCents: 1500,
      igiPercentage: 15,
      ivaPercentage: 16,
      costNeedsAttention: false,
      dataNeedsAttention: false,
      vendorShades: [{ id: 1, nameOrCode: 'Ivory 100' }],
      linkedMaterials: [
        {
          id: 'M-0001',
          name: 'Ivory Silk Crepe',
          materialColor: 'ivory',
          materialUse: 'base-fabric',
          relationship: 'preferred',
          relationshipStatus: 'active',
          vendorShade: { id: 1, nameOrCode: 'Ivory 100' },
        },
        {
          id: 'M-0002',
          name: 'Champagne Crepe',
          materialColor: 'champagne',
          materialUse: 'base-fabric',
          relationship: 'alternate',
          relationshipStatus: 'historical',
          vendorShade: null,
        },
      ],
    },
  }
}

function sessionResponse(role: 'admin' | 'operator') {
  return jsonResponse({
    tokenType: 'Bearer',
    expiresAt: '2026-09-30T18:33:00.000Z',
    user: { id: 1, email: `${role}@example.com`, role, active: true },
  })
}

function jsonResponse(body: unknown, init?: ResponseInit) {
  return new Response(JSON.stringify(body), {
    status: init?.status ?? 200,
    headers: { 'Content-Type': 'application/json' },
  })
}

function seedStoredSession(role: 'admin' | 'operator') {
  localStorage.setItem(
    AUTH_SESSION_STORAGE_KEY,
    JSON.stringify({
      token: 'opaque-access-token',
      tokenType: 'Bearer',
      expiresAt: '2026-09-30T18:33:00.000Z',
      user: { id: 1, email: `${role}@example.com`, role, active: true },
    }),
  )
}
