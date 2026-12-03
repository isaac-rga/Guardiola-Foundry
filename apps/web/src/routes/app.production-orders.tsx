import { z } from 'zod'
import { createFileRoute } from '@tanstack/react-router'

import { ProductionOrdersPage } from '@/features/production-orders/production-orders-page'

export const Route = createFileRoute('/app/production-orders')({
  validateSearch: z.object({
    archived: z.literal(true).optional().catch(undefined),
  }),
  component: ProductionOrdersRoute,
})

function ProductionOrdersRoute() {
  const { archived } = Route.useSearch()
  return (
    <ProductionOrdersPage
      key={archived ? 'archived' : 'active'}
      archived={archived === true}
    />
  )
}
