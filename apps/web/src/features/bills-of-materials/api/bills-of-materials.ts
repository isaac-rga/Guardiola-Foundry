import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
  type QueryClient,
} from '@tanstack/react-query'
import type {
  AssociateBillOfMaterialsTemplateProductRequest,
  BillOfMaterialsSummary,
  CreateBillOfMaterialsRequest,
  DeriveBillOfMaterialsTemplateRequest,
  ListBillsOfMaterialsQuery,
  ProductSummary,
  UpdateBillOfMaterialsRequest,
} from '@guardiola-foundry/shared-types'

import { listProducts } from '@/features/products/api/endpoints'
import { invalidateProductionOrderDetail } from '@/features/production-orders/api/queries'
import { billsOfMaterialsQueryKey } from './bills-of-materials-query-key'
import {
  BillOfMaterialsRequestError,
  associateBillOfMaterialsTemplateProduct,
  createBillOfMaterials,
  deleteBillOfMaterials,
  deriveBillOfMaterialsTemplate,
  getBillOfMaterials,
  listBillsOfMaterials,
  restoreBillOfMaterials,
  updateBillOfMaterials,
} from './endpoints'

const templateProductCandidatesQueryKey = [
  'bills-of-materials',
  'template-product-candidates',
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
    isSaving: mutation.isPending,
    saveError: mutation.error,
  }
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

export function useDeriveBillOfMaterialsTemplate(
  token: string,
  originId: string,
) {
  const queryClient = useQueryClient()
  const mutation = useMutation({
    mutationFn: (payload: DeriveBillOfMaterialsTemplateRequest) =>
      deriveBillOfMaterialsTemplate(token, originId, payload),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: billsOfMaterialsQueryKey }),
  })

  return {
    deriveTemplate: mutation.mutateAsync,
    isSaving: mutation.isPending,
    saveError: mutation.error,
  }
}

export function useTemplateProductCandidates(token: string, enabled: boolean) {
  const query = useQuery({
    queryKey: templateProductCandidatesQueryKey,
    enabled,
    queryFn: async () => {
      const [productsResponse, billsOfMaterialsResponse] = await Promise.all([
        listProducts(token),
        listBillsOfMaterials(token),
      ])
      const occupiedProductIds = new Set(
        billsOfMaterialsResponse.billsOfMaterials.flatMap((billOfMaterials) =>
          billOfMaterials.kind === 'template' && billOfMaterials.product
            ? [billOfMaterials.product.id]
            : [],
        ),
      )

      return productsResponse.products.filter(
        (product): product is ProductSummary =>
          product.productStatus === 'active' &&
          !product.deletedAt &&
          !occupiedProductIds.has(product.id),
      )
    },
  })

  return {
    candidates: query.data ?? [],
    isLoading: query.isLoading,
    loadError: query.error,
  }
}

export function useAssociateBillOfMaterialsTemplateProduct(
  token: string,
  billOfMaterialsId: string,
) {
  const queryClient = useQueryClient()
  const mutation = useMutation({
    mutationFn: (payload: AssociateBillOfMaterialsTemplateProductRequest) =>
      associateBillOfMaterialsTemplateProduct(
        token,
        billOfMaterialsId,
        payload,
      ),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: billsOfMaterialsQueryKey }),
  })

  return {
    associateProduct: mutation.mutateAsync,
    isAssociating: mutation.isPending,
    associationError: mutation.error,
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
