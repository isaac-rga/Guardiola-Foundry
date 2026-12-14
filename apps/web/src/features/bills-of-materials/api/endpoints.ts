import {
  applyBillOfMaterialsTemplateRequestSchema,
  associateBillOfMaterialsTemplateProductRequestSchema,
  associateBillOfMaterialsTemplateProductVariantRequestSchema,
  billOfMaterialsDetailSchema,
  billOfMaterialsRestoreConflictResponseSchema,
  createBillOfMaterialsRequestSchema,
  deriveBillOfMaterialsTemplateRequestSchema,
  listBillsOfMaterialsResponseSchema,
  updateBillOfMaterialsRequestSchema,
} from '@guardiola-foundry/shared-validation'
import type {
  ApplyBillOfMaterialsTemplateRequest,
  AssociateBillOfMaterialsTemplateRequest,
  BillOfMaterialsDetail,
  BillOfMaterialsRestoreConflictResponse,
  CreateBillOfMaterialsRequest,
  DeriveBillOfMaterialsTemplateRequest,
  ListBillsOfMaterialsQuery,
  ListBillsOfMaterialsResponse,
  UpdateBillOfMaterialsRequest,
} from '@guardiola-foundry/shared-types'

import {
  ApiRequestError,
  getResponseErrorMessage,
  resolveApiUrl,
} from '@/lib/api/transport'

export class BillOfMaterialsRequestError extends Error {
  readonly fieldErrors: Record<string, string[]>
  readonly status: number
  readonly deleted: boolean
  readonly currentUpdatedAt?: string

  constructor(
    message: string,
    fieldErrors: Record<string, string[]>,
    status: number,
    deleted = false,
    currentUpdatedAt?: string,
  ) {
    super(message)
    this.name = 'BillOfMaterialsRequestError'
    this.fieldErrors = fieldErrors
    this.status = status
    this.deleted = deleted
    if (status === 409 && !deleted) this.currentUpdatedAt = currentUpdatedAt
  }
}

export class BillOfMaterialsRestoreConflictError extends Error {
  readonly conflictingBillOfMaterials: BillOfMaterialsRestoreConflictResponse['conflictingBillOfMaterials']

  constructor(
    conflictingBillOfMaterials: BillOfMaterialsRestoreConflictResponse['conflictingBillOfMaterials'],
  ) {
    super(`Restore blocked by ${conflictingBillOfMaterials.name}.`)
    this.conflictingBillOfMaterials = conflictingBillOfMaterials
  }
}

export async function listBillsOfMaterials(
  token: string,
  filters: ListBillsOfMaterialsQuery = {},
): Promise<ListBillsOfMaterialsResponse> {
  const url = new URL(
    resolveApiUrl('/bills-of-materials'),
    window.location.origin,
  )
  if (filters.search) url.searchParams.set('search', filters.search)
  if (filters.kind) url.searchParams.set('kind', filters.kind)
  if (filters.includeDeleted) url.searchParams.set('includeDeleted', 'true')
  const response = await fetch(url.toString(), {
    method: 'GET',
    headers: { Authorization: `Bearer ${token}` },
  })
  const body = await response.json()
  if (!response.ok) {
    throw new ApiRequestError(
      getResponseErrorMessage(body, 'Unable to load Bills of Materials.'),
      response.status,
    )
  }
  return listBillsOfMaterialsResponseSchema.parse(body)
}

