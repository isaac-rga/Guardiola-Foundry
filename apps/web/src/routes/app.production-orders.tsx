import { createFileRoute } from '@tanstack/react-router'

import { ProductionOrdersPage } from '@/features/production-orders/production-orders-page'

export const Route = createFileRoute('/app/production-orders')({
  component: ProductionOrdersPage,
})
