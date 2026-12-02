import type {
  ProductionOrder,
  SaveProductionOrderRequest,
} from '@guardiola-foundry/shared-types'
import { z } from 'zod'

export const productionOrderNumberSchema = z.int32().positive()

export const productionOrderSchema = z.object({
  number: productionOrderNumberSchema,
  name: z.string().min(1),
  storeReference: z.string().nullable(),
}) satisfies z.ZodType<ProductionOrder>

export const listProductionOrdersResponseSchema = z.array(productionOrderSchema)

export const saveProductionOrderRequestSchema = z.object({
  name: z
    .string('Production Order name is required.')
    .trim()
    .min(1, 'Production Order name is required.'),
  storeReference: z.string().trim().nullish(),
}) satisfies z.ZodType<SaveProductionOrderRequest>
