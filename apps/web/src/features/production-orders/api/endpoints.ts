import type { SaveProductionOrderRequest } from '@guardiola-foundry/shared-types'
import {
  listProductionOrdersResponseSchema,
  unarchiveProductionOrderResponseSchema,
  productionOrderSchema,
  productionOrderDetailSchema,
} from '@guardiola-foundry/shared-validation'

import {
  ApiRequestError,
  getResponseErrorMessage,
  resolveApiUrl,
} from '@/lib/api/transport'

const productionOrdersPath = '/production-orders'

export type ProductionOrderView = 'active' | 'archived' | 'deleted'

export async function listProductionOrders(
  token: string,
  signal: AbortSignal,
  view: ProductionOrderView,
) {
  const body = await requestProductionOrders(
    token,
    view === 'active'
      ? productionOrdersPath
      : `${productionOrdersPath}?${view}=true`,
    {
      signal,
    },
  )
  return listProductionOrdersResponseSchema.parse(body)
}

export async function getProductionOrder(
  token: string,
  number: string,
  signal: AbortSignal,
) {
  const path = `${productionOrdersPath}/${encodeURIComponent(number)}`
  const body = await requestProductionOrders(token, path, { signal })
  return productionOrderDetailSchema.parse(body)
}

export async function saveProductionOrder(
  token: string,
  payload: SaveProductionOrderRequest,
  number?: number,
) {
  const path =
    number === undefined
      ? productionOrdersPath
      : `${productionOrdersPath}/${number}`
  const body = await requestProductionOrders(token, path, {
    method: number === undefined ? 'POST' : 'PUT',
    payload,
  })
  return number === undefined
    ? productionOrderSchema.parse(body)
    : productionOrderDetailSchema.parse(body)
}

export async function changeProductionOrderArchive(
  token: string,
  number: string,
  action: 'archive' | 'unarchive',
) {
  const body = await requestProductionOrders(
    token,
    `${productionOrdersPath}/${encodeURIComponent(number)}/${action}`,
    { method: 'POST' },
  )
  return action === 'archive'
    ? {
        order: productionOrderDetailSchema.parse(body),
        recoveredImplementation: null,
      }
    : unarchiveProductionOrderResponseSchema.parse(body)
}

export async function changeProductionOrderDeletion(
  token: string,
  number: number,
  action: 'delete' | 'restore',
) {
  const path = `${productionOrdersPath}/${number}`
  if (action === 'delete') {
    await requestProductionOrders(token, path, { method: 'DELETE' })
    return null
  }
  const body = await requestProductionOrders(token, `${path}/restore`, {
    method: 'POST',
  })
  return productionOrderDetailSchema.parse(body)
}

async function requestProductionOrders(
  token: string,
  path: string,
  {
    method = 'GET',
    payload,
    signal,
  }: {
    method?: 'GET' | 'POST' | 'PUT' | 'DELETE'
    payload?: SaveProductionOrderRequest
    signal?: AbortSignal
  },
) {
  const response = await fetch(resolveApiUrl(path), {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(payload && { 'Content-Type': 'application/json' }),
    },
    body: payload && JSON.stringify(payload),
    signal,
  })
  if (response.status === 204) return null
  const body: unknown = await response.json()
  if (!response.ok) {
    throw new ApiRequestError(
      getResponseErrorMessage(
        body,
        'Unable to complete the Production Order request.',
      ),
      response.status,
    )
  }
  return body
}
