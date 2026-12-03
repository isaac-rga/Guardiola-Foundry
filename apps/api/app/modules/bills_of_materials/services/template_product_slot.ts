import ProductVariant from '#models/product_variant'
import BillOfMaterial from '#modules/bills_of_materials/models/bill_of_material'
import {
  isAvailableProduct,
  isAvailableProductVariant,
} from '#modules/products/catalog_availability'
import { lockProductIncludingDeleted } from '#modules/products/lock_product'
import type { TransactionClientContract } from '@adonisjs/lucid/types/database'
import type { BillOfMaterialsReference } from '@guardiola-foundry/shared-types'

type TemplateCatalogSlot =
  | { status: 'available'; destinationId: number }
  | { status: 'occupied'; conflictingTemplate: BillOfMaterialsReference }
  | { status: 'unavailable' }

export type TemplateCatalogField = 'productId' | 'productVariantId'

export async function lockTemplateProductSlot(
  productPublicId: string,
  trx: TransactionClientContract
): Promise<TemplateCatalogSlot> {
  const product = await lockProductIncludingDeleted(productPublicId, trx)

  if (!product || !isAvailableProduct(product)) {
    return { status: 'unavailable' }
  }

  const conflictingTemplate = await findCurrentTemplateInSlot('productId', product.id, trx)
  return conflictingTemplate
    ? { status: 'occupied', conflictingTemplate }
    : { status: 'available', destinationId: product.id }
}

export async function lockTemplateProductVariantSlot(
  variantPublicId: string,
  trx: TransactionClientContract
): Promise<TemplateCatalogSlot> {
  const destination = await lockTemplateProductVariant(variantPublicId, trx)
  if (!destination || !isAvailableProductVariant(destination.variant, destination.product)) {
    return { status: 'unavailable' }
  }

  const { variant } = destination
  const conflictingTemplate = await findCurrentTemplateInSlot('productVariantId', variant.id, trx)
  return conflictingTemplate
    ? { status: 'occupied', conflictingTemplate }
    : { status: 'available', destinationId: variant.id }
}

export async function lockTemplateProductVariant(
  variantId: string | number,
  trx: TransactionClientContract
) {
  const candidate = await ProductVariant.queryWithDeleted()
    .useTransaction(trx)
    .where(typeof variantId === 'string' ? 'publicId' : 'id', variantId)
    .first()
  if (!candidate) return null

  // Catalog availability actions lock the Product before modifying its Variants.
  const product = await lockProductIncludingDeleted(candidate.productId, trx)
  const variant = await ProductVariant.queryWithDeleted()
    .useTransaction(trx)
    .where('id', candidate.id)
    .forUpdate()
    .first()

  return product && variant ? { product, variant } : null
}

export async function findCurrentTemplateInSlot(
  field: TemplateCatalogField,
  id: number,
  trx: TransactionClientContract
): Promise<BillOfMaterialsReference | null> {
  const template = await BillOfMaterial.query({ client: trx })
    .where(field, id)
    .where('kind', 'template')
    .first()

  return template ? { id: template.publicId, name: template.name } : null
}
