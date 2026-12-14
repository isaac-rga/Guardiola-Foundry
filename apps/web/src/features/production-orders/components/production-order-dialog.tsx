import type {
  ProductionOrder,
  SaveProductionOrderRequest,
} from '@guardiola-foundry/shared-types'
import { saveProductionOrderRequestSchema } from '@guardiola-foundry/shared-validation'
import { zodResolver } from '@hookform/resolvers/zod'
import { Link } from '@tanstack/react-router'
import { CircleAlert } from 'lucide-react'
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
import { formatProductionOrderNumber } from '@/features/production-orders/format-production-order-number'
import { useNotice } from '@/hooks/use-notice'
import { ApiRequestError } from '@/lib/api/transport'

export function ProductionOrderDialog({ order }: { order?: ProductionOrder }) {
  const { session } = useAppShell()
  const save = useSaveProductionOrder(session.token, order?.number)
  const sessionExpired = useExpireSessionOnUnauthorized(save.error)
  const [open, setOpen] = useState(false)
  const notify = useNotice()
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
      const saved = await save.mutateAsync(values)
      setOpen(false)
      notify({
        type: 'success',
        title: `Production Order ${formatProductionOrderNumber(saved.number)} ${order ? 'updated' : 'registered'}.`,
      })
    } catch {
      // The mutation supplies the error shown below and keeps field values available.
    }
  })

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (nextOpen) {
          form.reset(defaultValues)
          save.reset()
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
              <div
                role="alert"
                className="flex gap-2 rounded-xl border border-destructive/20 bg-destructive/10 p-3 text-sm text-destructive"
              >
                <CircleAlert
                  className="mt-0.5 size-4 shrink-0"
                  aria-hidden="true"
                />
                {save.error instanceof ApiRequestError &&
                save.error.status < 500 ? (
                  save.error.message
                ) : (
                  <div>
                    <p className="font-semibold">
                      Could not confirm whether the Production Order was{' '}
                      {order ? 'updated' : 'registered'}.
                    </p>
                    {order ? (
                      <Link
                        to="/app/production-orders/$orderNumber"
                        params={{ orderNumber: String(order.number) }}
                        target="_blank"
                        rel="noopener"
                        className="underline"
                      >
                        Check order {formatProductionOrderNumber(order.number)}{' '}
                        in a new tab
                      </Link>
                    ) : (
                      <Link
                        to="/app/production-orders"
                        search={{}}
                        target="_blank"
                        rel="noopener"
                        className="underline"
                      >
                        Check Production Orders in a new tab
                      </Link>
                    )}{' '}
                    before trying again.
                  </div>
                )}
              </div>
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
  )
}
