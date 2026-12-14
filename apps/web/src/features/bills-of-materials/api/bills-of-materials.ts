import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
  type QueryClient,
} from '@tanstack/react-query'
import type {
  ApplyBillOfMaterialsTemplateRequest,
  AssociateBillOfMaterialsTemplateRequest,
  BillOfMaterialsSummary,
  CreateBillOfMaterialsRequest,
  DeriveBillOfMaterialsTemplateRequest,
  ListBillsOfMaterialsQuery,
  ProductSummary,
  UpdateBillOfMaterialsRequest,
} from '@guardiola-foundry/shared-types'

import {
  productListQueryPrefix,
  productVariantsQueryPrefix,
} from '@/features/products/query-keys'
import { useProductVariants } from '@/features/products/api/product-variants'
import { useProductList } from '@/features/products/api/products'
import { invalidateProductionOrderDetail } from '@/features/production-orders/api/queries'
import { billsOfMaterialsQueryKey } from './bills-of-materials-query-key'
import {
  BillOfMaterialsRequestError,
  applyBillOfMaterialsTemplate,
  associateBillOfMaterialsTemplate,
  createBillOfMaterials,
  deleteBillOfMaterials,
  deriveBillOfMaterialsTemplate,
  getBillOfMaterials,
  listBillsOfMaterials,
  restoreBillOfMaterials,
  updateBillOfMaterials,
} from './endpoints'

const templateSlotOccupancyQueryKey = [
  ...billsOfMaterialsQueryKey,
  'template-slot-occupancy',
] as const

export function useBillsOfMaterials(
  token: string,
  filters: ListBillsOfMaterialsQuery = {},
) {
  const queryClient = useQueryClient()
  const query = useQuery({
    queryKey: [...billsOfMaterialsQueryKey, filters],
    queryFn: () => listBillsOfMaterials(token, filters),
    placeholderData: keepPreviousData,
  })

  return {
    billsOfMaterials: query.data?.billsOfMaterials ?? [],
    summary: query.data?.summary ?? null,
    isLoading: query.isLoading,
    isFetching: query.isFetching,
    loadError: query.error,
    reload: query.refetch,
    recoverDefault: () =>
      queryClient.invalidateQueries({
        queryKey: [...billsOfMaterialsQueryKey, {}],
        exact: true,
        refetchType: 'all',
      }),
  }
}

export function useCheckBomCatalog(token: string, recordId?: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async () => {
      if (!recordId) return (await listBillsOfMaterials(token)).billsOfMaterials
      const current = await queryClient.fetchQuery({
        queryKey: [...billsOfMaterialsQueryKey, recordId],
        queryFn: () => getBillOfMaterials(token, recordId),
        staleTime: 0,
      })
      return [current]
    },
  })
}

export function useDeleteBillOfMaterials(token: string) {
  const queryClient = useQueryClient()
  const mutation = useMutation({
    mutationFn: ({
      id,
    }: Pick<BillOfMaterialsSummary, 'id' | 'productionOrder'>) =>
      deleteBillOfMaterials(token, id),
    onSuccess: (_, { productionOrder }) =>
      invalidateBillOfMaterialsAndOwner(queryClient, productionOrder?.number),
  })
  return {
    deleteBillOfMaterials: mutation.mutateAsync,
    isDeleting: mutation.isPending,
    error: mutation.error,
    reset: mutation.reset,
  }
}

export function useRestoreBillOfMaterials(token: string) {
  const queryClient = useQueryClient()
  const mutation = useMutation({
    mutationFn: (id: string) => restoreBillOfMaterials(token, id),
    onSuccess: ({ productionOrder }) =>
      invalidateBillOfMaterialsAndOwner(queryClient, productionOrder?.number),
  })
  return {
    restoreBillOfMaterials: mutation.mutateAsync,
    isRestoring: mutation.isPending,
    error: mutation.error,
    reset: mutation.reset,
  }
}

export function useCreateBillOfMaterials(token: string) {
  const queryClient = useQueryClient()
  const mutation = useMutation({
    mutationFn: (payload: CreateBillOfMaterialsRequest) =>
      createBillOfMaterials(token, payload),
    onSuccess: ({ productionOrder }) =>
      invalidateBillOfMaterialsAndOwner(queryClient, productionOrder?.number),
    onError: (error, payload) => {
      if (
        payload.kind === 'implementation' &&
        error instanceof BillOfMaterialsRequestError &&
        error.status === 409
      ) {
        return invalidateProductionOrderDetail(
          queryClient,
          payload.productionOrderNumber,
        )
      }
    },
  })

  return {
    createBillOfMaterials: mutation.mutateAsync,
    submittedName: mutation.variables?.name,
    isSaving: mutation.isPending,
    saveError: mutation.error,
  }
}

export function useSelectBomTemplate(token: string) {
  return useMutation({
    mutationFn: async (id: string) => {
      const template = await getBillOfMaterials(token, id)
      if (template.deletedAt || template.kind !== 'template') {
        throw new Error('Template is unavailable.')
      }
      return template
    },
  })
}

export function useBillOfMaterials(token: string, billOfMaterialsId: string) {
  return useQuery({
    queryKey: [...billsOfMaterialsQueryKey, billOfMaterialsId],
    queryFn: () => getBillOfMaterials(token, billOfMaterialsId),
  })
}

