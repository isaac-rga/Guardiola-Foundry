import { useId, useState } from 'react'
import { AlertTriangleIcon } from 'lucide-react'
import { useForm, useWatch } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { saveImplementationToCatalogRequestSchema } from '@guardiola-foundry/shared-validation'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog'
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { useProductList } from '@/features/products/api/products'
import { useDeriveBillOfMaterialsTemplate } from '../api/bills-of-materials'
import { BillOfMaterialsRequestError } from '../api/endpoints'

export function SaveImplementationToCatalog({
  originId,
  token,
  disabled,
}: {
  originId: string
  token: string
  disabled: boolean
}) {
  const [open, setOpen] = useState(false)
  const [announcement, setAnnouncement] = useState('')
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button type="button" variant="outline" disabled={disabled}>
          Save as product or variant
        </Button>
      </DialogTrigger>
      {open && (
        <CatalogForm
          originId={originId}
          token={token}
          onSaved={(message) => {
            setAnnouncement(message)
            setOpen(false)
          }}
        />
      )}
      {announcement && (
        <p role="status" className="text-sm">
          {announcement}
        </p>
      )}
    </Dialog>
  )
}

function CatalogForm({
  originId,
  token,
  onSaved,
}: {
  originId: string
  token: string
  onSaved: (message: string) => void
}) {
  const id = useId()
  const form = useForm({
    resolver: zodResolver(saveImplementationToCatalogRequestSchema),
    defaultValues: { name: '', catalog: { kind: 'product', name: '' } },
  })
  const kind = useWatch({ control: form.control, name: 'catalog.kind' })
  const products = useProductList(token, undefined, kind === 'variant')
  const activeProducts =
    products.data?.products.filter(
      (product) => product.productStatus === 'active' && !product.deletedAt,
    ) ?? []
  const mutation = useDeriveBillOfMaterialsTemplate(token, originId)
  const duplicateCatalog =
    mutation.saveError instanceof BillOfMaterialsRequestError &&
    mutation.saveError.status === 422 &&
    mutation.saveError.fieldErrors['catalog.name']?.length
      ? mutation.submittedCatalog
      : null
  const submit = form.handleSubmit(async (payload) => {
    try {
      const template = await mutation.deriveTemplate(payload)
      const variant = template.productVariant
      const association = variant
        ? `Variant ${variant.name} of ${variant.product.name}`
        : `Product ${template.product!.name}`
      onSaved(`${template.name} saved to ${association}.`)
    } catch {
      // Keep the form open with the server error and the Operator's entries.
    }
  })
  return (
    <DialogContent
      onEscapeKeyDown={(event) => {
        if (mutation.isSaving) event.preventDefault()
      }}
      onInteractOutside={(event) => {
        if (mutation.isSaving) event.preventDefault()
      }}
      showCloseButton={!mutation.isSaving}
    >
      <DialogHeader>
        <DialogTitle>
          <span id={id}>Save as product or variant</span>
        </DialogTitle>
        <DialogDescription>
          Create a catalog record with its own Template from this
          Implementation.
        </DialogDescription>
      </DialogHeader>
      <Form {...form}>
        <form aria-labelledby={id} onSubmit={submit} className="space-y-4">
          <fieldset disabled={mutation.isSaving} className="space-y-4">
            <legend className="sr-only">Catalog destination</legend>
            <RadioGroup
              aria-label="Catalog destination"
              value={kind}
              onValueChange={(value) => {
                const name = form.getValues('catalog.name')
                form.setValue(
                  'catalog',
                  value === 'variant'
                    ? { kind: 'variant', name, productId: '' }
                    : { kind: 'product', name },
                )
                form.clearErrors('catalog')
                if (mutation.saveError) mutation.clearSaveError()
              }}
              className="flex gap-4"
            >
              {(['product', 'variant'] as const).map((value) => (
                <div className="flex items-center gap-2" key={value}>
                  <RadioGroupItem id={id + value} value={value} />
                  <Label htmlFor={id + value}>
                    {value === 'product' ? 'Product' : 'Variant'}
                  </Label>
                </div>
              ))}
            </RadioGroup>
            {kind === 'variant' && (
              <FormField
                control={form.control}
                name="catalog.productId"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Existing Product</FormLabel>
                    <Select
                      value={field.value}
                      onValueChange={(value) => {
                        field.onChange(value)
                        if (duplicateCatalog?.kind === 'variant')
                          mutation.clearSaveError()
                      }}
                      disabled={!activeProducts.length}
                    >
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder="Choose a Product" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {activeProducts.map((product) => (
                          <SelectItem key={product.id} value={product.id}>
                            {product.name} · {product.id}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    {products.error ? (
                      <p role="alert">{products.error.message}</p>
                    ) : !activeProducts.length ? (
                      <p role="status">
                        {products.isLoading
                          ? 'Loading Products...'
                          : 'No active Products available.'}
                      </p>
                    ) : null}
                    <FormMessage />
                  </FormItem>
                )}
              />
            )}
            <FormField
              control={form.control}
              name="catalog.name"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>
                    {kind === 'product' ? 'Product name' : 'Variant name'}
                  </FormLabel>
                  <FormControl>
                    <Input
                      {...field}
                      required
                      onChange={(event) => {
                        field.onChange(event)
                        if (duplicateCatalog) mutation.clearSaveError()
                      }}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="name"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Template name</FormLabel>
                  <FormControl>
                    <Input {...field} required />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            {mutation.saveError && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-2xl border border-destructive/20 bg-destructive/8 p-3 text-sm text-destructive"
              >
                <AlertTriangleIcon
                  aria-hidden="true"
                  className="mt-0.5 size-4 shrink-0"
                />
                {duplicateCatalog ? (
                  <div className="min-w-0">
                    <p className="font-semibold wrap-anywhere">
                      “{duplicateCatalog.name}” already exists
                      {duplicateCatalog.kind === 'variant' &&
                        ' for this product'}
                    </p>
                    <p>
                      Enter a different {duplicateCatalog.kind} name to save to
                      the catalog.
                    </p>
                  </div>
                ) : (
                  <p>{mutation.saveError.message}</p>
                )}
              </div>
            )}
            <Button
              type="submit"
              disabled={
                mutation.isSaving ||
                (kind === 'variant' && !activeProducts.length)
              }
            >
              {mutation.isSaving ? 'Saving...' : 'Save to catalog'}
            </Button>
          </fieldset>
        </form>
      </Form>
    </DialogContent>
  )
}
