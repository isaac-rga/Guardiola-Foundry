import { BillOfMaterialsUpdateValidationError } from '#modules/bills_of_materials/domain/bill_of_materials_line_replacement'
import BillOfMaterial from '#modules/bills_of_materials/models/bill_of_material'
import BillOfMaterialLine from '#modules/bills_of_materials/models/bill_of_material_line'
import { generateBillOfMaterialsLineId } from '#modules/bills_of_materials/services/create_bill_of_materials'
import { loadBillOfMaterialsDetail } from '#modules/bills_of_materials/services/read_bills_of_materials'
import { lockTemplateProductVariant } from '#modules/bills_of_materials/services/template_product_slot'
import { planRequestedBillOfMaterialsLines } from '#modules/bills_of_materials/services/plan_requested_bill_of_materials_lines'
import { lockProductIncludingDeleted } from '#modules/products/lock_product'
import { lockImplementationOwner } from '#modules/bills_of_materials/services/implementation_order_slot'
import db from '@adonisjs/lucid/services/db'
import type { TransactionClientContract } from '@adonisjs/lucid/types/database'
import type {
  BillOfMaterialsDetail,
  UpdateBillOfMaterialsRequest,
} from '@guardiola-foundry/shared-types'
import { DateTime } from 'luxon'

export async function updateBillOfMaterials(
  billOfMaterialsPublicId: string,
  updatedByUserId: number,
  payload: UpdateBillOfMaterialsRequest
): Promise<BillOfMaterialsDetail> {
  return db.transaction(async (trx) => {
    const owner = await lockImplementationOwner(billOfMaterialsPublicId, trx)
    if (owner?.archived)
      throw new BillOfMaterialsUpdateValidationError(
        'updatedAt',
        'Unarchive the Production Order before editing its Bill of Materials.'
      )
    const billOfMaterials = await BillOfMaterial.queryWithDeleted()
      .useTransaction(trx)
      .where('publicId', billOfMaterialsPublicId)
      .forUpdate()
      .first()

    if (!billOfMaterials) throw new BillOfMaterialsNotFoundError()
    if (billOfMaterials.deletedAt) throw new BillOfMaterialsDeletedConflictError()
    if (billOfMaterials.updatedAt.toISO() !== payload.updatedAt) {
      throw new BillOfMaterialsStaleConflictError(billOfMaterials.updatedAt.toISO()!)
    }

    await assertRelatedStructureIsEditable(billOfMaterials, trx)

    const existingLines = await BillOfMaterialLine.query({ client: trx })
      .where('billOfMaterialsId', billOfMaterials.id)
      .forUpdate()
    const linePlan = await planRequestedBillOfMaterialsLines(payload.lines, existingLines, trx)
    const existingLineByPublicId = new Map(existingLines.map((line) => [line.publicId, line]))

    const removedLineIds = existingLines
      .filter((line) => !linePlan.retainedLineIds.has(line.publicId))
      .map((line) => line.id)
    if (removedLineIds.length > 0) {
      await BillOfMaterialLine.query({ client: trx }).whereIn('id', removedLineIds).delete()
    }
    const temporaryOrderOffset = existingLines.length + payload.lines.length + 1
    if (linePlan.retainedLineIds.size > 0) {
      await BillOfMaterialLine.query({ client: trx })
        .where('billOfMaterialsId', billOfMaterials.id)
        .whereIn('publicId', [...linePlan.retainedLineIds])
        .increment('displayOrder', temporaryOrderOffset)
      existingLines.forEach((line) => {
        if (linePlan.retainedLineIds.has(line.publicId)) {
          line.displayOrder += temporaryOrderOffset
        }
      })
    }

    const verifiedAt = DateTime.utc()
    const reservedLineIds = new Set<string>()
    for (const [displayOrder, plannedLine] of linePlan.lines.entries()) {
      const requestedLine = plannedLine.requested
      const existingLine = plannedLine.existingPublicId
        ? existingLineByPublicId.get(plannedLine.existingPublicId)!
        : null

      const values = {
        constructionPiece: requestedLine.constructionPiece,
        materialId: plannedLine.materialDatabaseId,
        materialQuantity: requestedLine.materialQuantity,
        patternSetId: plannedLine.patternSetDatabaseId,
        lineNote: requestedLine.lineNote,
        displayOrder,
        verifiedByUserId: requestedLine.verified
          ? plannedLine.preserveVerification
            ? existingLine!.verifiedByUserId
            : updatedByUserId
          : null,
        verifiedAt: requestedLine.verified
          ? plannedLine.preserveVerification
            ? existingLine!.verifiedAt
            : verifiedAt
          : null,
      }

      if (existingLine) {
        await trx
          .from('bill_of_materials_lines')
          .where('id', existingLine.id)
          .update({
            construction_piece: values.constructionPiece,
            material_id: values.materialId,
            material_quantity: values.materialQuantity,
            pattern_set_id: values.patternSetId,
            line_note: values.lineNote,
            display_order: values.displayOrder,
            verified_by_user_id: values.verifiedByUserId,
            verified_at: values.verifiedAt?.toSQL() ?? null,
            updated_at: DateTime.utc().toSQL(),
          })
      } else {
        await BillOfMaterialLine.create(
          {
            publicId: await generateBillOfMaterialsLineId(trx, reservedLineIds),
            billOfMaterialsId: billOfMaterials.id,
            ...values,
          },
          { client: trx }
        )
      }
    }

    billOfMaterials.name = payload.name
    billOfMaterials.description = payload.description
    billOfMaterials.enableForceUpdate()
    billOfMaterials.useTransaction(trx)
    await billOfMaterials.save()

    return loadBillOfMaterialsDetail(billOfMaterials.publicId, trx)
  })
}

async function assertRelatedStructureIsEditable(
  billOfMaterials: BillOfMaterial,
  trx: TransactionClientContract
) {
  const { productId, productVariantId } = billOfMaterials
  const linkedVariant =
    productVariantId === null ? null : await lockTemplateProductVariant(productVariantId, trx)
  if (productVariantId !== null && (!linkedVariant || linkedVariant.variant.deletedAt)) {
    throw new BillOfMaterialsUpdateValidationError(
      'updatedAt',
      'Restore the assigned Product Variant before editing this Bill of Materials.'
    )
  }

  const product =
    productId === null ? linkedVariant?.product : await lockProductIncludingDeleted(productId, trx)
  if (product?.deletedAt) {
    throw new BillOfMaterialsUpdateValidationError(
      'updatedAt',
      'Restore the assigned Product before editing this Bill of Materials.'
    )
  }
}

export class BillOfMaterialsNotFoundError extends Error {}

export class BillOfMaterialsDeletedConflictError extends Error {
  constructor() {
    super('This Bill of Materials was deleted while it was open. Your draft was not saved.')
  }
}

export class BillOfMaterialsStaleConflictError extends Error {
  constructor(readonly currentUpdatedAt: string) {
    super('This Bill of Materials changed after you opened it. Your draft was not saved.')
  }
}

export { BillOfMaterialsUpdateValidationError }
