import { Link } from '@tanstack/react-router'
import { CircleAlert } from 'lucide-react'

import { ApiRequestError, isWriteRejection } from '@/lib/api/transport'

export function ProductWriteError({
  error,
  action,
  productId,
}: {
  error: unknown
  action: string
  productId?: string
}) {
  return (
    <div
      role="alert"
      className="flex gap-2 rounded-xl border border-destructive/20 bg-destructive/10 p-3 text-sm text-destructive"
    >
      <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      {isWriteRejection(error) ? error.message : (
        <div>
          <p className="font-semibold">Could not confirm {action}.</p>
          {error instanceof ApiRequestError ? <p>{error.message}</p> : null}
          {productId ? (
            <Link
              to="/app/products/$productId"
              params={{ productId }}
              target="_blank"
              rel="noopener"
              className="underline"
            >
              Check Product in a new tab
            </Link>
          ) : (
            <Link to="/app/products" target="_blank" rel="noopener" className="underline">
              Check Products in a new tab
            </Link>
          )}{' '}
          before trying again.
        </div>
      )}
    </div>
  )
}
