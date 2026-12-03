import type { BillOfMaterialsDetail } from '@guardiola-foundry/shared-types'
import { useState } from 'react'

import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import {
  useBillsOfMaterials,
  useSelectBomTemplate,
} from '../api/bills-of-materials'

interface TemplatePickerProps {
  token: string
  onSelect: (template: BillOfMaterialsDetail) => void
}

export function TemplatePicker(props: TemplatePickerProps) {
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button type="button" size="sm" variant="outline">
          From template
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Choose a BOM Template</DialogTitle>
          <DialogDescription>
            Search by Template, Product, or Variant.
          </DialogDescription>
        </DialogHeader>
        <TemplateResults {...props} />
      </DialogContent>
    </Dialog>
  )
}

function TemplateResults({ token, onSelect }: TemplatePickerProps) {
  const selection = useSelectBomTemplate(token)
  const [search, setSearch] = useState('')
  const { billsOfMaterials, isFetching, loadError } = useBillsOfMaterials(
    token,
    { kind: 'template', search: search.trim() },
  )
  return (
    <>
      <Input
        type="search"
        aria-label="Search Templates"
        value={search}
        onChange={(event) => setSearch(event.target.value)}
      />
      {selection.error && <p role="alert">{selection.error.message}</p>}
      {loadError ? (
        <p role="alert">{loadError.message}</p>
      ) : isFetching ? (
        <p role="status">Loading Templates…</p>
      ) : billsOfMaterials.length ? (
        <ul className="max-h-72 space-y-1 overflow-y-auto">
          {billsOfMaterials.map((template) => (
            <li key={template.id}>
              <Button
                type="button"
                variant="ghost"
                className="h-auto w-full flex-col items-start whitespace-normal text-left"
                disabled={selection.isPending}
                onClick={() =>
                  selection.mutate(template.id, { onSuccess: onSelect })
                }
              >
                <span>{template.name}</span>
                <span className="text-xs text-muted-foreground">
                  {template.productVariant
                    ? `Variant · ${template.productVariant.product.name} / ${template.productVariant.name}`
                    : template.product
                      ? `Product · ${template.product.name}`
                      : 'Standalone'}
                </span>
              </Button>
            </li>
          ))}
        </ul>
      ) : (
        <p role="status">No matching Templates.</p>
      )}
    </>
  )
}
