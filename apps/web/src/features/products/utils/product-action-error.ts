import { ApiRequestError, isWriteRejection } from '@/lib/api/transport'

export function productActionError(
  error: unknown,
  action: 'activate' | 'delete' | 'restore',
  name: string,
  refresh: () => void,
) {
  if (isWriteRejection(error)) {
    return {
      type: 'error' as const,
      title: `Unable to ${action} ${name}.`,
      description: error.message,
    }
  }

  const result = { activate: 'activated', delete: 'deleted', restore: 'restored' }[action]
  return {
    type: 'error' as const,
    title: `Could not confirm whether ${name} was ${result}.`,
    description: error instanceof ApiRequestError
      ? error.message
      : 'Refresh to check the current status before trying again.',
    action: { label: 'Refresh', onClick: refresh },
  }
}
