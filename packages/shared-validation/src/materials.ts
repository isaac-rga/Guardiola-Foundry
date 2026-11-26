import type {
  GetMaterialResponse,
  LinkMaterialSourceRequest,
  LinkMaterialSourceResponse,
  ListMaterialsQuery,
  ListMaterialsResponse,
  MaterialDetail,
  MaterialPreferredSourceSummary,
  MaterialSourceRelationshipSummary,
  MaterialSummary,
  MaterialSearchItem,
  SearchMaterialsResponse,
  ReplacePreferredSourceRequest,
  ReplacePreferredSourceResponse,
  UnlinkMaterialSourceResponse,
} from '@guardiola-foundry/shared-types'
import { z } from 'zod'

export const materialUseSchema = z.enum(['base-fabric', 'structure', 'lace'])

export const materialColorSchema = z.enum(['ivory', 'champagne', 'white'])

export const materialUnitSchema = z.literal('meter')

export const listMaterialsQuerySchema = z.object({
  search: z
    .string()
    .trim()
    .optional()
    .transform((value) => value || undefined),
  materialColor: materialColorSchema.optional(),
  materialUse: materialUseSchema.optional(),
}) satisfies z.ZodType<ListMaterialsQuery>

export const materialPreferredSourceSummarySchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  provider: z.string().min(1),
  normalizedUnitCostCents: z.number().int().nonnegative(),
  normalizedUnit: materialUnitSchema,
  needsAttention: z.boolean(),
}) satisfies z.ZodType<MaterialPreferredSourceSummary>

export const materialSummarySchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  materialColor: materialColorSchema,
  materialUse: materialUseSchema,
  materialUnit: materialUnitSchema,
  preferredSource: materialPreferredSourceSummarySchema,
  derivedUnitCostCents: z.number().int().nonnegative(),
  alternateSourceCount: z.number().int().nonnegative(),
  comments: z.string().nullable(),
}) satisfies z.ZodType<MaterialSummary>

export const listMaterialsResponseSchema = z.object({
  materials: z.array(materialSummarySchema),
}) satisfies z.ZodType<ListMaterialsResponse>

export const searchMaterialsQuerySchema = z.object({
  search: z
    .string()
    .transform((value) =>
      value
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .trim()
        .replace(/\s+/g, ' ')
        .toLocaleLowerCase(),
    )
    .pipe(z.string().min(1)),
})

export const materialSearchItemSchema = z.object({
  id: z.string().regex(/^M-\d{4,}$/),
  name: z.string().min(1),
  materialColor: materialColorSchema,
  materialUse: materialUseSchema,
  preferredSource: z.object({
    id: z.string().regex(/^S-\d{4,}$/),
    name: z.string().min(1),
    vendor: z.string().min(1),
    vendorShadeOrDetail: z.string().nullable(),
    description: z.string().nullable(),
    widthCentimeters: z.number().positive().nullable(),
    landedUnitCostCents: z.number().int().nonnegative().nullable(),
  }),
  attention: z.array(z.literal('source-needs-attention')),
}) satisfies z.ZodType<MaterialSearchItem>

export const searchMaterialsResponseSchema = z.object({
  items: z.array(materialSearchItemSchema).max(25),
  hasMore: z.boolean(),
}) satisfies z.ZodType<SearchMaterialsResponse>

export const materialSourceRelationshipSummarySchema = z.object({
  id: z.string().regex(/^S-\d{4,}$/),
  name: z.string().min(1),
  vendor: z.string().min(1),
  relationship: z.enum(['preferred', 'alternate']),
  relationshipStatus: z.enum(['active', 'historical']),
  preferredEligibility: z.enum([
    'eligible',
    'already-preferred',
    'missing-landed-unit-cost',
    'source-not-active',
  ]),
  vendorShade: z
    .object({
      id: z.number().int().positive(),
      nameOrCode: z.string().min(1),
    })
    .nullable(),
}) satisfies z.ZodType<MaterialSourceRelationshipSummary>

export const materialDetailSchema = z.object({
  id: z.string().regex(/^M-\d{4,}$/),
  name: z.string().min(1),
  materialColor: materialColorSchema,
  materialUse: materialUseSchema,
  materialUnit: materialUnitSchema,
  comments: z.string().nullable(),
  sourceRelationships: z.array(materialSourceRelationshipSummarySchema),
}) satisfies z.ZodType<MaterialDetail>

export const getMaterialResponseSchema = z.object({
  material: materialDetailSchema,
}) satisfies z.ZodType<GetMaterialResponse>

export const linkMaterialSourceRequestSchema = z.object({
  sourceId: z.string().regex(/^S-\d{4,}$/),
  vendorShadeId: z.number().int().positive().nullable().optional(),
}) satisfies z.ZodType<LinkMaterialSourceRequest>

export const linkMaterialSourceResponseSchema =
  getMaterialResponseSchema satisfies z.ZodType<LinkMaterialSourceResponse>

export const unlinkMaterialSourceResponseSchema =
  getMaterialResponseSchema satisfies z.ZodType<UnlinkMaterialSourceResponse>

export const replacePreferredSourceRequestSchema = z.object({
  sourceId: z.string().regex(/^S-\d{4,}$/),
}) satisfies z.ZodType<ReplacePreferredSourceRequest>

export const replacePreferredSourceResponseSchema =
  getMaterialResponseSchema satisfies z.ZodType<ReplacePreferredSourceResponse>
