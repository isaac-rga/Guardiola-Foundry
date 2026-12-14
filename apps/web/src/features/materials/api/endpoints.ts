import {
  getMaterialResponseSchema,
  linkMaterialSourceRequestSchema,
  linkMaterialSourceResponseSchema,
  listMaterialsResponseSchema,
  replacePreferredSourceRequestSchema,
  replacePreferredSourceResponseSchema,
  searchMaterialsResponseSchema,
  unlinkMaterialSourceResponseSchema,
} from '@guardiola-foundry/shared-validation'
import type {
  GetMaterialResponse,
  LinkMaterialSourceRequest,
  LinkMaterialSourceResponse,
  ListMaterialsQuery,
  ListMaterialsResponse,
  ReplacePreferredSourceRequest,
  ReplacePreferredSourceResponse,
  SearchMaterialsResponse,
  UnlinkMaterialSourceResponse,
} from '@guardiola-foundry/shared-types'

import {
  ApiRequestError,
  getResponseErrorMessage,
  resolveApiUrl,
} from '@/lib/api/transport'

export async function listMaterials(
  token: string,
  filters: ListMaterialsQuery,
  signal?: AbortSignal,
): Promise<ListMaterialsResponse> {
  const searchParams = new URLSearchParams()
  if (filters.search) searchParams.set('search', filters.search)
  if (filters.materialColor)
    searchParams.set('materialColor', filters.materialColor)
  if (filters.materialUse) searchParams.set('materialUse', filters.materialUse)

  const query = searchParams.toString()
  const response = await fetch(
    resolveApiUrl(`/materials${query ? `?${query}` : ''}`),
    {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${token}`,
      },
      signal,
    },
  )

  const body = await response.json()

  if (!response.ok) {
    throw new ApiRequestError(
      getResponseErrorMessage(body, 'Unable to load materials.'),
      response.status,
    )
  }

  return listMaterialsResponseSchema.parse(body)
}

export async function searchMaterials(
  token: string,
  search: string,
  signal?: AbortSignal,
): Promise<SearchMaterialsResponse> {
  const url = new URL(
    resolveApiUrl('/materials/search'),
    window.location.origin,
  )
  url.searchParams.set('search', search)
  const response = await fetch(url, {
    method: 'GET',
    headers: { Authorization: `Bearer ${token}` },
    signal,
  })
  const body = await response.json()

  if (!response.ok) {
    throw new ApiRequestError(
      getResponseErrorMessage(body, 'Unable to search Materials.'),
      response.status,
    )
  }

  return searchMaterialsResponseSchema.parse(body)
}

export async function getMaterial(
  token: string,
  materialId: string,
): Promise<GetMaterialResponse> {
  const response = await fetch(
    resolveApiUrl(`/materials/${encodeURIComponent(materialId)}`),
    {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${token}`,
      },
    },
  )
  const body = await response.json()

  if (!response.ok) {
    throw new Error(getResponseErrorMessage(body, 'Unable to load Material.'))
  }

  return getMaterialResponseSchema.parse(body)
}

export async function linkMaterialSource(
  token: string,
  materialId: string,
  payload: LinkMaterialSourceRequest,
): Promise<LinkMaterialSourceResponse> {
  const response = await fetch(
    resolveApiUrl(`/materials/${encodeURIComponent(materialId)}/sources`),
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(linkMaterialSourceRequestSchema.parse(payload)),
    },
  )
  const body = await response.json()

  if (!response.ok) {
    throw new ApiRequestError(
      getResponseErrorMessage(body, 'Unable to link Source to Material.'),
      response.status,
    )
  }

  return linkMaterialSourceResponseSchema.parse(body)
}

export async function unlinkMaterialSource(
  token: string,
  materialId: string,
  sourceId: string,
): Promise<UnlinkMaterialSourceResponse> {
  const response = await fetch(
    resolveApiUrl(
      `/materials/${encodeURIComponent(materialId)}/sources/${encodeURIComponent(sourceId)}`,
    ),
    {
      method: 'DELETE',
      headers: {
        Authorization: `Bearer ${token}`,
      },
    },
  )
  const body = await response.json()

  if (!response.ok) {
    throw new ApiRequestError(
      getResponseErrorMessage(body, 'Unable to unlink Source from Material.'),
      response.status,
    )
  }

  return unlinkMaterialSourceResponseSchema.parse(body)
}

export async function replacePreferredSource(
  token: string,
  materialId: string,
  payload: ReplacePreferredSourceRequest,
): Promise<ReplacePreferredSourceResponse> {
  const response = await fetch(
    resolveApiUrl(
      `/materials/${encodeURIComponent(materialId)}/preferred-source`,
    ),
    {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(replacePreferredSourceRequestSchema.parse(payload)),
    },
  )
  const body = await response.json()

  if (!response.ok) {
    throw new ApiRequestError(
      getResponseErrorMessage(body, 'Unable to replace the Preferred Source.'),
      response.status,
    )
  }

  return replacePreferredSourceResponseSchema.parse(body)
}
