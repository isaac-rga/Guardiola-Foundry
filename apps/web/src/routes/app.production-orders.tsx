import { z } from 'zod'
import { createFileRoute } from '@tanstack/react-router'

import { ProductionOrdersPage } from '@/features/production-orders/production-orders-page'

export const Route = createFileRoute('/app/production-orders')({
  validateSearch: z.object({
    deleted: z.literal(true).optional().catch(undefined),
    archived: z.literal(true).optional().catch(undefined),
  }),
  component: ProductionOrdersRoute,
})

function ProductionOrdersRoute() {
  const { archived, deleted } = Route.useSearch()
  const view = deleted ? 'deleted' : archived ? 'archived' : 'active'
  return <ProductionOrdersPage key={view} view={view} />
}
