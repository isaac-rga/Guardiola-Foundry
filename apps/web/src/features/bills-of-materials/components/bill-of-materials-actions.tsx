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
import { TemplateProductPickerDialog } from './template-product-scope'
import { TemplateProductVariantPickerDialog } from './template-product-variant-picker-dialog'

export function BillOfMaterialsActions({
  billOfMaterialsId,
  billOfMaterialsName,
  canAssociateTemplate,
  isAdmin,
  isDeleted,
  readOnlyReason,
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
  onDelete: () => void
  onDeriveTemplate: () => void
  onEdit: () => void
  onRestore: () => void
  token: string
}) {
  const actionsTrigger = useRef<HTMLButtonElement>(null)
  const [picker, setPicker] = useState<'product' | 'variant' | null>(null)
  const [announcement, setAnnouncement] = useState('')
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
      const destination = template.productVariant ?? template.product
      setPicker(null)
      if (destination)
        setAnnouncement(`Template associated with ${destination.name}.`)
    } catch {
      // Keep the picker open so the Operator can see the error and choose again.
    }
  }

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
            <DropdownMenuItem onSelect={onRestore}>
              Restore Bill of Materials
            </DropdownMenuItem>
          ) : null}
          {!isDeleted && !orderUnavailable ? (
            <DropdownMenuItem onSelect={onDelete} variant="destructive">
              Delete Bill of Materials
            </DropdownMenuItem>
          ) : null}
        </DropdownMenuContent>
      </DropdownMenu>
      <TemplateProductPickerDialog
        error={association.associationError}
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
          error={association.associationError}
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
      <span aria-atomic="true" aria-live="polite" className="sr-only">
        {announcement}
      </span>
    </>
  )
}
