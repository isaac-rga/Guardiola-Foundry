import { useEffect, useId, useRef } from 'react'
import { toast } from 'sonner'
import { Link } from '@tanstack/react-router'

import { hasApiRequestStatus } from '@/lib/api/transport'
import { PageHeader } from '@/components/app/page-header'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import {
  useAppShell,
  useExpireSessionOnUnauthorized,
} from '@/features/app-shell/authenticated-app-shell'
import {
  useChangeProductionOrderArchive,
  useProductionOrderList,
} from '@/features/production-orders/api/queries'
import { ProductionOrderDialog } from '@/features/production-orders/components/production-order-dialog'
import { formatProductionOrderNumber } from '@/features/production-orders/format-production-order-number'

export function ProductionOrdersPage({ archived }: { archived: boolean }) {
  const { session } = useAppShell()
  const orders = useProductionOrderList(session.token, archived)
  const lifecycle = useChangeProductionOrderArchive(session.token)
  const sessionExpired = useExpireSessionOnUnauthorized(
    orders.error ?? lifecycle.error,
  )
  const showActions = !archived || session.user.role === 'admin'
  const actionLabel = archived ? 'Unarchive' : 'Archive'

  const toastId = useId()
  const countdown = useRef(0)
  useEffect(
    () => () => {
      toast.dismiss(toastId)
    },
    [toastId],
  )

  function showArchiveError(
    number: number,
    reason: 'stale' | 'forbidden' | 'unknown',
  ) {
    const formatted = formatProductionOrderNumber(number)
    countdown.current += 1
    toast.error(
      reason === 'stale'
        ? `Order ${formatted} is no longer available in this list.`
        : `Could not confirm ${actionLabel.toLowerCase()} for order ${formatted}.`,
      {
        id: toastId,
        position: 'top-center',
        className: 'order-archive-toast',
        duration: Infinity,
        closeButton: false,
        description: (
          <>
            {reason === 'forbidden'
              ? `Ask an Admin to ${actionLabel.toLowerCase()} this order.`
              : 'Refresh the list to check the current order status.'}
            <button
              type="button"
              className="order-toast-dismiss"
              aria-label="Dismiss notification"
              onClick={() => toast.dismiss(toastId)}
            >
              <span
                key={countdown.current}
                aria-hidden="true"
                className="order-toast-countdown"
                onAnimationEnd={() => toast.dismiss(toastId)}
              />
            </button>
          </>
        ),
        action:
          reason === 'forbidden'
            ? undefined
            : {
                label: 'Refresh list',
                onClick: () => void orders.refetch(),
              },
      },
    )
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title={archived ? 'Archived Production Orders' : 'Production Orders'}
        description={
          archived
            ? 'Consult completed pieces and their material requirements.'
            : 'Register one order for each sold dress or accessory.'
        }
        action={
          <div className="flex flex-wrap gap-2">
            {import.meta.env.DEV && (
              <Button
                type="button"
                variant="outline"
                onClick={() => showArchiveError(0, 'stale')}
              >
                Test error toast
              </Button>
            )}
            <Button asChild variant="outline">
              <Link
                to="/app/production-orders"
                search={archived ? {} : { archived: true }}
              >
                {archived ? 'Active orders' : 'Archived orders'}
              </Link>
            </Button>
            {!archived && <ProductionOrderDialog />}
          </div>
        }
      />
      <p
        role="status"
        aria-label="Production Order update"
        className="empty:hidden text-sm"
      >
        {lifecycle.isSuccess && (
          <>
            Production Order{' '}
            {formatProductionOrderNumber(lifecycle.data.order.number)}{' '}
            {lifecycle.data.order.archived ? 'archived.' : 'unarchived.'}
            {lifecycle.data.recoveredImplementation &&
              ` Recovered BOM ${lifecycle.data.recoveredImplementation.name} (${lifecycle.data.recoveredImplementation.id}).`}
          </>
        )}
      </p>
      {orders.isPending ? (
        <p className="text-sm text-muted-foreground" role="status">
          Loading Production Orders…
        </p>
      ) : null}
      {orders.error && !sessionExpired ? (
        <div className="space-y-3">
          <p className="text-sm text-destructive" role="alert">
            {orders.error.message}
          </p>
          <Button
            type="button"
            variant="outline"
            onClick={() => void orders.refetch()}
          >
            Try again
          </Button>
        </div>
      ) : null}
      {orders.data && orders.data.length > 0 ? (
        <Card>
          <CardContent>
            <Table>
              <TableCaption className="sr-only">
                Registered Production Orders
              </TableCaption>
              <TableHeader>
                <TableRow>
                  <TableHead scope="col" className="whitespace-normal">
                    Production Order Number
                  </TableHead>
                  <TableHead scope="col">Name</TableHead>
                  <TableHead scope="col" className="whitespace-normal">
                    Store Reference
                  </TableHead>
                  {showActions && (
                    <TableHead scope="col" className="text-right">
                      Actions
                    </TableHead>
                  )}
                </TableRow>
              </TableHeader>
              <TableBody>
                {orders.data.map((order) => (
                  <TableRow key={order.number}>
                    <TableCell className="font-mono">
                      {formatProductionOrderNumber(order.number)}
                    </TableCell>
                    <TableCell className="wrap-anywhere whitespace-normal">
                      <Link
                        className="font-medium underline underline-offset-4"
                        to="/app/production-orders/$orderNumber"
                        params={{ orderNumber: String(order.number) }}
                      >
                        {order.name}
                        <span className="sr-only">
                          , Production Order{' '}
                          {formatProductionOrderNumber(order.number)}
                        </span>
                      </Link>
                    </TableCell>
                    <TableCell className="wrap-anywhere whitespace-normal">
                      {order.storeReference ?? '—'}
                    </TableCell>
                    {showActions && (
                      <TableCell className="text-right">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          aria-label={`${actionLabel} Production Order ${formatProductionOrderNumber(order.number)}`}
                          disabled={lifecycle.isPending}
                          onClick={() =>
                            lifecycle.mutate(
                              {
                                number: String(order.number),
                                action: archived ? 'unarchive' : 'archive',
                              },
                              {
                                onSuccess: () => {
                                  toast.dismiss(toastId)
                                },
                                onError: (error) => {
                                  if (!hasApiRequestStatus(error, 401)) {
                                    showArchiveError(
                                      order.number,
                                      hasApiRequestStatus(error, 404)
                                        ? 'stale'
                                        : hasApiRequestStatus(error, 403)
                                          ? 'forbidden'
                                          : 'unknown',
                                    )
                                  }
                                },
                              },
                            )
                          }
                        >
                          {actionLabel}
                        </Button>
                      </TableCell>
                    )}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      ) : null}
      {orders.data?.length === 0 ? (
        <Card>
          <CardContent className="text-sm text-muted-foreground">
            {archived
              ? 'No archived Production Orders.'
              : 'No Production Orders registered yet.'}
          </CardContent>
        </Card>
      ) : null}
    </div>
  )
}
