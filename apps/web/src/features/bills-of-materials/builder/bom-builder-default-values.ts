import type { z } from 'zod'
import { BILL_OF_MATERIALS_NAME_MAX_LENGTH } from '@guardiola-foundry/shared-types'
import type {
  BillOfMaterialsDetail,
  BillOfMaterialsLine,
  BillOfMaterialsProductionOrderReference,
} from '@guardiola-foundry/shared-types'
import { createBillOfMaterialsRequestSchema } from '@guardiola-foundry/shared-validation'

import { formatProductionOrderNumber } from '@/features/production-orders/format-production-order-number'

export type BomBuilderFormValues = z.input<
  typeof createBillOfMaterialsRequestSchema
>

export type BomBuilderContext =
  | { kind: 'template'; sourceBillOfMaterials?: BillOfMaterialsDetail }
  | {
      kind: 'implementation'
      sourceBillOfMaterials?: BillOfMaterialsDetail
      productionOrder: BillOfMaterialsProductionOrderReference
    }

export function resolveBomBuilderDefaultValues({
  context,
  existing,
}: {
  context: BomBuilderContext
  existing?: BillOfMaterialsDetail
}): BomBuilderFormValues {
  if (existing) {
    const lines = existing.lines.map((line) => mapLineDefaultValues(line, true))

    if (existing.kind === 'template') {
      return {
        kind: 'template',
        name: existing.name,
        description: existing.description,
        productId: existing.product?.id ?? null,
        lines,
      }
    }

    return {
      kind: 'implementation',
      name: existing.name,
      description: existing.description,
      productionOrderNumber: existing.productionOrder!.number,
      lines,
    }
  }

  if (context.kind === 'template') {
    if (!context.sourceBillOfMaterials) {
      return {
        kind: 'template',
        name: '',
        description: null,
        productId: null,
        lines: [],
      }
    }

    return {
      kind: 'template',
      name: `${context.sourceBillOfMaterials.name} — copy`,
      description: context.sourceBillOfMaterials.description,
      productId: context.sourceBillOfMaterials.product?.id ?? null,
      lines: context.sourceBillOfMaterials.lines.map((line) =>
        mapLineDefaultValues(line, false),
      ),
    }
  }

  const { name, number } = context.productionOrder
  return {
    kind: 'implementation',
    name: `${formatProductionOrderNumber(number)} / ${name}`
      .slice(0, BILL_OF_MATERIALS_NAME_MAX_LENGTH)
      .replace(/[\uD800-\uDBFF]$/u, '')
      .trimEnd(),
    description: context.sourceBillOfMaterials?.description ?? null,
    productionOrderNumber: number,
    lines:
      context.sourceBillOfMaterials?.lines.map((line) =>
        mapLineDefaultValues(line, false),
      ) ?? [],
  }
}

function mapLineDefaultValues(
  line: BillOfMaterialsLine,
  preserveVerification: boolean,
) {
  return {
    constructionPiece: line.constructionPiece,
    materialId: line.materialId,
    materialQuantity: line.materialQuantity,
    patternSetId: line.patternSetId,
    lineNote: line.lineNote,
    verified: preserveVerification && line.verification.status === 'verified',
  }
}
