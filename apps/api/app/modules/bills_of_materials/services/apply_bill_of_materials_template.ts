import BillOfMaterial from '#modules/bills_of_materials/models/bill_of_material'
import BillOfMaterialLine from '#modules/bills_of_materials/models/bill_of_material_line'
import {
  generateBillOfMaterialsId,
  generateBillOfMaterialsLineId,
} from '#modules/bills_of_materials/services/create_bill_of_materials'
import { claimImplementationOrder } from '#modules/bills_of_materials/services/implementation_order_slot'
import { loadBillOfMaterialsDetail } from '#modules/bills_of_materials/services/read_bills_of_materials'
import {
  deriveTemplateApplicationSnapshot,
  type BillOfMaterialsCopySourceLine,
} from '#modules/bills_of_materials/services/template_application_snapshot'
import { planRequestedBillOfMaterialsLines } from '#modules/bills_of_materials/services/plan_requested_bill_of_materials_lines'
import db from '@adonisjs/lucid/services/db'
import type {
  ApplyBillOfMaterialsTemplateRequest,
  BillOfMaterialsDetail,
} from '@guardiola-foundry/shared-types'

export async function applyBillOfMaterialsTemplate(
  templatePublicId: string,
  createdByUserId: number,
  payload: ApplyBillOfMaterialsTemplateRequest
): Promise<BillOfMaterialsDetail> {
  return db.transaction(async (trx) => {
    const template = await BillOfMaterial.queryWithDeleted()
      .useTransaction(trx)
      .where('publicId', templatePublicId)
      .forUpdate()
      .first()

    if (!template || template.kind !== 'template' || template.deletedAt) {
      throw new BillOfMaterialsTemplateNotFoundError()
    }
    const productionOrderId = await claimImplementationOrder(payload.productionOrderNumber, trx)

    const sourceLines = await BillOfMaterialLine.query({ client: trx })
      .where('billOfMaterialsId', template.id)
      .orderBy('displayOrder', 'asc')
      .forUpdate()
    let lines: BillOfMaterialsCopySourceLine[] = sourceLines
    if (payload.lines) {
      const plan = await planRequestedBillOfMaterialsLines(payload.lines, sourceLines, trx)
      lines = plan.lines.map(
        ({ requested, materialDatabaseId, patternSetDatabaseId }, displayOrder) => ({
          constructionPiece: requested.constructionPiece,
          materialId: materialDatabaseId,
          materialQuantity: requested.materialQuantity,
          patternSetId: patternSetDatabaseId,
          lineNote: requested.lineNote,
          displayOrder,
        })
      )
    }
    const snapshot = deriveTemplateApplicationSnapshot({
      description: template.description,
      lines,
    })

    const implementation = await BillOfMaterial.create(
      {
        publicId: await generateBillOfMaterialsId(trx),
        kind: 'implementation',
        name: payload.name,
        description: snapshot.description,
        createdByUserId,
        productId: null,
        productionOrderId,
        originBillOfMaterialsId: template.id,
      },
      { client: trx }
    )

    const reservedLineIds = new Set<string>()
    for (const line of snapshot.lines) {
      await BillOfMaterialLine.create(
        {
          publicId: await generateBillOfMaterialsLineId(trx, reservedLineIds),
          billOfMaterialsId: implementation.id,
          ...line,
        },
        { client: trx }
      )
    }

    return loadBillOfMaterialsDetail(implementation.publicId, trx)
  })
}

export class BillOfMaterialsTemplateNotFoundError extends Error {}
