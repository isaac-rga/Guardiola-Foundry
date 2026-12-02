import { Link } from '@tanstack/react-router'

import { PageHeader } from '@/components/app/page-header'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import {
  useAppShell,
  useExpireSessionOnUnauthorized,
} from '@/features/app-shell/authenticated-app-shell'
import { useProductionOrderDetail } from '@/features/production-orders/api/queries'
import { ProductionOrderDialog } from '@/features/production-orders/components/production-order-dialog'
import { formatProductionOrderNumber } from '@/features/production-orders/format-production-order-number'

export function ProductionOrderDetailPage({
  orderNumber,
}: {
  orderNumber: string
}) {
  const { session } = useAppShell()
  const order = useProductionOrderDetail(session.token, orderNumber)
  const sessionExpired = useExpireSessionOnUnauthorized(order.error)

  return (
    <div className="space-y-6">
      <Button asChild variant="outline">
        <Link to="/app/production-orders">Back to Production Orders</Link>
      </Button>
      {order.isPending ? (
        <p className="text-sm text-muted-foreground" role="status">
          Loading Production Order…
        </p>
      ) : null}
      {order.error && !sessionExpired ? (
        <p className="text-sm text-destructive" role="alert">
          {order.error.message}
        </p>
      ) : null}
      {order.data ? (
        <>
          <PageHeader
            title={order.data.name}
            description="Production Order"
            action={
              <ProductionOrderDialog
                key={order.data.number}
                order={order.data}
              />
            }
          />
          <Card>
            <CardContent>
              <dl className="grid gap-4 sm:grid-cols-2">
                <div>
                  <dt className="text-sm text-muted-foreground">
                    Production Order Number
                  </dt>
                  <dd className="font-mono">
                    {formatProductionOrderNumber(order.data.number)}
                  </dd>
                </div>
                <div>
                  <dt className="text-sm text-muted-foreground">
                    Store Reference
                  </dt>
                  <dd className="wrap-anywhere">
                    {order.data.storeReference ?? '—'}
                  </dd>
                </div>
              </dl>
            </CardContent>
          </Card>
        </>
      ) : null}
    </div>
  )
}
