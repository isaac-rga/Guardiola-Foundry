import { zodResolver } from '@hookform/resolvers/zod'
import { useRef, useState } from 'react'
import { useForm } from 'react-hook-form'

import { StatusBadge } from '@/components/app/status-badge'
import { TableFilters } from '@/components/app/table-filters'
import { ProductWriteError } from '@/features/products/components/product-write-error'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog'
import { productActionError } from '@/features/products/utils/product-action-error'
import { useNotice } from '@/hooks/use-notice'
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { hasApiRequestStatus } from '@/lib/api/transport'
import { updateProductVariantRequestSchema } from '@guardiola-foundry/shared-validation'
import type {
  ProductDetail,
  ProductVariant,
  ProductVariantStatus,
  UpdateProductVariantRequest
} from '@guardiola-foundry/shared-types'

const defaultFormValues: UpdateProductVariantRequest = {
  name: '',
  status: 'active'
}

export function ProductVariantsCard({
  includeDeleted,
  isAdmin,
  isChangingAvailability,
  isLoading,
  isSaving,
  isUpdating,
  loadError,
  onDelete,
  onIncludeDeletedChange,
  onRecoverDefault,
  onRefresh,
  onRestore,
  onSave,
  onSignInAgain,
  product,
  variants,
}: {
  includeDeleted: boolean
  isAdmin: boolean
  isChangingAvailability: boolean
  isLoading: boolean
  isSaving: boolean
  isUpdating: boolean
  loadError: Error | null
  onDelete: (variantId: string) => Promise<void>
  onIncludeDeletedChange: (includeDeleted: boolean) => void
  onRecoverDefault: () => void
  onRefresh: () => void
  onRestore: (variantId: string) => Promise<ProductVariant>
  onSave: (input: {
    currentVariant: ProductVariant | null
    values: UpdateProductVariantRequest
  }) => Promise<ProductVariant>
  onSignInAgain: () => void
  product: ProductDetail
  variants: ProductVariant[]
}) {
  const notify = useNotice()
  const [isDialogOpen, setIsDialogOpen] = useState(false)
  const [editingVariant, setEditingVariant] = useState<ProductVariant | null>(null)
  const [submissionError, setSubmissionError] = useState<unknown>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const feedbackRef = useRef<HTMLParagraphElement>(null)
  const [feedbackMessage, setFeedbackMessage] = useState<string | null>(null)
  const [deleteError, setDeleteError] = useState<unknown>(null)
  const [variantPendingDeletion, setVariantPendingDeletion] = useState<ProductVariant | null>(null)
  const form = useForm<UpdateProductVariantRequest>({
    resolver: zodResolver(updateProductVariantRequestSchema),
    defaultValues: defaultFormValues
  })
  const onSubmit = form.handleSubmit(async (values) => {
    setSubmissionError(null)
    setFeedbackMessage(null)

    try {
      const savedVariant = await onSave({ currentVariant: editingVariant, values })

      notify({
        type: 'success',
        title: editingVariant ? `Saved ${savedVariant.name}.` : `Added ${savedVariant.name}.`
      })
      setIsDialogOpen(false)
      setEditingVariant(null)
      form.reset(defaultFormValues)
    } catch (error) {
      setSubmissionError(error)
    }
  })
  const isProductActive = product.productStatus === 'active'
  const isForbidden = hasApiRequestStatus(loadError, 403)
  const isUnauthorized = hasApiRequestStatus(loadError, 401)
  const nonDeletedVariantCount = variants.filter((variant) => !variant.deletedAt).length

  return (
    <>
      <Card className="rounded-[1.75rem]">
        <CardHeader className="flex flex-col items-start justify-between gap-4 sm:flex-row">
          <div className="space-y-1.5">
            <CardTitle>Product Variants</CardTitle>
            <CardDescription>
              Maintain commercially named, constructively distinct Variants without treating them as Product revisions.
            </CardDescription>
          </div>
          <Button
            type="button"
            disabled={!isProductActive}
            onClick={(event) => {
              triggerRef.current = event.currentTarget
              openCreateDialog()
            }}
          >
            Add Product Variant
          </Button>
        </CardHeader>
        <CardContent className="space-y-4">
          {isAdmin && !isForbidden && !isUnauthorized ? (
            <TableFilters
              criteria={[
                {
                  key: 'includeDeleted',
                  label: 'Include deleted',
                  value: includeDeleted ? 'true' : undefined,
                  additive: true,
                  onChange: (value) => onIncludeDeletedChange(value === 'true'),
                },
              ]}
              onClearAll={() => onIncludeDeletedChange(false)}
            />
          ) : null}

          {!isProductActive ? (
            <p className="rounded-2xl border border-amber-500/25 bg-amber-500/10 px-4 py-3 text-sm text-amber-900">
              Activate this Product before adding a Product Variant. Existing Variants remain available for maintenance.
            </p>
          ) : null}

          {feedbackMessage ? (
            <p
              ref={feedbackRef}
              tabIndex={-1}
              className="rounded-2xl border border-emerald-500/25 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-700"
              role="status"
            >
              {feedbackMessage}
            </p>
          ) : null}

          {isUpdating ? (
            <p className="text-sm text-muted-foreground" role="status">
              Updating Product Variants…
            </p>
          ) : null}

          {isLoading ? (
            <p className="text-sm text-muted-foreground">Loading Product Variants…</p>
          ) : isUnauthorized ? (
            <div className="rounded-xl border border-border px-4 py-3" role="alert">
              <p>Your session has expired.</p>
              <Button className="mt-3" type="button" variant="outline" onClick={onSignInAgain}>
                Sign in again
              </Button>
            </div>
          ) : isForbidden ? (
            <div className="rounded-xl border border-border px-4 py-3" role="alert">
              <p>You do not have permission to view this Product Variant selection.</p>
              <Button
                className="mt-3"
                type="button"
                variant="outline"
                onClick={() => {
                  onIncludeDeletedChange(false)
                  onRecoverDefault()
                }}
              >
                Clear all
              </Button>
            </div>
          ) : loadError ? (
            <p
              className="rounded-2xl border border-destructive/20 bg-destructive/8 px-4 py-3 text-sm text-destructive"
              role="alert"
            >
              {loadError instanceof Error ? loadError.message : 'Unable to load Product Variants.'}
            </p>
          ) : variants.length === 0 && includeDeleted ? (
            <div className="rounded-[1.5rem] border border-dashed border-border/80 bg-muted/18 px-6 py-8 text-center text-sm text-muted-foreground">
              No Product Variants match this view. Clear filters to return to the default list.
            </div>
          ) : variants.length === 0 ? (
            <div className="rounded-[1.5rem] border border-dashed border-border/80 bg-muted/18 px-6 py-8 text-center">
              <p className="text-sm font-medium text-foreground">No Product Variants registered yet.</p>
              <p className="mt-2 text-sm text-muted-foreground">
                Add a commercial Variant name when this Product has a constructively distinct realization.
              </p>
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Variant</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>ID</TableHead>
                  <TableHead className="text-right">Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {variants.map((variant) => (
                  <TableRow key={variant.id}>
                    <TableCell className="font-medium text-foreground">{variant.name}</TableCell>
                    <TableCell>
                      {variant.deletedAt ? (
                        <StatusBadge label="Deleted" tone="danger" />
                      ) : (
                        <StatusBadge
                          label={variant.status === 'active' ? 'Active' : 'Inactive'}
                          tone={variant.status === 'active' ? 'success' : 'muted'}
                        />
                      )}
                    </TableCell>
                    <TableCell className="font-mono text-xs text-muted-foreground">{variant.id}</TableCell>
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-2">
                        {variant.deletedAt ? (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={isChangingAvailability}
                            onClick={() => void restoreVariant(variant)}
                          >
                            Restore
                          </Button>
                        ) : (
                          <>
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              disabled={isChangingAvailability}
                              onClick={(event) => {
                                triggerRef.current = event.currentTarget
                                openEditDialog(variant)
                              }}
                            >
                              Edit
                            </Button>
                            <div className="flex flex-col items-end gap-1">
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                disabled={isChangingAvailability || nonDeletedVariantCount === 1}
                                onClick={(event) => {
                                  triggerRef.current = event.currentTarget
                                  openDeleteDialog(variant)
                                }}
                              >
                                Delete
                              </Button>
                              {nonDeletedVariantCount === 1 ? (
                                <p className="max-w-48 whitespace-normal text-xs text-muted-foreground">
                                  Create another Product Variant before deleting this one.
                                </p>
                              ) : null}
                            </div>
                          </>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <Dialog open={isDialogOpen} onOpenChange={handleDialogChange}>
        <DialogContent
          onCloseAutoFocus={(event) => {
            event.preventDefault()
            triggerRef.current?.focus()
          }}
        >
          <DialogHeader>
            <DialogTitle>{editingVariant ? 'Edit Product Variant' : 'Add Product Variant'}</DialogTitle>
            <DialogDescription>
              {editingVariant
                ? 'Rename this Variant or change its independent availability without changing its Product ownership.'
                : `Register a constructively distinct Variant for ${product.name}. New Variants start Active.`}
            </DialogDescription>
          </DialogHeader>

          <Form {...form}>
            <form className="space-y-5" onSubmit={onSubmit}>
              <FormField
                control={form.control}
                name="name"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Product Variant name</FormLabel>
                    <FormControl>
                      <Input {...field} autoFocus className="h-11 rounded-xl" disabled={isSaving} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              {editingVariant ? (
                <FormField
                  control={form.control}
                  name="status"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Product Variant status</FormLabel>
                      <Select
                        disabled={isSaving}
                        value={field.value}
                        onValueChange={(value) => field.onChange(value as ProductVariantStatus)}
                      >
                        <FormControl>
                          <SelectTrigger className="h-11 w-full rounded-xl">
                            <SelectValue />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          <SelectItem value="active">Active</SelectItem>
                          <SelectItem value="inactive">Inactive</SelectItem>
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              ) : null}

              {submissionError ? (
                <ProductWriteError error={submissionError} action="saving the Product Variant" productId={product.id} />
              ) : null}

              <DialogFooter>
                <Button type="button" variant="outline" disabled={isSaving} onClick={() => handleDialogChange(false)}>
                  Cancel
                </Button>
                <Button type="submit" disabled={isSaving}>
                  {isSaving
                    ? editingVariant
                      ? 'Saving Variant…'
                      : 'Adding Variant…'
                    : editingVariant
                      ? 'Save Variant'
                      : 'Add Variant'}
                </Button>
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>

      <Dialog
        open={variantPendingDeletion !== null}
        onOpenChange={(open) => {
          if (!open && !isChangingAvailability) {
            setVariantPendingDeletion(null)
          }
        }}
      >
        <DialogContent
          onCloseAutoFocus={(event) => {
            const target = feedbackRef.current ?? triggerRef.current
            event.preventDefault()
            target?.focus()
          }}
        >
          <DialogHeader>
            <DialogTitle>Delete {variantPendingDeletion?.name}?</DialogTitle>
            <DialogDescription>
              Delete Product Variant {variantPendingDeletion?.name} from Product {product.name}? The record will be
              removed from ordinary work but preserved for Admin recovery.
            </DialogDescription>
          </DialogHeader>
          {deleteError ? (
            <ProductWriteError error={deleteError} action="deleting the Product Variant" productId={product.id} />
          ) : null}
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={isChangingAvailability}
              onClick={() => setVariantPendingDeletion(null)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={isChangingAvailability}
              onClick={() => void deleteVariant()}
            >
              {isChangingAvailability ? 'Deleting Product Variant…' : 'Delete Product Variant'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )

  function openCreateDialog() {
    setEditingVariant(null)
    setSubmissionError(null)
    form.reset(defaultFormValues)
    setIsDialogOpen(true)
  }

  function openEditDialog(variant: ProductVariant) {
    setEditingVariant(variant)
    setSubmissionError(null)
    form.reset({ name: variant.name, status: variant.status })
    setIsDialogOpen(true)
  }

  function openDeleteDialog(variant: ProductVariant) {
    setDeleteError(null)
    setFeedbackMessage(null)
    setVariantPendingDeletion(variant)
  }

  async function deleteVariant() {
    if (!variantPendingDeletion) {
      return
    }

    try {
      await onDelete(variantPendingDeletion.id)
      setFeedbackMessage(`Deleted ${variantPendingDeletion.name}.`)
      setVariantPendingDeletion(null)
    } catch (error) {
      setDeleteError(error)
    }
  }

  async function restoreVariant(variant: ProductVariant) {
    setDeleteError(null)
    setFeedbackMessage(null)

    try {
      const restoredVariant = await onRestore(variant.id)
      setFeedbackMessage(`Restored ${restoredVariant.name}.`)
    } catch (error) {
      notify(productActionError(error, 'restore', variant.name, onRefresh))
    }
  }

  function handleDialogChange(open: boolean) {
    if (isSaving) {
      return
    }

    setIsDialogOpen(open)

    if (!open) {
      setEditingVariant(null)
      setSubmissionError(null)
      form.reset(defaultFormValues)
    }
  }
}
