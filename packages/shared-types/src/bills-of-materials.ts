export const BILL_OF_MATERIALS_NAME_MAX_LENGTH = 255
export const BOM_LINE_CONSTRUCTION_PIECE_MAX_LENGTH = 255

export type BillOfMaterialsKind = 'template' | 'implementation'
export type BillOfMaterialsReferenceAvailability = 'available' | 'unavailable'
export type BillOfMaterialsReadOnlyReason =
  | 'production-order-archived'
  | 'production-order-deleted'
  | 'bom-deleted'
  | 'product-deleted'
  | 'product-variant-deleted'
  | null

export interface BillOfMaterialsUserReference {
  id: number
  email: string
}

export interface BillOfMaterialsProductReference {
  id: string
  name: string
  availability: BillOfMaterialsReferenceAvailability
}

export interface BillOfMaterialsProductVariantReference {
  id: string
  name: string
  availability: BillOfMaterialsReferenceAvailability
  product: BillOfMaterialsProductReference
}

export interface BillOfMaterialsProductionOrderReference {
  number: number
  name: string
}

export interface BillOfMaterialsReference {
  id: string
  name: string
}

export interface BillOfMaterialsRestoreConflictResponse {
  message: string
  conflictingBillOfMaterials: BillOfMaterialsReference
}

export interface BillOfMaterialsOriginReference extends BillOfMaterialsReference {
  kind: BillOfMaterialsKind
  availability: BillOfMaterialsReferenceAvailability
}

export interface BillOfMaterialsSummary {
  id: string
  kind: BillOfMaterialsKind
  name: string
  description: string | null
  product: BillOfMaterialsProductReference | null
  productVariant: BillOfMaterialsProductVariantReference | null
  productionOrder: BillOfMaterialsProductionOrderReference | null
  origin: BillOfMaterialsOriginReference | null
  deletedAt: string | null
  descendantCount: number
  readOnlyReason: BillOfMaterialsReadOnlyReason
  lineCount: number
  verifiedLineCount: number
  attentionCount: number
  costProjection: BillOfMaterialsCostProjection
  createdBy: BillOfMaterialsUserReference
  createdAt: string
  updatedAt: string
}

export interface ListBillsOfMaterialsQuery {
  search?: string
  kind?: BillOfMaterialsKind
  includeDeleted?: boolean
}

export interface BillsOfMaterialsCatalogSummary {
  totalAvailable: number
  templateCount: number
  implementationCount: number
  withUnverifiedLinesCount: number
}

export interface ListBillsOfMaterialsResponse {
  billsOfMaterials: BillOfMaterialsSummary[]
  summary: BillsOfMaterialsCatalogSummary
}

export interface BillOfMaterialsLineMaterial {
  id: string
  name: string
  preferredSource: BillOfMaterialsLinePreferredSource | null
}

export interface BillOfMaterialsLinePreferredSource {
  id: string
  name: string
  vendor: string
  vendorShadeOrDetail: string | null
  widthCentimeters: number | null
  landedUnitCostCents: number | null
}

export type BillOfMaterialsLineAttention =
  | 'material-needs-attention'
  | 'source-needs-attention'
  | 'pattern-needs-attention'

export interface BillOfMaterialsLinePatternSet {
  id: string
  name: string
  status: 'active' | 'retired'
  quantityProposalCount: number
}

export type BillOfMaterialsCostProjectionExclusionReason =
  | 'missing-material'
  | 'missing-material-quantity'
  | 'no-usable-landed-unit-cost'

export interface BillOfMaterialsLineCostProjection {
  amountCents: number | null
  exclusionReason: BillOfMaterialsCostProjectionExclusionReason | null
}

export interface BillOfMaterialsCostProjection {
  availability: 'complete' | 'partial' | 'unavailable'
  amountCents: number | null
  excludedLineCount: number
}

export type BillOfMaterialsLineVerification =
  | {
      status: 'unverified'
      verifiedBy: null
      verifiedAt: null
    }
  | {
      status: 'verified'
      verifiedBy: BillOfMaterialsUserReference
      verifiedAt: string
    }

export interface BillOfMaterialsLine {
  id: string
  constructionPiece: string
  materialId: string | null
  material: BillOfMaterialsLineMaterial | null
  materialQuantity: number | null
  patternSetId: string | null
  patternSet: BillOfMaterialsLinePatternSet | null
  lineNote: string | null
  order: number
  completeness: 'complete' | 'incomplete'
  verification: BillOfMaterialsLineVerification
  attention: BillOfMaterialsLineAttention[]
  costProjection: BillOfMaterialsLineCostProjection
}

export interface BillOfMaterialsDetail extends BillOfMaterialsSummary {
  lines: BillOfMaterialsLine[]
  costProjection: BillOfMaterialsCostProjection
}

export interface CreateBillOfMaterialsLineRequest {
  constructionPiece: string
  materialId: string | null
  materialQuantity: number | null
  patternSetId: string | null
  lineNote: string | null
  verified: boolean
}

export interface CreateBillOfMaterialsTemplateRequest {
  kind: 'template'
  name: string
  description: string | null
  productId: string | null
  lines: CreateBillOfMaterialsLineRequest[]
}

export interface CreateBillOfMaterialsImplementationRequest {
  kind: 'implementation'
  name: string
  description: string | null
  productionOrderNumber: number
  lines: CreateBillOfMaterialsLineRequest[]
}

export type CreateBillOfMaterialsRequest =
  | CreateBillOfMaterialsTemplateRequest
  | CreateBillOfMaterialsImplementationRequest

export interface UpdateBillOfMaterialsLineRequest extends CreateBillOfMaterialsLineRequest {
  id: string | null
}

export interface UpdateBillOfMaterialsRequest {
  updatedAt: string
  name: string
  description: string | null
  lines: UpdateBillOfMaterialsLineRequest[]
}

export interface AssociateBillOfMaterialsTemplateProductRequest {
  productId: string
  productVariantId?: never
}

export interface AssociateBillOfMaterialsTemplateProductVariantRequest {
  productVariantId: string
  productId?: never
}

export type AssociateBillOfMaterialsTemplateRequest =
  | AssociateBillOfMaterialsTemplateProductRequest
  | AssociateBillOfMaterialsTemplateProductVariantRequest

export interface ApplyBillOfMaterialsTemplateRequest {
  lines?: UpdateBillOfMaterialsLineRequest[]
  name: string
  productionOrderNumber: number
}

export type DeriveBillOfMaterialsTemplateRequest =
  | { name: string; productId?: string | null; catalog?: never }
  | {
      name: string
      productId?: never
      catalog:
        | { kind: 'product'; name: string }
        | { kind: 'variant'; name: string; productId: string }
    }
