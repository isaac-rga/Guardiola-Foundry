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
import { useProductionOrderList } from '@/features/production-orders/api/queries'
import { ProductionOrderDialog } from '@/features/production-orders/components/production-order-dialog'
import { formatProductionOrderNumber } from '@/features/production-orders/format-production-order-number'

export function ProductionOrdersPage() {
  const { session } = useAppShell()
  const orders = useProductionOrderList(session.token)
  const sessionExpired = useExpireSessionOnUnauthorized(orders.error)

  return (
    <div className="space-y-6">
      <PageHeader
        title="Production Orders"
        description="Register one order for each sold dress or accessory."
        action={<ProductionOrderDialog />}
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
            No Production Orders registered yet.
          </CardContent>
        </Card>
      ) : null}
    </div>
  )
}
