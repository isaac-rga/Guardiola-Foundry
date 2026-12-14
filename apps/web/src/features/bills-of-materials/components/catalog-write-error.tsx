import { AlertTriangleIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import type { BillOfMaterialsDetail, BillOfMaterialsSummary } from '@guardiola-foundry/shared-types'

import { Button } from '@/components/ui/button'
import { isWriteRejection } from '@/lib/api/transport'
import { catalogDestination } from './catalog-destination'
import { useCheckBomCatalog } from '../api/bills-of-materials'
import { BillOfMaterialsRestoreConflictError } from '../api/endpoints'

export function CatalogWriteError({
  error,
  token,
  children,
  recordId,
  ...target
}: {
  error: Error
  token: string
  recordId?: string
  children?: ReactNode
} & (
  | { id: string; copies?: boolean }
  | { match: (bom: BillOfMaterialsSummary) => boolean }
)) {
  const check = useCheckBomCatalog(token, recordId)
  const rejected =
    error instanceof BillOfMaterialsRestoreConflictError ||
    isWriteRejection(error)
  const matches = check.data?.filter((bom) =>
    'match' in target
      ? target.match(bom)
      : target.copies
        ? bom.origin?.id === target.id && (bom.product || bom.productVariant)
        : bom.id === target.id,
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
            <p>
              Check the {recordId ? 'saved BOM' : 'active catalog'} before
              trying again.
            </p>
            <Button
              type="button"
              variant="link"
              disabled={check.isPending}
              onClick={() => check.mutate()}
            >
              {recordId ? 'Check saved BOM' : 'Check catalog'}
            </Button>
            {check.isError && (
              <p>
                Unable to check the {recordId ? 'BOM' : 'catalog'}. Try checking
                again.
              </p>
            )}
            {matches?.length === 0 && (
              <p>No matching BOM in the active catalog.</p>
            )}
            {matches?.map((bom) => (
              <SavedBom key={bom.id} bom={bom} />
            ))}
          </>
        )}
      </div>
    </div>
  )
}

function SavedBom({ bom }: { bom: BillOfMaterialsSummary | BillOfMaterialsDetail }) {
  return (
    <div className="space-y-1">
      <p>
        {bom.name} · {bom.id}
        {bom.kind === 'template' && ` · ${catalogDestination(bom)}`}
      </p>
      {'lines' in bom && (
        <>
          <p>Last saved {new Date(bom.updatedAt).toLocaleString()}</p>
          <p>{bom.description ?? 'No description'}</p>
          {bom.lines.length === 0 && <p>No saved lines.</p>}
          <ol className="list-decimal pl-5">
            {bom.lines.map((line) => (
              <li key={line.id}>
                {line.constructionPiece} · {line.material?.name ?? 'No Material'} ·{' '}
                {line.materialQuantity === null ? 'No quantity' : `${line.materialQuantity} m`} ·{' '}
                {line.patternSet?.name ?? 'No Pattern Set'} · {line.verification.status}
                {line.lineNote && ` · ${line.lineNote}`}
              </li>
            ))}
          </ol>
        </>
      )}
    </div>
  )
}
