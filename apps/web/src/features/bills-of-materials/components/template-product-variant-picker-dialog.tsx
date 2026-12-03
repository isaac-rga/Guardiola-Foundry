import { useId, useState } from 'react'

import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  useTemplateProductCandidates,
  useTemplateProductVariantCandidates,
} from '../api/bills-of-materials'

export function TemplateProductVariantPickerDialog({
  error,
  isAssociating,
  onClose,
  onCloseAutoFocus,
  onSelect,
  token,
}: {
  error: Error | null
  isAssociating: boolean
  onClose: () => void
  onCloseAutoFocus: (event: Event) => void
  onSelect: (variantId: string) => void
  token: string
}) {
  const productFieldId = useId()
  const [productId, setProductId] = useState('')
  const products = useTemplateProductCandidates(token, true)
  const selectedProduct = products.activeProducts.find(
    (product) => product.id === productId,
  )
  const variants = useTemplateProductVariantCandidates(
    token,
    selectedProduct?.id ?? '',
    products.occupiedVariantIds,
  )

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
    >
      <DialogContent
        className="max-h-[calc(100dvh-2rem)] overflow-y-auto"
        onCloseAutoFocus={onCloseAutoFocus}
      >
        <DialogHeader>
          <DialogTitle>Choose Product Variant</DialogTitle>
          <DialogDescription>
            Select a Product, then choose the Variant this Template applies to.
          </DialogDescription>
        </DialogHeader>
        {products.isLoading ? (
          <p className="text-sm text-muted-foreground" role="status">
            Loading active Products...
          </p>
        ) : null}
        {products.loadError ? (
          <p role="alert">{products.loadError.message}</p>
        ) : null}
        {products.activeProducts.length > 0 ? (
          <div className="space-y-2">
            <Label htmlFor={productFieldId}>Product</Label>
            <Select
              disabled={isAssociating}
              value={productId}
              onValueChange={setProductId}
            >
              <SelectTrigger className="w-full" id={productFieldId}>
                <SelectValue placeholder="Choose a Product" />
              </SelectTrigger>
              <SelectContent position="popper">
                {products.activeProducts.map((product) => (
                  <SelectItem key={product.id} value={product.id}>
                    {product.name} · {product.id}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        ) : !products.isLoading && !products.loadError ? (
          <p className="text-sm text-muted-foreground" role="status">
            No active Products available.
          </p>
        ) : null}
        {variants.isLoading ? (
          <p className="text-sm text-muted-foreground" role="status">
            Loading eligible Product Variants...
          </p>
        ) : null}
        {variants.loadError ? (
          <p role="alert">{variants.loadError.message}</p>
        ) : null}
        {error ? <p role="alert">{error.message}</p> : null}
        {selectedProduct &&
        !variants.isLoading &&
        !variants.loadError &&
        variants.candidates.length === 0 ? (
          <p className="text-sm text-muted-foreground" role="status">
            No eligible Product Variants available.
          </p>
        ) : null}
        {variants.candidates.length > 0 ? (
          <ul
            aria-label="Eligible Product Variants"
            className="max-h-[50dvh] space-y-2 overflow-y-auto p-1"
          >
            {variants.candidates.map((variant) => (
              <li key={variant.id}>
                <Button
                  className="h-auto w-full justify-start py-3 text-left whitespace-normal"
                  disabled={isAssociating}
                  onClick={() => onSelect(variant.id)}
                  type="button"
                  variant="outline"
                >
                  {variant.name} · {variant.id}
                </Button>
              </li>
            ))}
          </ul>
        ) : null}
      </DialogContent>
    </Dialog>
  )
}
