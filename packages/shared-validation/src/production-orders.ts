import type {
  ProductionOrder,
  ProductionOrderDetail,
  SaveProductionOrderRequest,
} from '@guardiola-foundry/shared-types'
import { z } from 'zod'
import { billOfMaterialsReferenceSchema } from './bill-of-materials-reference.js'

export const productionOrderNumberSchema = z.int32().positive()

export const productionOrderSchema = z.object({
  number: productionOrderNumberSchema,
  name: z.string().min(1),
  storeReference: z.string().nullable(),
}) satisfies z.ZodType<ProductionOrder>

export const productionOrderDetailSchema = productionOrderSchema.extend({
  archived: z.boolean(),
  currentImplementation: billOfMaterialsReferenceSchema.nullable(),
}) satisfies z.ZodType<ProductionOrderDetail>

export const unarchiveProductionOrderResponseSchema = z.object({
  order: productionOrderDetailSchema,
  recoveredImplementation: billOfMaterialsReferenceSchema.nullable(),
})

export const listProductionOrdersResponseSchema = z.array(productionOrderSchema)

export const saveProductionOrderRequestSchema = z.object({
  name: z
    .string('Production Order name is required.')
    .trim()
    .min(1, 'Production Order name is required.'),
  storeReference: z.string().trim().nullish(),
}) satisfies z.ZodType<SaveProductionOrderRequest>
