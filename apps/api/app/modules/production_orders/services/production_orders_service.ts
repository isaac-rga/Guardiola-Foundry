import {
  findCurrentOrderImplementation,
  deleteImplementationWithOrder,
  restoreImplementationDeletedWithOrder,
  restoreLatestOrderImplementation,
} from '#modules/bills_of_materials/services/implementation_order_slot'
import db from '@adonisjs/lucid/services/db'
import type { TransactionClientContract } from '@adonisjs/lucid/types/database'
import ProductionOrder from '#modules/production_orders/models/production_order'
import type {
  ProductionOrder as ProductionOrderResponse,
  ProductionOrderDetail,
  SaveProductionOrderRequest,
} from '@guardiola-foundry/shared-types'
import { productionOrderNumberSchema } from '@guardiola-foundry/shared-validation'

export async function listProductionOrders(archived: boolean, deleted: boolean) {
  const query = deleted
    ? ProductionOrder.queryWithDeleted().whereNotNull('deletedAt')
    : ProductionOrder.query().where('archived', archived)
  const orders = await query.orderBy('id', 'desc')
  return orders.map(serializeProductionOrder)
}

export async function getProductionOrder(number: number): Promise<ProductionOrderDetail | null> {
  const result = productionOrderNumberSchema.safeParse(number)
  if (!result.success) return null
  // Read the order and its BOM from one snapshot while unarchive can change both.
  return db.transaction(
    async (trx) => {
      const order = await ProductionOrder.find(result.data, { client: trx })
      return order ? serializeProductionOrderDetail(order, trx) : null
    },
    { isolationLevel: 'repeatable read' }
  )
}

export async function createProductionOrder(payload: SaveProductionOrderRequest) {
  const order = await ProductionOrder.create({
    name: payload.name,
    storeReference: payload.storeReference || null,
  })
  return serializeProductionOrder(order)
}

export async function updateProductionOrder(number: number, payload: SaveProductionOrderRequest) {
  return db.transaction(async (trx) => {
    const order = await lockOrderInState(number, false, trx)
    if (!order) return null

    order.merge({ name: payload.name, storeReference: payload.storeReference || null })
    await order.save()
    return serializeProductionOrderDetail(order, trx)
  })
}

export async function archiveProductionOrder(number: number) {
  return db.transaction(async (trx) => {
    const order = await lockOrderInState(number, false, trx)
    if (!order) return null
    order.archived = true
    await order.save()
    return serializeProductionOrderDetail(order, trx)
  })
}

export async function unarchiveProductionOrder(number: number) {
  return db.transaction(async (trx) => {
    const order = await lockOrderInState(number, true, trx)
    if (!order) return null
    order.archived = false
    await order.save()
    const detail = await serializeProductionOrderDetail(order, trx)
    const recoveredImplementation = detail.currentImplementation
      ? null
      : await restoreLatestOrderImplementation(order.id, trx)
    return {
      order: {
        ...detail,
        currentImplementation: detail.currentImplementation ?? recoveredImplementation,
      },
      recoveredImplementation,
    }
  })
}

export async function deleteProductionOrder(number: number) {
  return db.transaction(async (trx) => {
    const order = await lockOrderInState(number, false, trx)
    if (!order) return false
    await deleteImplementationWithOrder(order.id, trx)
    await order.softDelete()
    return true
  })
}

export async function restoreProductionOrder(number: number) {
  const result = productionOrderNumberSchema.safeParse(number)
  if (!result.success) return null
  return db.transaction(async (trx) => {
    const query = ProductionOrder.query({ client: trx })
    ProductionOrder.includeDeleted(query)
    const order = await query.where('id', result.data).whereNotNull('deletedAt').forUpdate().first()
    if (!order) return null
    await restoreImplementationDeletedWithOrder(order.id, trx)
    await order.restore()
    return serializeProductionOrderDetail(order, trx)
  })
}

async function lockOrderInState(number: number, archived: boolean, trx: TransactionClientContract) {
  const result = productionOrderNumberSchema.safeParse(number)
  if (!result.success) return null
  return ProductionOrder.query({ client: trx })
    .where('id', result.data)
    .where('archived', archived)
    .forUpdate()
    .first()
}

function serializeProductionOrder(order: ProductionOrder): ProductionOrderResponse {
  return { number: order.id, name: order.name, storeReference: order.storeReference }
}

async function serializeProductionOrderDetail(
  order: ProductionOrder,
  trx: TransactionClientContract
): Promise<ProductionOrderDetail> {
  return {
    ...serializeProductionOrder(order),
    archived: order.archived,
    currentImplementation: await findCurrentOrderImplementation(order.id, trx),
  }
}
