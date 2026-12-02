import { findCurrentOrderImplementation } from '#modules/bills_of_materials/services/implementation_order_slot'
import ProductionOrder from '#modules/production_orders/models/production_order'
import type {
  ProductionOrder as ProductionOrderResponse,
  ProductionOrderDetail,
  SaveProductionOrderRequest,
} from '@guardiola-foundry/shared-types'
import { productionOrderNumberSchema } from '@guardiola-foundry/shared-validation'

export async function listProductionOrders() {
  const orders = await ProductionOrder.query().orderBy('id', 'desc')
  return orders.map(serializeProductionOrder)
}

export async function getProductionOrder(number: number): Promise<ProductionOrderDetail | null> {
  const order = await findProductionOrder(number)
  return order ? serializeProductionOrderDetail(order) : null
}

export async function createProductionOrder(payload: SaveProductionOrderRequest) {
  const order = await ProductionOrder.create({
    name: payload.name,
    storeReference: payload.storeReference || null,
  })
  return serializeProductionOrder(order)
}

export async function updateProductionOrder(number: number, payload: SaveProductionOrderRequest) {
  const order = await findProductionOrder(number)
  if (!order) return null

  order.merge({ name: payload.name, storeReference: payload.storeReference || null })
  await order.save()
  return serializeProductionOrderDetail(order)
}

async function findProductionOrder(number: number) {
  const result = productionOrderNumberSchema.safeParse(number)
  return result.success ? ProductionOrder.find(result.data) : null
}

function serializeProductionOrder(order: ProductionOrder): ProductionOrderResponse {
  return { number: order.id, name: order.name, storeReference: order.storeReference }
}

async function serializeProductionOrderDetail(
  order: ProductionOrder
): Promise<ProductionOrderDetail> {
  return {
    ...serializeProductionOrder(order),
    currentImplementation: await findCurrentOrderImplementation(order.id),
  }
}
