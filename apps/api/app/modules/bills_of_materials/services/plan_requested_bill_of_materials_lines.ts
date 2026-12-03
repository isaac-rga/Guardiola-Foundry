import Material from '#models/material'
import { planBillOfMaterialsLineReplacement } from '#modules/bills_of_materials/domain/bill_of_materials_line_replacement'
import type BillOfMaterialLine from '#modules/bills_of_materials/models/bill_of_material_line'
import PatternSet from '#modules/pattern_sets/models/pattern_set'
import type { TransactionClientContract } from '@adonisjs/lucid/types/database'
import type { UpdateBillOfMaterialsLineRequest } from '@guardiola-foundry/shared-types'

export async function planRequestedBillOfMaterialsLines(
  lines: UpdateBillOfMaterialsLineRequest[],
  existingLines: BillOfMaterialLine[],
  trx: TransactionClientContract
) {
  const materials = await loadRequestedMaterials(lines, trx)
  const patternSets = await loadRequestedPatternSets(lines, trx)
  return planBillOfMaterialsLineReplacement(
    lines,
    existingLines.map((line) => ({
      publicId: line.publicId,
      constructionPiece: line.constructionPiece,
      materialId: line.materialId,
      materialQuantity: line.materialQuantity,
      patternSetId: line.patternSetId,
      verified: line.verifiedAt !== null,
    })),
    new Map(
      [...materials].map(([publicId, material]) => [
        publicId,
        { databaseId: material.id, available: material.deletedAt === null },
      ])
    ),
    new Map(
      [...patternSets].map(([publicId, patternSet]) => [
        publicId,
        { databaseId: patternSet.id, available: patternSet.status === 'active' },
      ])
    )
  )
}

async function loadRequestedMaterials(
  lines: UpdateBillOfMaterialsLineRequest[],
  trx: TransactionClientContract
) {
  const publicIds = [
    ...new Set(lines.flatMap((line) => (line.materialId ? [line.materialId] : []))),
  ]
  if (publicIds.length === 0) return new Map<string, Material>()
  const materials = await Material.queryWithDeleted()
    .useTransaction(trx)
    .whereIn('publicId', publicIds)
    .forUpdate()
  return new Map(materials.map((material) => [material.publicId, material]))
}

async function loadRequestedPatternSets(
  lines: UpdateBillOfMaterialsLineRequest[],
  trx: TransactionClientContract
) {
  const publicIds = [
    ...new Set(lines.flatMap((line) => (line.patternSetId ? [line.patternSetId] : []))),
  ]
  if (publicIds.length === 0) return new Map<string, PatternSet>()
  const patternSets = await PatternSet.query({ client: trx })
    .whereIn('publicId', publicIds)
    .forUpdate()
  return new Map(patternSets.map((patternSet) => [patternSet.publicId, patternSet]))
}
