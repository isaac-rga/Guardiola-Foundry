import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { SaveProductionOrderRequest } from '@guardiola-foundry/shared-types'

import {
  getProductionOrder,
  listProductionOrders,
  saveProductionOrder,
} from './endpoints'

const productionOrderListKey = ['production-orders', 'list'] as const

function productionOrderDetailKey(number: string) {
  return ['production-orders', 'detail', number] as const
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
      }
      const list = { queryKey: productionOrderListKey, exact: true }
      // Invalidation can reuse an initial list request that started before the save.
      await queryClient.cancelQueries(list)
      await queryClient.invalidateQueries(list)
    },
  })
}
