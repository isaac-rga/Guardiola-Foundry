import BillOfMaterial from '#modules/bills_of_materials/models/bill_of_material'
import ProductionOrder from '#modules/production_orders/models/production_order'
import type { TransactionClientContract } from '@adonisjs/lucid/types/database'
import type { BillOfMaterialsReference } from '@guardiola-foundry/shared-types'

export async function findCurrentOrderImplementation(
  productionOrderNumber: number,
  trx?: TransactionClientContract
): Promise<BillOfMaterialsReference | null> {
  const implementation = await BillOfMaterial.query(trx && { client: trx })
    .select('publicId', 'name')
    .where('productionOrderId', productionOrderNumber)
    .first()
  return implementation ? { id: implementation.publicId, name: implementation.name } : null
}

export async function restoreLatestOrderImplementation(
  number: number,
  trx: TransactionClientContract
) {
  const query = BillOfMaterial.query({ client: trx })
  BillOfMaterial.includeDeleted(query)
  const latest = await query
    .where('productionOrderId', number)
    .whereNotNull('deletedAt')
    .orderBy('deletedAt', 'desc')
    .orderBy('id', 'desc')
    .forUpdate()
    .first()
  if (!latest) return null
  await latest.restore()
  return { id: latest.publicId, name: latest.name }
}

export async function lockImplementationOrder(
  productionOrderNumber: number,
  trx: TransactionClientContract
) {
  return ProductionOrder.query({ client: trx })
    .where('id', productionOrderNumber)
    .forUpdate()
    .first()
}

// Acquire the owner before the BOM, in the same order as unarchive and restore.
export async function lockImplementationOwner(publicId: string, trx: TransactionClientContract) {
  return ProductionOrder.query({ client: trx })
    .whereIn(
      'id',
      trx.from('bills_of_materials').select('production_order_id').where('public_id', publicId)
    )
    .forUpdate()
    .first()
}

export async function claimImplementationOrder(
  productionOrderNumber: number,
  trx: TransactionClientContract
) {
  const order = await lockImplementationOrder(productionOrderNumber, trx)
  if (!order || order.archived) throw new ImplementationOrderUnavailableError()

  const currentImplementation = await findCurrentOrderImplementation(order.id, trx)
  if (currentImplementation) throw new ImplementationOrderConflictError(currentImplementation)
  return order.id
}

export class ImplementationOrderUnavailableError extends Error {
  readonly field = 'productionOrderNumber'

  constructor() {
    super('Select an active Production Order.')
  }
}

export class ImplementationOrderConflictError extends Error {
  constructor(readonly conflictingImplementation: BillOfMaterialsReference) {
    super(`Production Order already has ${conflictingImplementation.name}.`)
  }
}
