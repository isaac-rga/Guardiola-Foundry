import { RotateCcwIcon, Trash2Icon } from 'lucide-react'
import type { BillOfMaterialsSummary } from '@guardiola-foundry/shared-types'

import { Button } from '@/components/ui/button'
import { formatProductionOrderNumber } from '@/features/production-orders/format-production-order-number'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { CatalogWriteError } from './catalog-write-error'
import { BillOfMaterialsRestoreConflictError } from '../api/endpoints'

export function BillOfMaterialsMutationDialog({
  action,
  error,
  isPending,
  onCloseAutoFocus,
  onConfirm,
  onOpenBillOfMaterials,
  onOpenChange,
  target,
  token,
}: {
  action: 'delete' | 'restore'
  error: Error | null
  isPending: boolean
  onCloseAutoFocus: (event: Event) => void
  onConfirm: () => void
  onOpenBillOfMaterials: (id: string) => void
  onOpenChange: (open: boolean) => void
  token: string
  target: BillOfMaterialsSummary | null
}) {
  const restoring = action === 'restore'
  const productionOrder = target?.productionOrder
  const productVariant = target?.productVariant
  const slot = productionOrder
    ? 'Production Order slot'
    : productVariant
      ? 'Product Variant slot'
      : target?.product
        ? 'Product slot'
        : null
  const slotEffect = slot
    ? ` and ${restoring ? 'reclaims' : 'releases'} its ${slot}`
    : ''
  const templateOwner = productVariant
    ? `${productVariant.name} · ${productVariant.id} · ${productVariant.product.name}`
    : target?.product?.name ?? 'Standalone'
  const conflict =
    error instanceof BillOfMaterialsRestoreConflictError
      ? error.conflictingBillOfMaterials
      : null

  return (
    <Dialog open={target !== null} onOpenChange={onOpenChange}>
      <DialogContent onCloseAutoFocus={onCloseAutoFocus}>
        <DialogHeader>
          <DialogTitle>
            {restoring ? 'Restore' : 'Delete'}{' '}
            {target?.name ?? 'Bill of Materials'}?
          </DialogTitle>
          <DialogDescription>
            {restoring
              ? `Restoring makes this BOM available again${slotEffect}.`
              : `This removes the BOM from normal views${slotEffect}. Its independent descendants remain available.`}
          </DialogDescription>
        </DialogHeader>
        <div className="rounded-xl border border-border/70 bg-muted/20 px-4 py-3 text-sm">
          <p className="font-medium">{target?.name}</p>
          <p className="mt-1 text-xs text-muted-foreground">
            {target?.kind === 'template'
              ? `Template · ${templateOwner}`
              : productionOrder
                ? `Implementation · ${formatProductionOrderNumber(productionOrder.number)} · ${productionOrder.name}`
                : null}
          </p>
          {!restoring && target && target.descendantCount > 0 ? (
            <p className="mt-3 text-xs text-muted-foreground">
              {target.descendantCount}{' '}
              {target.descendantCount === 1
                ? 'descendant retains'
                : 'descendants retain'}{' '}
              this BOM as Origin.
            </p>
          ) : null}
        </div>
        {error && target ? (
          <CatalogWriteError error={error} token={token} id={target.id}>
            <p>{error.message}</p>
            {conflict ? (
              <Button
                type="button"
                variant="link"
                onClick={() => onOpenBillOfMaterials(conflict.id)}
              >
                Open {conflict.name}
              </Button>
            ) : null}
          </CatalogWriteError>
        ) : null}
        <DialogFooter>
          <DialogClose asChild>
            <Button type="button" variant="outline">
              Cancel
            </Button>
          </DialogClose>
          <Button
            disabled={isPending}
            onClick={onConfirm}
            type="button"
            variant={restoring ? 'default' : 'destructive'}
          >
            {restoring ? <RotateCcwIcon /> : <Trash2Icon />}
            {isPending
              ? 'Working...'
              : restoring
                ? 'Restore BOM'
                : 'Delete BOM'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
