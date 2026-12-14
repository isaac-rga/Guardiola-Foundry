import {
  createProductRequestSchema,
  createProductVariantRequestSchema,
  getProductResponseSchema,
  inactivateProductRequestSchema,
  listProductVariantsResponseSchema,
  listProductsResponseSchema,
  productDetailSchema,
  productSummarySchema,
  productVariantSchema,
  updateProductRequestSchema,
  updateProductVariantRequestSchema,
} from '@guardiola-foundry/shared-validation'
import type {
  CreateProductRequest,
  CreateProductVariantRequest,
  GetProductResponse,
  InactivateProductRequest,
  ListProductsQuery,
  ListProductsResponse,
  ListProductVariantsResponse,
  ProductDetail,
  ProductSummary,
  ProductVariant,
  UpdateProductRequest,
  UpdateProductVariantRequest,
} from '@guardiola-foundry/shared-types'

import {
  ApiRequestError,
  getResponseErrorMessage,
  resolveApiUrl,
} from '@/lib/api/transport'

export type UpdateProductInput = UpdateProductRequest & {
  imageFile?: File | null
  removeImage?: boolean
}

export async function listProducts(
  token: string,
  options?: ListProductsQuery
): Promise<ListProductsResponse> {
  const url = new URL(resolveApiUrl('/products'), window.location.origin)

  if (options?.includeDeleted) {
    url.searchParams.set('includeDeleted', 'true')
  }

  if (options?.search) {
    url.searchParams.set('search', options.search)
  }

  const response = await fetch(url.toString(), {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${token}`,
    },
  })

  const body = await response.json()

  if (!response.ok) {
    throw new ApiRequestError(
      getResponseErrorMessage(body, 'Unable to load products.'),
      response.status,
    )
  }

  return listProductsResponseSchema.parse(body)
}

export async function createProduct(
  token: string,
  payload: CreateProductRequest
): Promise<ProductSummary> {
  const response = await fetch(resolveApiUrl('/products'), {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(createProductRequestSchema.parse(payload)),
  })

  const body = await response.json()

  if (!response.ok) {
    throw new ApiRequestError(
      getResponseErrorMessage(body, 'Unable to create product.'),
      response.status,
    )
  }

  return productSummarySchema.parse(body)
}

export async function getProduct(token: string, productId: string): Promise<GetProductResponse> {
  const response = await fetch(resolveApiUrl(`/products/${productId}`), {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${token}`,
    },
  })

  const body = await response.json()

  if (!response.ok) {
    throw new Error(getResponseErrorMessage(body, 'Unable to load product.'))
  }

  return getProductResponseSchema.parse(body)
}

export async function updateProduct(
  token: string,
  productId: string,
  payload: UpdateProductInput
): Promise<ProductDetail> {
  const parsedPayload = updateProductRequestSchema.parse(payload)
  const formData = new FormData()

  formData.set('name', parsedPayload.name)
  formData.set('shortDescription', parsedPayload.shortDescription ?? '')
  formData.set('lifecycleStatus', parsedPayload.lifecycleStatus)
  formData.set('productCategory', parsedPayload.productCategory ?? '')
  formData.set('collectionId', parsedPayload.collectionId === null ? '' : `${parsedPayload.collectionId}`)

  if (payload.removeImage) {
    formData.set('removeImage', 'true')
  }

  if (payload.imageFile) {
    formData.set('image', payload.imageFile)
  }

  const response = await fetch(resolveApiUrl(`/products/${productId}`), {
    method: 'PUT',
    headers: {
      Authorization: `Bearer ${token}`,
    },
    body: formData,
  })

  const body = await response.json()

  if (!response.ok) {
    throw new ApiRequestError(
      getResponseErrorMessage(body, 'Unable to save product changes.'),
      response.status,
    )
  }

  return productDetailSchema.parse(body)
}

export async function activateProduct(token: string, productId: string): Promise<ProductDetail> {
  const response = await fetch(resolveApiUrl(`/products/${productId}/activate`), {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
    },
  })
  const body = await response.json()

  if (!response.ok) {
    throw new ApiRequestError(
      getResponseErrorMessage(body, 'Unable to activate Product.'),
      response.status,
    )
  }

  return productDetailSchema.parse(body)
}