export function useUpdateBillOfMaterials(
  token: string,
  billOfMaterialsId: string,
) {
  const queryClient = useQueryClient()
  const mutation = useMutation({
    mutationFn: (payload: UpdateBillOfMaterialsRequest) =>
      updateBillOfMaterials(token, billOfMaterialsId, payload),
    onSuccess: async (billOfMaterials) => {
      queryClient.setQueryData(
        [...billsOfMaterialsQueryKey, billOfMaterialsId],
        billOfMaterials,
      )
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: billsOfMaterialsQueryKey,
          predicate: ({ queryKey }) => queryKey[1] !== billOfMaterialsId,
        }),
        invalidateProductionOrderDetail(
          queryClient,
          billOfMaterials.productionOrder?.number,
        ),
      ])
    },
  })

  return {
    updateBillOfMaterials: mutation.mutateAsync,
    isSaving: mutation.isPending,
    saveError: mutation.error,
    resetSaveError: mutation.reset,
  }
}

export function useApplyBillOfMaterialsTemplate(
  token: string,
  originId: string,
) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (payload: ApplyBillOfMaterialsTemplateRequest) =>
      applyBillOfMaterialsTemplate(token, originId, payload),
    onSuccess: ({ productionOrder }) =>
      invalidateBillOfMaterialsAndOwner(queryClient, productionOrder?.number),
    onError: (error, payload) => {
      if (
        error instanceof BillOfMaterialsRequestError &&
        error.status === 409
      ) {
        return invalidateProductionOrderDetail(
          queryClient,
          payload.productionOrderNumber,
        )
      }
    },
  })
}

export function useDeriveBillOfMaterialsTemplate(
  token: string,
  originId: string,
) {
  const queryClient = useQueryClient()
  const mutation = useMutation({
    mutationFn: (payload: DeriveBillOfMaterialsTemplateRequest) =>
      deriveBillOfMaterialsTemplate(token, originId, payload),
    onSuccess: async (_, { catalog }) => {
      const invalidations = [
        queryClient.invalidateQueries({ queryKey: billsOfMaterialsQueryKey }),
      ]
      if (catalog) {
        invalidations.push(
          queryClient.invalidateQueries({
            queryKey:
              catalog.kind === 'product'
                ? productListQueryPrefix
                : productVariantsQueryPrefix(catalog.productId),
          }),
        )
      }
      await Promise.all(invalidations)
    },
  })

  return {
    deriveTemplate: mutation.mutateAsync,
    isSaving: mutation.isPending,
    saveError: mutation.error,
    submittedCatalog: mutation.variables?.catalog,
    submittedName: mutation.variables?.name,
    clearSaveError: mutation.reset,
  }
}

export function useTemplateProductCandidates(token: string, enabled: boolean) {
  const products = useProductList(token, undefined, enabled)
  const occupancy = useQuery({
    queryKey: templateSlotOccupancyQueryKey,
    enabled,
    queryFn: async () => {
      const { billsOfMaterials } = await listBillsOfMaterials(token)
      const occupiedProductIds = new Set<string>()
      const occupiedVariantIds = new Set<string>()
      for (const template of billsOfMaterials) {
        if (template.kind !== 'template') continue
        if (template.product) occupiedProductIds.add(template.product.id)
        if (template.productVariant) {
          occupiedVariantIds.add(template.productVariant.id)
        }
      }

      return { occupiedProductIds, occupiedVariantIds }
    },
  })
  const activeProducts =
    enabled && occupancy.data
      ? (products.data?.products.filter(
          (product): product is ProductSummary =>
            product.productStatus === 'active' && !product.deletedAt,
        ) ?? [])
      : []

  return {
    candidates: activeProducts.filter(
      (product) => !occupancy.data?.occupiedProductIds.has(product.id),
    ),
    activeProducts,
    occupiedVariantIds: occupancy.data?.occupiedVariantIds,
    isLoading: products.isLoading || occupancy.isLoading,
    loadError: products.error ?? occupancy.error,
  }
}

export function useTemplateProductVariantCandidates(
  token: string,
  productId: string,
  occupiedVariantIds: ReadonlySet<string> | undefined,
) {
  const variants = useProductVariants(
    token,
    productId,
    Boolean(productId),
    false,
  )
  return {
    candidates: variants.variants.filter(
      (variant) =>
        variant.status === 'active' &&
        !variant.deletedAt &&
        !occupiedVariantIds?.has(variant.id),
    ),
    isLoading: variants.isLoading,
    loadError: variants.loadError,
  }
}

export function useAssociateBillOfMaterialsTemplate(
  token: string,
  billOfMaterialsId: string,
) {
  const queryClient = useQueryClient()
  const mutation = useMutation({
    mutationFn: (payload: AssociateBillOfMaterialsTemplateRequest) =>
      associateBillOfMaterialsTemplate(token, billOfMaterialsId, payload),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: billsOfMaterialsQueryKey }),
  })

  return {
    associateTemplate: mutation.mutateAsync,
    isAssociating: mutation.isPending,
    associationError: mutation.error,
    reset: mutation.reset,
  }
}

function invalidateBillOfMaterialsAndOwner(
  queryClient: QueryClient,
  productionOrderNumber?: number,
) {
  return Promise.all([
    queryClient.invalidateQueries({ queryKey: billsOfMaterialsQueryKey }),
    invalidateProductionOrderDetail(queryClient, productionOrderNumber),
  ])
}
