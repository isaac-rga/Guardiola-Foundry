import type { BillOfMaterialsDetail } from '@guardiola-foundry/shared-types'
import { useState } from 'react'
import { Link } from '@tanstack/react-router'
import { ArrowRightIcon } from 'lucide-react'

import { PageHeader } from '@/components/app/page-header'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import {
  useAppShell,
  useExpireSessionOnUnauthorized,
} from '@/features/app-shell/authenticated-app-shell'
import { TemplatePicker } from '@/features/bills-of-materials/components/template-picker'
import { ImplementationBuilder } from '@/features/bills-of-materials/builder/implementation-builder'
import {
  useChangeProductionOrderArchive,
  useProductionOrderDetail,
} from '@/features/production-orders/api/queries'
import { ProductionOrderDialog } from '@/features/production-orders/components/production-order-dialog'
import { formatProductionOrderNumber } from '@/features/production-orders/format-production-order-number'

export function ProductionOrderDetailPage({
  orderNumber,
}: {
  orderNumber: string
}) {
  const { session } = useAppShell()
  const order = useProductionOrderDetail(session.token, orderNumber)
  const lifecycle = useChangeProductionOrderArchive(session.token)
  const sessionExpired = useExpireSessionOnUnauthorized(
    order.error ?? lifecycle.error,
  )
  const [creationSource, setCreationSource] = useState<
    BillOfMaterialsDetail | 'scratch' | null
  >(null)

  if (creationSource && order.data && !order.data.archived) {
    return (
      <ImplementationBuilder
        template={creationSource === 'scratch' ? undefined : creationSource}
        productionOrder={order.data}
        onExit={() => setCreationSource(null)}
      />
    )
  }
  const currentImplementation = order.data?.currentImplementation

  return (
    <div className="space-y-6">
      <Button asChild variant="outline">
        <Link
          to="/app/production-orders"
          search={order.data?.archived ? { archived: true } : {}}
        >
          Back to Production Orders
        </Link>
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
            description={
              order.data.archived
                ? 'Archived Production Order'
                : 'Production Order'
            }
            action={
              <div className="flex flex-wrap gap-2">
                {!order.data.archived && (
                  <ProductionOrderDialog
                    key={order.data.number}
                    order={order.data}
                  />
                )}
                {(!order.data.archived || session.user.role === 'admin') && (
                  <Button
                    variant="outline"
                    disabled={lifecycle.isPending}
                    onClick={() =>
                      lifecycle.mutate({
                        number: orderNumber,
                        action: order.data!.archived ? 'unarchive' : 'archive',
                      })
                    }
                  >
                    {order.data.archived ? 'Unarchive' : 'Archive'}
                  </Button>
                )}
              </div>
            }
          />
          <p
            role="status"
            aria-label="Production Order update"
            className="empty:hidden text-sm"
          >
            {lifecycle.isSuccess &&
              (lifecycle.data.recoveredImplementation
                ? `Recovered BOM ${lifecycle.data.recoveredImplementation.name} (${lifecycle.data.recoveredImplementation.id}).`
                : lifecycle.data.order.archived
                  ? 'Production Order archived.'
                  : 'Production Order unarchived.')}
          </p>
          {lifecycle.error && !sessionExpired && (
            <p role="alert" className="text-sm text-destructive">
              {lifecycle.error.message}
            </p>
          )}
          <Card>
            <CardContent>
              <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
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
                <div>
                  <dt className="text-sm text-muted-foreground">
                    BOM Implementation
                  </dt>
                  <dd className="wrap-anywhere">
                    {currentImplementation ? (
                      <Link
                        className="text-sm font-medium leading-5 text-primary underline-offset-4 hover:underline"
                        to="/app/bills-of-materials"
                        search={{
                          screen: 'builder',
                          billOfMaterialsId: currentImplementation.id,
                        }}
                      >
                        {currentImplementation.name}
                        <ArrowRightIcon
                          aria-hidden="true"
                          className="ml-1 inline size-3.5 align-[-0.125em]"
                        />
                      </Link>
                    ) : order.data.archived ? (
                      'No BOM Implementation.'
                    ) : (
                      <div className="flex flex-wrap gap-2">
                        <Button
                          onClick={() => setCreationSource('scratch')}
                          size="sm"
                          type="button"
                        >
                          Create from scratch
                        </Button>
                        <TemplatePicker
                          token={session.token}
                          onSelect={setCreationSource}
                        />
                      </div>
                    )}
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
