import { useOrderArchiveAction } from './use-order-archive-action'
import { useRef } from 'react'
import { Link } from '@tanstack/react-router'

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
import type { ProductionOrderView } from './api/endpoints'
import { useNotice } from '@/hooks/use-notice'
import { hasApiRequestStatus } from '@/lib/api/transport'
import {
  useChangeProductionOrderDeletion,
  useProductionOrderList,
} from '@/features/production-orders/api/queries'
import { ProductionOrderDialog } from '@/features/production-orders/components/production-order-dialog'
import { formatProductionOrderNumber } from '@/features/production-orders/format-production-order-number'

const viewCopy = {
  active: {
    title: 'Production Orders',
    description: 'Register one order for each sold dress or accessory.',
    empty: 'No Production Orders registered yet.',
  },
  archived: {
    title: 'Archived Production Orders',
    description: 'Consult completed pieces and their material requirements.',
    empty: 'No archived Production Orders.',
  },
  deleted: {
    title: 'Deleted Production Orders',
    description: 'Restore a cancelled piece and the BOM removed with it.',
    empty: 'No deleted Production Orders.',
  },
}

export function ProductionOrdersPage({
  view: requestedView,
}: {
  view: ProductionOrderView
}) {
  const { session } = useAppShell()
  const admin = session.user.role === 'admin'
  const view = requestedView === 'deleted' && !admin ? 'active' : requestedView
  const deleted = view === 'deleted'
  const archived = view === 'archived'
  const active = view === 'active'
  const orders = useProductionOrderList(session.token, view)
  const deletion = useChangeProductionOrderDeletion(session.token)
  const notify = useNotice()
  const viewLink = useRef<HTMLAnchorElement>(null)
  function changeDeletion(number: number) {
    const label = formatProductionOrderNumber(number)
    if (
      !deleted &&
      !window.confirm(`Delete Production Order ${label} and its current BOM?`)
    )
      return
    const action = deleted ? 'restore' : 'delete'
    deletion.mutate(
      { number, action },
      {
        onSuccess: (order) => {
          viewLink.current?.focus()
          const recovered = order?.currentImplementation
          notify({
            type: 'success',
            title: `Production Order ${label} ${deleted ? 'restored' : 'deleted'}.`,
            description: recovered
              ? `Recovered BOM ${recovered.name} (${recovered.id}).`
              : undefined,
          })
        },
        onError: (error) => {
          if (hasApiRequestStatus(error, 401)) return
          if (hasApiRequestStatus(error, 403)) {
            notify({
              type: 'error',
              title: `Permission denied for order ${label}.`,
              description: `Ask an Admin to ${action} this order.`,
            })
            return
          }
          notify({
            type: 'error',
            title: `Could not confirm ${action} for order ${label}.`,
            description: 'Refresh the list to check the current order status.',
            action: {
              label: 'Refresh list',
              onClick: () => void orders.refetch(),
            },
          })
        },
      },
    )
  }
  const lifecycle = useOrderArchiveAction(
    session.token,
    'list',
    () => void orders.refetch(),
    () => viewLink.current?.focus(),
  )
  const sessionExpired = useExpireSessionOnUnauthorized(
    orders.error ?? lifecycle.error ?? deletion.error,
  )
  const showActions = !archived || session.user.role === 'admin'
  const busy = lifecycle.isPending || deletion.isPending
  const actionLabel = archived ? 'Unarchive' : 'Archive'

  return (
    <div className="space-y-6">
      <PageHeader
        title={viewCopy[view].title}
        description={viewCopy[view].description}
        action={
          <div className="flex flex-wrap gap-2">
            <Button asChild variant="outline">
              <Link
                to="/app/production-orders"
                ref={viewLink}
                search={active ? { archived: true } : {}}
              >
                {active ? 'Archived orders' : 'Active orders'}
              </Link>
            </Button>
            {admin && !deleted && (
              <Button asChild variant="outline">
                <Link to="/app/production-orders" search={{ deleted: true }}>
                  Deleted orders
                </Link>
              </Button>
            )}
            {active && <ProductionOrderDialog />}
          </div>
        }
      />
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
                      {deleted ? (
                        order.name
                      ) : (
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
                      )}
                    </TableCell>
                    <TableCell className="wrap-anywhere whitespace-normal">
                      {order.storeReference ?? '—'}
                    </TableCell>
                    {showActions && (
                      <TableCell className="text-right">
                        {!deleted && (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            aria-label={`${actionLabel} Production Order ${formatProductionOrderNumber(order.number)}`}
                            disabled={busy}
                            onClick={() =>
                              lifecycle.change(
                                String(order.number),
                                archived ? 'unarchive' : 'archive',
                              )
                            }
                          >
                            {actionLabel}
                          </Button>
                        )}
                        {!archived && (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="ml-2"
                            aria-label={`${deleted ? 'Restore' : 'Delete'} Production Order ${formatProductionOrderNumber(order.number)}`}
                            disabled={busy}
                            onClick={() => changeDeletion(order.number)}
                          >
                            {deleted ? 'Restore' : 'Delete'}
                          </Button>
                        )}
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
            {viewCopy[view].empty}
          </CardContent>
        </Card>
      ) : null}
    </div>
  )
}
