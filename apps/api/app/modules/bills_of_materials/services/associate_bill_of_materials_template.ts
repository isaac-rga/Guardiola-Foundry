import BillOfMaterial from '#modules/bills_of_materials/models/bill_of_material'
import { loadBillOfMaterialsDetail } from '#modules/bills_of_materials/services/read_bills_of_materials'
import {
  lockTemplateProductSlot,
  lockTemplateProductVariantSlot,
  type TemplateCatalogField,
} from '#modules/bills_of_materials/services/template_product_slot'
import db from '@adonisjs/lucid/services/db'
import type {
  BillOfMaterialsDetail,
  BillOfMaterialsReference,
} from '@guardiola-foundry/shared-types'

type AssociateTemplateResult =
  | BillOfMaterialsDetail
  | 'template-not-found'
  | 'template-already-associated'
  | 'destination-unavailable'
  | { conflict: BillOfMaterialsReference }

export async function associateBillOfMaterialsTemplate(
  billOfMaterialsPublicId: string,
  destinationPublicId: string,
  field: TemplateCatalogField
): Promise<AssociateTemplateResult> {
  return db.transaction(async (trx) => {
    const billOfMaterials = await BillOfMaterial.query({ client: trx })
      .where('publicId', billOfMaterialsPublicId)
      .where('kind', 'template')
      .forUpdate()
      .first()

    if (!billOfMaterials) return 'template-not-found'
    if (billOfMaterials.productId !== null || billOfMaterials.productVariantId !== null) {
      return 'template-already-associated'
    }

    const slot =
      field === 'productId'
        ? await lockTemplateProductSlot(destinationPublicId, trx)
        : await lockTemplateProductVariantSlot(destinationPublicId, trx)
    if (slot.status === 'unavailable') return 'destination-unavailable'
    if (slot.status === 'occupied') return { conflict: slot.conflictingTemplate }

    billOfMaterials[field] = slot.destinationId
    await billOfMaterials.save()
    return loadBillOfMaterialsDetail(billOfMaterials.publicId, trx)
  })
}
