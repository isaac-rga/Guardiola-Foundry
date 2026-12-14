import { useNotice } from '@/hooks/use-notice'
import { ApiRequestError, hasApiRequestStatus } from '@/lib/api/transport'
import { useChangeProductionOrderArchive } from './api/queries'
import { formatProductionOrderNumber } from './format-production-order-number'

export function useOrderArchiveAction(
  token: string,
  view: 'list' | 'order',
  refresh: () => void,
  onSuccess?: () => void,
) {
  const mutation = useChangeProductionOrderArchive(token)
  const notify = useNotice()

  function showError(
    number: string,
    action: 'archive' | 'unarchive',
    status?: number,
  ) {
    const formatted = formatProductionOrderNumber(Number(number))
    notify({
      type: 'error',
      title:
        status === 404 && view === 'list'
          ? `Order ${formatted} is no longer available in this list.`
          : `Could not confirm ${action} for order ${formatted}.`,
      description:
        status === 403
          ? `Ask an Admin to ${action} this order.`
          : `Refresh the ${view} to check the current order status.`,
      action:
        status === 403
          ? undefined
          : { label: `Refresh ${view}`, onClick: refresh },
    })
  }

  function change(number: string, action: 'archive' | 'unarchive') {
    mutation.mutate(
      { number, action },
      {
        onSuccess: ({ order, recoveredImplementation }) => {
          onSuccess?.()
          notify({
            type: 'success',
            title: `Production Order ${formatProductionOrderNumber(order.number)} ${order.archived ? 'archived' : 'unarchived'}.`,
            description: recoveredImplementation
              ? `Recovered BOM ${recoveredImplementation.name} (${recoveredImplementation.id}).`
              : undefined,
          })
        },
        onError: (error) => {
          if (!hasApiRequestStatus(error, 401))
            showError(
              number,
              action,
              error instanceof ApiRequestError ? error.status : undefined,
            )
        },
      },
    )
  }
  return {
    change,
    isPending: mutation.isPending,
    error: mutation.error,
  }
}