export async function inactivateProduct(
  token: string,
  productId: string,
  payload: InactivateProductRequest
): Promise<ProductDetail> {
  const response = await fetch(resolveApiUrl(`/products/${productId}/inactivate`), {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(inactivateProductRequestSchema.parse(payload)),
  })
  const body = await response.json()

  if (!response.ok) {
    throw new ApiRequestError(
      getResponseErrorMessage(body, 'Unable to inactivate Product.'),
      response.status,
    )
  }

  return productDetailSchema.parse(body)
}

export async function deleteProduct(token: string, productId: string): Promise<void> {
  const response = await fetch(resolveApiUrl(`/products/${productId}`), {
    method: 'DELETE',
    headers: {
      Authorization: `Bearer ${token}`,
    },
  })

  if (response.status === 204) {
    return
  }

  const body = await response.json()

  if (!response.ok) {
    throw new ApiRequestError(
      getResponseErrorMessage(body, 'Unable to delete product.'),
      response.status,
    )
  }
}

export async function restoreProduct(token: string, productId: string): Promise<void> {
  const response = await fetch(resolveApiUrl(`/products/${productId}/restore`), {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
    },
  })

  if (response.status === 204) {
    return
  }

  const body = await response.json()

  if (!response.ok) {
    throw new ApiRequestError(
      getResponseErrorMessage(body, 'Unable to restore product.'),
      response.status,
    )
  }
}

export async function listProductVariants(
  token: string,
  productId: string,
  options?: { includeDeleted?: boolean }
): Promise<ListProductVariantsResponse> {
  const url = new URL(resolveApiUrl(`/products/${productId}/variants`), window.location.origin)

  if (options?.includeDeleted) {
    url.searchParams.set('includeDeleted', 'true')
  }

  const response = await fetch(url.toString(), {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${token}`,
    },
  })
  const body = await response.json()

  if (!response.ok) {
    throw new ApiRequestError(
      getResponseErrorMessage(body, 'Unable to load Product Variants.'),
      response.status,
    )
  }

  return listProductVariantsResponseSchema.parse(body)
}

export async function createProductVariant(
  token: string,
  productId: string,
  payload: CreateProductVariantRequest
): Promise<ProductVariant> {
  const response = await fetch(resolveApiUrl(`/products/${productId}/variants`), {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(createProductVariantRequestSchema.parse(payload)),
  })
  const body = await response.json()

  if (!response.ok) {
    throw new ApiRequestError(
      getResponseErrorMessage(body, 'Unable to add Product Variant.'),
      response.status,
    )
  }

  return productVariantSchema.parse(body)
}

export async function updateProductVariant(
  token: string,
  productId: string,
  variantId: string,
  payload: UpdateProductVariantRequest
): Promise<ProductVariant> {
  const response = await fetch(resolveApiUrl(`/products/${productId}/variants/${variantId}`), {
    method: 'PUT',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(updateProductVariantRequestSchema.parse(payload)),
  })
  const body = await response.json()

  if (!response.ok) {
    throw new ApiRequestError(
      getResponseErrorMessage(body, 'Unable to save Product Variant.'),
      response.status,
    )
  }

  return productVariantSchema.parse(body)
}

export async function deleteProductVariant(
  token: string,
  productId: string,
  variantId: string
): Promise<void> {
  const response = await fetch(resolveApiUrl(`/products/${productId}/variants/${variantId}`), {
    method: 'DELETE',
    headers: {
      Authorization: `Bearer ${token}`,
    },
  })

  if (response.status === 204) {
    return
  }

  const body = await response.json()

  throw new ApiRequestError(
    getResponseErrorMessage(body, 'Unable to delete Product Variant.'),
    response.status,
  )
}

export async function restoreProductVariant(
  token: string,
  productId: string,
  variantId: string
): Promise<ProductVariant> {
  const response = await fetch(
    resolveApiUrl(`/products/${productId}/variants/${variantId}/restore`),
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
      },
    }
  )
  const body = await response.json()

  if (!response.ok) {
    throw new ApiRequestError(
      getResponseErrorMessage(body, 'Unable to restore Product Variant.'),
      response.status,
    )
  }

  return productVariantSchema.parse(body)
}
