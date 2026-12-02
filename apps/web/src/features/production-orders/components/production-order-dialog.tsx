import type {
  ProductionOrder,
  SaveProductionOrderRequest,
} from '@guardiola-foundry/shared-types'
import { saveProductionOrderRequestSchema } from '@guardiola-foundry/shared-validation'
import { zodResolver } from '@hookform/resolvers/zod'
import { useState } from 'react'
import { useForm } from 'react-hook-form'

import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog'
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form'
import { Input } from '@/components/ui/input'
import {
  useAppShell,
  useExpireSessionOnUnauthorized,
} from '@/features/app-shell/authenticated-app-shell'
import { useSaveProductionOrder } from '@/features/production-orders/api/queries'

export function ProductionOrderDialog({ order }: { order?: ProductionOrder }) {
  const { session } = useAppShell()
  const save = useSaveProductionOrder(session.token, order?.number)
  const sessionExpired = useExpireSessionOnUnauthorized(save.error)
  const [open, setOpen] = useState(false)
  const [status, setStatus] = useState('')
  const title = order ? 'Edit Production Order' : 'Register Production Order'
  const defaultValues = {
    name: order?.name ?? '',
    storeReference: order?.storeReference ?? '',
  }
  const form = useForm<SaveProductionOrderRequest>({
    resolver: zodResolver(saveProductionOrderRequestSchema),
    defaultValues,
  })
  const onSubmit = form.handleSubmit(async (values) => {
    try {
      await save.mutateAsync(values)
      setOpen(false)
      setStatus(
        order ? 'Production Order updated.' : 'Production Order registered.',
      )
    } catch {
      // The mutation supplies the error shown below and keeps field values available.
    }
  })

  return (
    <>
      <Dialog
        open={open}
        onOpenChange={(nextOpen) => {
          if (nextOpen) {
            form.reset(defaultValues)
            save.reset()
            setStatus('')
          }
          setOpen(nextOpen)
        }}
      >
        <DialogTrigger asChild>
          <Button type="button" disabled={save.isPending}>
            {title}
          </Button>
        </DialogTrigger>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            <DialogDescription>
              {order
                ? 'Update the name or Store Reference.'
                : 'Register one sold dress or accessory.'}
            </DialogDescription>
          </DialogHeader>
          <Form {...form}>
            <form className="space-y-4" method="post" onSubmit={onSubmit}>
              <FormField
                control={form.control}
                name="name"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Production Order name</FormLabel>
                    <FormControl>
                      <Input {...field} required disabled={save.isPending} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="storeReference"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Store Reference</FormLabel>
                    <FormControl>
                      <Input
                        {...field}
                        value={field.value ?? ''}
                        disabled={save.isPending}
                      />
                    </FormControl>
                    <FormDescription>
                      Optional. Bride’s name or retailer’s order number.
                    </FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />
              {save.error && !sessionExpired ? (
                <p className="text-sm text-destructive" role="alert">
                  {save.error.message}
                </p>
              ) : null}
              <DialogFooter>
                <DialogClose asChild>
                  <Button type="button" variant="outline">
                    Cancel
                  </Button>
                </DialogClose>
                <Button type="submit" disabled={save.isPending}>
                  {save.isPending
                    ? 'Saving…'
                    : order
                      ? 'Save changes'
                      : 'Register'}
                </Button>
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>
      <span className="sr-only" role="status">
        {status}
      </span>
    </>
  )
}
