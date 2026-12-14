import type {
  AssociateBillOfMaterialsTemplateRequest,
  BillOfMaterialsReadOnlyReason,
} from '@guardiola-foundry/shared-types'
import { useRef, useState } from 'react'
import { MoreHorizontalIcon } from 'lucide-react'

import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { useAssociateBillOfMaterialsTemplate } from '../api/bills-of-materials'
import { catalogDestination } from './catalog-destination'
import { CatalogWriteError } from './catalog-write-error'
import { TemplateProductPickerDialog } from './template-product-scope'
import { TemplateProductVariantPickerDialog } from './template-product-variant-picker-dialog'

export function BillOfMaterialsActions({
  billOfMaterialsId,
  billOfMaterialsName,
  canAssociateTemplate,
  isAdmin,
  isDeleted,
  readOnlyReason,
  onAssociated,
  onDelete,
  onEdit,
  onRestore,
  onDeriveTemplate,
  token,
}: {
  billOfMaterialsId: string
  billOfMaterialsName: string
  canAssociateTemplate: boolean
  isAdmin: boolean
  isDeleted: boolean
  readOnlyReason: BillOfMaterialsReadOnlyReason
  onAssociated: (title: string) => void
  onDelete: (trigger: HTMLButtonElement | null) => void
  onDeriveTemplate: () => void
  onEdit: () => void
  onRestore: (trigger: HTMLButtonElement | null) => void
  token: string
}) {
  const actionsTrigger = useRef<HTMLButtonElement>(null)
  const [picker, setPicker] = useState<'product' | 'variant' | null>(null)
  const association = useAssociateBillOfMaterialsTemplate(
    token,
    billOfMaterialsId,
  )

  const orderUnavailable =
    readOnlyReason === 'production-order-archived' ||
    readOnlyReason === 'production-order-deleted'

  function openPicker(nextPicker: 'product' | 'variant') {
    association.reset()
    setPicker(nextPicker)
  }

  async function associate(payload: AssociateBillOfMaterialsTemplateRequest) {
    try {
      const template = await association.associateTemplate(payload)
      setPicker(null)
      onAssociated(
        `${template.name} associated with ${catalogDestination(template)}.`,
      )
    } catch {
      // Keep the picker open so the Operator can see the error and choose again.
    }
  }

  const error = association.associationError && (
    <CatalogWriteError
      error={association.associationError}
      token={token}
      id={billOfMaterialsId}
    />
  )

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            aria-label={`Actions for ${billOfMaterialsName}`}
            ref={actionsTrigger}
            size="icon-sm"
            type="button"
            variant="ghost"
          >
            <MoreHorizontalIcon />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-52">
          <DropdownMenuItem onSelect={onEdit}>
            {readOnlyReason
              ? 'View Bill of Materials'
              : 'Edit Bill of Materials'}
          </DropdownMenuItem>
          {!isDeleted ? (
            <DropdownMenuItem onSelect={onDeriveTemplate}>
              Derive Template
            </DropdownMenuItem>
          ) : null}
          {canAssociateTemplate ? (
            <>
              <DropdownMenuItem onSelect={() => openPicker('product')}>
                Associate Product
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => openPicker('variant')}>
                Associate Product Variant
              </DropdownMenuItem>
            </>
          ) : null}
          {isDeleted && isAdmin && !orderUnavailable ? (
            <DropdownMenuItem
              onSelect={() => onRestore(actionsTrigger.current)}
            >
              Restore Bill of Materials
            </DropdownMenuItem>
          ) : null}
          {!isDeleted && !orderUnavailable ? (
            <DropdownMenuItem
              onSelect={() => onDelete(actionsTrigger.current)}
              variant="destructive"
            >
              Delete Bill of Materials
            </DropdownMenuItem>
          ) : null}
        </DropdownMenuContent>
      </DropdownMenu>
      <TemplateProductPickerDialog
        onCloseAutoFocus={(event) => {
          event.preventDefault()
          actionsTrigger.current?.focus()
        }}
        error={error}
        isAssociating={association.isAssociating}
        open={picker === 'product'}
        token={token}
        onOpenChange={(open) => {
          if (!open) setPicker(null)
        }}
        onSelect={(product) => void associate({ productId: product.id })}
      />
      {picker === 'variant' ? (
        <TemplateProductVariantPickerDialog
          error={error}
          isAssociating={association.isAssociating}
          onClose={() => setPicker(null)}
          onCloseAutoFocus={(event) => {
            event.preventDefault()
            actionsTrigger.current?.focus()
          }}
          onSelect={(productVariantId) => void associate({ productVariantId })}
          token={token}
        />
      ) : null}
    </>
  )
}
