import ProductVariant from '#models/product_variant'
import BillOfMaterial from '#modules/bills_of_materials/models/bill_of_material'
import {
  findCurrentOrderImplementation,
  lockImplementationOrder,
  lockImplementationOwner,
} from '#modules/bills_of_materials/services/implementation_order_slot'
import { loadBillOfMaterialsDetail } from '#modules/bills_of_materials/services/read_bills_of_materials'
import { findCurrentTemplateInSlot } from '#modules/bills_of_materials/services/template_product_slot'
import { lockProductIncludingDeleted } from '#modules/products/lock_product'
import db from '@adonisjs/lucid/services/db'
import type { TransactionClientContract } from '@adonisjs/lucid/types/database'
import type {
  BillOfMaterialsDetail,
  BillOfMaterialsReference,
} from '@guardiola-foundry/shared-types'

export async function softDeleteBillOfMaterials(
  publicId: string
): Promise<'deleted' | 'not-found' | 'archived'> {
  return db.transaction(async (trx) => {
    const owner = await lockImplementationOwner(publicId, trx)
    if (owner?.archived) return 'archived'
    const billOfMaterials = await BillOfMaterial.query({ client: trx })
      .where('publicId', publicId)
      .forUpdate()
      .first()
    if (!billOfMaterials) return 'not-found'

    await billOfMaterials.softDelete()
    return 'deleted'
  })
}

export async function restoreBillOfMaterials(
  publicId: string
): Promise<BillOfMaterialsDetail | 'not-found' | { conflict: BillOfMaterialsReference }> {
  return db.transaction(async (trx) => {
    const candidateQuery = BillOfMaterial.query({ client: trx }).where('publicId', publicId)
    BillOfMaterial.includeDeleted(candidateQuery)
    const candidate = await candidateQuery.first()
    if (!candidate?.deletedAt) return 'not-found'

    if (candidate.productionOrderId !== null) {
      const order = await lockImplementationOrder(candidate.productionOrderId, trx)
      if (!order || order.archived) return 'not-found'
    }

    const billOfMaterialsQuery = BillOfMaterial.query({ client: trx })
      .where('id', candidate.id)
      .forUpdate()
    BillOfMaterial.includeDeleted(billOfMaterialsQuery)
    const billOfMaterials = await billOfMaterialsQuery.first()
    if (!billOfMaterials?.deletedAt) return 'not-found'

    const conflict = await findRestoreConflict(billOfMaterials, trx)
    if (conflict) return { conflict }

    await billOfMaterials.restore()
    return loadBillOfMaterialsDetail(publicId, trx)
  })
}

async function findRestoreConflict(
  billOfMaterials: BillOfMaterial,
  trx: TransactionClientContract
): Promise<BillOfMaterialsReference | null> {
  if (billOfMaterials.productionOrderId !== null) {
    return findCurrentOrderImplementation(billOfMaterials.productionOrderId, trx)
  }
  // An assigned Template can be restored even if its catalog record is unavailable.
  if (billOfMaterials.productId !== null) {
    await lockProductIncludingDeleted(billOfMaterials.productId, trx)
    return findCurrentTemplateInSlot('productId', billOfMaterials.productId, trx)
  }
  if (billOfMaterials.productVariantId !== null) {
    await ProductVariant.queryWithDeleted()
      .useTransaction(trx)
      .where('id', billOfMaterials.productVariantId)
      .forUpdate()
      .firstOrFail()
    return findCurrentTemplateInSlot('productVariantId', billOfMaterials.productVariantId, trx)
  }

  return null
}