export async function deleteBillOfMaterials(
  token: string,
  id: string,
): Promise<void> {
  const response = await fetch(resolveApiUrl(`/bills-of-materials/${id}`), {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` },
  })
  if (!response.ok) {
    const body = await response.json()
    throw new ApiRequestError(
      getResponseErrorMessage(body, 'Unable to delete the Bill of Materials.'),
      response.status,
    )
  }
}

export async function restoreBillOfMaterials(
  token: string,
  id: string,
): Promise<BillOfMaterialsDetail> {
  const response = await fetch(
    resolveApiUrl(`/bills-of-materials/${id}/restore`),
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    },
  )
  const body = await response.json()
  if (!response.ok) {
    const conflict =
      billOfMaterialsRestoreConflictResponseSchema.safeParse(body)
    if (response.status === 409 && conflict.success) {
      throw new BillOfMaterialsRestoreConflictError(
        conflict.data.conflictingBillOfMaterials,
      )
    }
    throw new ApiRequestError(
      getResponseErrorMessage(body, 'Unable to restore the Bill of Materials.'),
      response.status,
    )
  }
  return billOfMaterialsDetailSchema.parse(body)
}

export async function associateBillOfMaterialsTemplate(
  token: string,
  billOfMaterialsId: string,
  payload: AssociateBillOfMaterialsTemplateRequest,
): Promise<BillOfMaterialsDetail> {
  const isVariant = typeof payload.productVariantId === 'string'
  const destination = isVariant ? 'product-variant' : 'product'
  const requestBody = isVariant
    ? associateBillOfMaterialsTemplateProductVariantRequestSchema.parse(payload)
    : associateBillOfMaterialsTemplateProductRequestSchema.parse(payload)
  const response = await fetch(
    resolveApiUrl(`/bills-of-materials/${billOfMaterialsId}/${destination}`),
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(requestBody),
    },
  )
  const body = await response.json()
  if (!response.ok) {
    throw new ApiRequestError(
      getResponseErrorMessage(
        body,
        isVariant
          ? 'Unable to associate the Product Variant.'
          : 'Unable to associate the Product.',
      ),
      response.status,
    )
  }
  return billOfMaterialsDetailSchema.parse(body)
}

export async function createBillOfMaterials(
  token: string,
  payload: CreateBillOfMaterialsRequest,
): Promise<BillOfMaterialsDetail> {
  const response = await fetch(resolveApiUrl('/bills-of-materials'), {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(createBillOfMaterialsRequestSchema.parse(payload)),
  })
  const body = await response.json()
  if (!response.ok) {
    throw new BillOfMaterialsRequestError(
      getResponseErrorMessage(body, 'Unable to save the Bill of Materials.'),
      readFieldErrors(body),
      response.status,
    )
  }
  return billOfMaterialsDetailSchema.parse(body)
}

export async function applyBillOfMaterialsTemplate(
  token: string,
  originId: string,
  payload: ApplyBillOfMaterialsTemplateRequest,
): Promise<BillOfMaterialsDetail> {
  const response = await fetch(
    resolveApiUrl(`/bills-of-materials/${originId}/implementations`),
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(
        applyBillOfMaterialsTemplateRequestSchema.parse(payload),
      ),
    },
  )
  const body = await response.json()
  if (!response.ok) {
    throw new BillOfMaterialsRequestError(
      getResponseErrorMessage(body, 'Unable to apply the BOM Template.'),
      readFieldErrors(body),
      response.status,
    )
  }
  return billOfMaterialsDetailSchema.parse(body)
}

export async function deriveBillOfMaterialsTemplate(
  token: string,
  originId: string,
  payload: DeriveBillOfMaterialsTemplateRequest,
): Promise<BillOfMaterialsDetail> {
  const response = await fetch(
    resolveApiUrl(`/bills-of-materials/${originId}/templates`),
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(
        deriveBillOfMaterialsTemplateRequestSchema.parse(payload),
      ),
    },
  )
  const body = await response.json()
  if (!response.ok) {
    throw new BillOfMaterialsRequestError(
      getResponseErrorMessage(body, 'Unable to derive the BOM Template.'),
      readFieldErrors(body),
      response.status,
    )
  }
  return billOfMaterialsDetailSchema.parse(body)
}

export async function getBillOfMaterials(
  token: string,
  billOfMaterialsId: string,
): Promise<BillOfMaterialsDetail> {
  const response = await fetch(
    resolveApiUrl(`/bills-of-materials/${billOfMaterialsId}`),
    {
      method: 'GET',
      headers: { Authorization: `Bearer ${token}` },
    },
  )
  const body = await response.json()
  if (!response.ok) {
    throw new Error(
      getResponseErrorMessage(body, 'Unable to load the Bill of Materials.'),
    )
  }
  return billOfMaterialsDetailSchema.parse(body)
}

export async function updateBillOfMaterials(
  token: string,
  billOfMaterialsId: string,
  payload: UpdateBillOfMaterialsRequest,
): Promise<BillOfMaterialsDetail> {
  const response = await fetch(
    resolveApiUrl(`/bills-of-materials/${billOfMaterialsId}`),
    {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(updateBillOfMaterialsRequestSchema.parse(payload)),
    },
  )
  const body = await response.json()
  if (!response.ok) {
    throw new BillOfMaterialsRequestError(
      getResponseErrorMessage(body, 'Unable to save the Bill of Materials.'),
      readFieldErrors(body),
      response.status,
      body?.deleted === true,
      typeof body?.currentUpdatedAt === 'string' &&
        Number.isFinite(Date.parse(body.currentUpdatedAt))
        ? body.currentUpdatedAt
        : undefined,
    )
  }
  return billOfMaterialsDetailSchema.parse(body)
}

function readFieldErrors(body: unknown): Record<string, string[]> {
  if (
    typeof body !== 'object' ||
    body === null ||
    !('errors' in body) ||
    typeof body.errors !== 'object' ||
    body.errors === null
  ) {
    return {}
  }

  return Object.fromEntries(
    Object.entries(body.errors).filter(
      (entry): entry is [string, string[]] =>
        Array.isArray(entry[1]) &&
        entry[1].every((message) => typeof message === 'string'),
    ),
  )
}
