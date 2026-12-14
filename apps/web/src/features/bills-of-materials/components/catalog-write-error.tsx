import { AlertTriangleIcon } from 'lucide-react'
import type { ReactNode } from 'react'

import { Button } from '@/components/ui/button'
import { ApiRequestError } from '@/lib/api/transport'
import { catalogDestination } from './catalog-destination'
import { useCheckBomCatalog } from '../api/bills-of-materials'
import {
  BillOfMaterialsRequestError,
  BillOfMaterialsRestoreConflictError,
} from '../api/endpoints'

export function CatalogWriteError({
  error,
  id,
  token,
  copies = false,
  children,
}: {
  error: Error
  id: string
  token: string
  copies?: boolean
  children?: ReactNode
}) {
  const check = useCheckBomCatalog(token)
  const rejected =
    error instanceof BillOfMaterialsRestoreConflictError ||
    ((error instanceof ApiRequestError ||
      error instanceof BillOfMaterialsRequestError) &&
      error.status < 500 &&
      error.status !== 408)
  const matches = check.data?.billsOfMaterials.filter((bom) =>
    copies
      ? bom.origin?.id === id && (bom.product || bom.productVariant)
      : bom.id === id,
  )

  return (
    <div
      role="alert"
      className="flex items-start gap-2 rounded-2xl border border-destructive/20 bg-destructive/8 p-3 text-sm text-destructive"
    >
      <AlertTriangleIcon
        aria-hidden="true"
        className="mt-0.5 size-4 shrink-0"
      />
      <div className="min-w-0 wrap-anywhere">
        {rejected ? (
          (children ?? <p>{error.message}</p>)
        ) : (
          <>
            <p className="font-semibold">Could not confirm the change.</p>
            <p>Check the active catalog before trying again.</p>
            <Button
              type="button"
              variant="link"
              disabled={check.isPending}
              onClick={() => check.mutate()}
            >
              Check catalog
            </Button>
            {check.isError && (
              <p>Unable to check the catalog. Try checking again.</p>
            )}
            {matches?.length === 0 && (
              <p>No matching BOM in the active catalog.</p>
            )}
            {matches?.map((bom) => (
              <p key={bom.id}>
                {bom.name} · {bom.id}
                {bom.kind === 'template' && ` · ${catalogDestination(bom)}`}
              </p>
            ))}
          </>
        )}
      </div>
    </div>
  )
}
