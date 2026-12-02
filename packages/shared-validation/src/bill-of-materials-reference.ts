import type { BillOfMaterialsReference } from '@guardiola-foundry/shared-types'
import { z } from 'zod'

export const billOfMaterialsReferenceSchema = z.object({
  id: z.string().regex(/^BOM-[A-Z2-9]{6}$/),
  name: z.string().min(1),
}) satisfies z.ZodType<BillOfMaterialsReference>
