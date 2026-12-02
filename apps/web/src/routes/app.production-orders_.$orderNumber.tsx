import { createFileRoute } from '@tanstack/react-router'

import { ProductionOrderDetailPage } from '@/features/production-orders/production-order-detail-page'

export const Route = createFileRoute('/app/production-orders_/$orderNumber')({
  component: ProductionOrderDetailRoute,
})

function ProductionOrderDetailRoute() {
  const { orderNumber } = Route.useParams()
  const canonicalNumber = orderNumber.replace(/^0+(?=\d)/, '')
  return (
    <ProductionOrderDetailPage
      key={canonicalNumber}
      orderNumber={canonicalNumber}
    />
  )
}
