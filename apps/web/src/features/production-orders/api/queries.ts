import {
  useMutation,
  useQuery,
  useQueryClient,
  type QueryClient,
} from '@tanstack/react-query'
import type { SaveProductionOrderRequest } from '@guardiola-foundry/shared-types'

import { billsOfMaterialsQueryKey } from '@/features/bills-of-materials/api/bills-of-materials-query-key'

import {
  getProductionOrder,
  listProductionOrders,
  saveProductionOrder,
} from './endpoints'

const productionOrderListKey = ['production-orders', 'list'] as const
const productionOrderDetailPrefix = ['production-orders', 'detail'] as const

function productionOrderDetailKey(number: string) {
  return [...productionOrderDetailPrefix, number] as const
}

export function useProductionOrderList(token: string) {
  return useQuery({
    queryKey: productionOrderListKey,
    queryFn: ({ signal }) => listProductionOrders(token, signal),
  })
}

export function useProductionOrderDetail(token: string, number: string) {
  return useQuery({
    queryKey: productionOrderDetailKey(number),
    queryFn: ({ signal }) => getProductionOrder(token, number, signal),
  })
}

export function useSaveProductionOrder(token: string, number?: number) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (payload: SaveProductionOrderRequest) =>
      saveProductionOrder(token, payload, number),
    onSuccess: async (order) => {
      if (number !== undefined) {
        const queryKey = productionOrderDetailKey(String(order.number))
        // A detail refresh started before the edit can still return the previous values.
        await queryClient.cancelQueries({ queryKey, exact: true })
        queryClient.setQueryData(queryKey, order)
        await queryClient.cancelQueries({ queryKey: billsOfMaterialsQueryKey })
        await queryClient.invalidateQueries({
          queryKey: billsOfMaterialsQueryKey,
        })
      }
      const list = { queryKey: productionOrderListKey, exact: true }
      // Invalidation can reuse an initial list request that started before the save.
      await queryClient.cancelQueries(list)
      await queryClient.invalidateQueries(list)
    },
  })
}

export async function invalidateProductionOrderDetail(
  queryClient: QueryClient,
  number?: number,
) {
  if (number === undefined) return
  const queryKey = productionOrderDetailKey(String(number))
  await queryClient.cancelQueries({ queryKey })
  await queryClient.invalidateQueries({ queryKey })
}
