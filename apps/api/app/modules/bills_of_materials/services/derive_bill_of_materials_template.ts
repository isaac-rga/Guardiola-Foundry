import { createVariantForActiveProduct } from '#modules/products/product_variants_service'
import { createProductWithBaseVariant } from '#modules/products/products_service'
import Product from '#models/product'
import BillOfMaterial from '#modules/bills_of_materials/models/bill_of_material'
import BillOfMaterialLine from '#modules/bills_of_materials/models/bill_of_material_line'
import {
  BillOfMaterialsProductConflictError,
  BillOfMaterialsValidationError,
  generateBillOfMaterialsId,
  generateBillOfMaterialsLineId,
} from '#modules/bills_of_materials/services/create_bill_of_materials'
import { loadBillOfMaterialsDetail } from '#modules/bills_of_materials/services/read_bills_of_materials'
import { deriveBillOfMaterialsCopySnapshot } from '#modules/bills_of_materials/services/template_application_snapshot'
import { lockTemplateProductSlot } from '#modules/bills_of_materials/services/template_product_slot'
import db from '@adonisjs/lucid/services/db'
import type { TransactionClientContract } from '@adonisjs/lucid/types/database'
import type {
  BillOfMaterialsDetail,
  DeriveBillOfMaterialsTemplateRequest,
} from '@guardiola-foundry/shared-types'

export async function deriveBillOfMaterialsTemplate(
  originPublicId: string,
  createdByUserId: number,
  payload: DeriveBillOfMaterialsTemplateRequest
): Promise<BillOfMaterialsDetail> {
  return db.transaction(async (trx) => {
    const origin = await BillOfMaterial.queryWithDeleted()
      .useTransaction(trx)
      .where('publicId', originPublicId)
      .forUpdate()
      .first()

    if (!origin || origin.deletedAt !== null) {
      throw new BillOfMaterialsDerivationOriginNotFoundError()
    }

    const sourceLines = await BillOfMaterialLine.query({ client: trx })
      .where('billOfMaterialsId', origin.id)
      .orderBy('displayOrder', 'asc')
      .forUpdate()
    const snapshot = deriveBillOfMaterialsCopySnapshot({
      description: origin.description,
      lines: sourceLines,
    })
    const destination = await resolveOrCreateTemplateDestination(
      origin,
      createdByUserId,
      payload,
      trx
    )

    const template = await BillOfMaterial.create(
      {
        publicId: await generateBillOfMaterialsId(trx),
        kind: 'template',
        name: payload.name,
        description: snapshot.description,
        createdByUserId,
        ...destination,
        productionOrderId: null,
        originBillOfMaterialsId: origin.id,
      },
      { client: trx }
    )

    const reservedLineIds = new Set<string>()
    for (const line of snapshot.lines) {
      await BillOfMaterialLine.create(
        {
          publicId: await generateBillOfMaterialsLineId(trx, reservedLineIds),
          billOfMaterialsId: template.id,
          ...line,
        },
        { client: trx }
      )
    }

    return loadBillOfMaterialsDetail(template.publicId, trx)
  })
}

async function resolveOrCreateTemplateDestination(
  origin: BillOfMaterial,
  createdByUserId: number,
  { catalog, productId }: DeriveBillOfMaterialsTemplateRequest,
  trx: TransactionClientContract
) {
  if (!catalog) {
    const sourceProductPublicId = await resolveSourceProductPublicId(origin, trx)
    return { productId: await resolveDestinationProductId(productId, sourceProductPublicId, trx) }
  }

  if (origin.kind !== 'implementation') {
    throw new BillOfMaterialsValidationError('catalog', 'Select a current Implementation.')
  }
  if (catalog.kind === 'product') {
    // Two Implementations can propose the same new name before either Product exists.
    await trx.rawQuery('select pg_advisory_xact_lock(hashtext(?), hashtext(lower(btrim(?))))', [
      'catalog-product-name',
      catalog.name,
    ])
    const existing = await Product.query({ client: trx })
      .whereRaw('lower(btrim(name)) = lower(btrim(?))', [catalog.name])
      .first()
    if (existing) {
      throw new BillOfMaterialsValidationError(
        'catalog.name',
        'A Product with this name already exists.'
      )
    }
    const product = await createProductWithBaseVariant(createdByUserId, catalog, trx)
    return { productId: product.id }
  }
  const variant = await createVariantForActiveProduct(catalog.productId, catalog, trx)
  if (variant === 'duplicate-name') {
    throw new BillOfMaterialsValidationError(
      'catalog.name',
      'A Variant with this name already exists for this Product.'
    )
  }
  if (variant === 'product-not-found' || variant === 'product-unavailable') {
    throw new BillOfMaterialsValidationError(
      'catalog',
      'Product Variants can only be added to an active Product.'
    )
  }
  return { productVariantId: variant.id }
}

async function resolveSourceProductPublicId(
  origin: BillOfMaterial,
  trx: TransactionClientContract
) {
  if (origin.productId === null) return null

  const productQuery = Product.query({ client: trx }).where('id', origin.productId)
  Product.includeDeleted(productQuery)
  const product = await productQuery.first()
  return product?.publicId ?? null
}

async function resolveDestinationProductId(
  requestedProductPublicId: string | null | undefined,
  sourceProductPublicId: string | null,
  trx: TransactionClientContract
) {
  if (requestedProductPublicId === null) return null

  const targetProductPublicId = requestedProductPublicId ?? sourceProductPublicId
  if (targetProductPublicId === null) return null

  const productSlot = await lockTemplateProductSlot(targetProductPublicId, trx)
  const isBestEffortSuggestion = targetProductPublicId === sourceProductPublicId
  if (productSlot.status === 'unavailable') {
    if (isBestEffortSuggestion) return null
    throw new BillOfMaterialsValidationError(
      'productId',
      'BOM Templates can only be associated with an active Product.'
    )
  }
  if (productSlot.status === 'occupied') {
    if (isBestEffortSuggestion) return null
    throw new BillOfMaterialsProductConflictError(productSlot.conflictingTemplate)
  }
  return productSlot.destinationId
}

export class BillOfMaterialsDerivationOriginNotFoundError extends Error {}
