import {
  BillOfMaterialsValidationError,
  BillOfMaterialsProductConflictError,
  associateBillOfMaterialsTemplate,
  createBillOfMaterials,
  getBillOfMaterials,
  listBillsOfMaterials,
  BillOfMaterialsDeletedConflictError,
  BillOfMaterialsNotFoundError,
  BillOfMaterialsStaleConflictError,
  BillOfMaterialsUpdateValidationError,
  updateBillOfMaterials,
  BillOfMaterialsTemplateNotFoundError,
  applyBillOfMaterialsTemplate,
  BillOfMaterialsDerivationOriginNotFoundError,
  deriveBillOfMaterialsTemplate,
  restoreBillOfMaterials,
  softDeleteBillOfMaterials,
} from '#modules/bills_of_materials/services/index'
import {
  ImplementationOrderConflictError,
  ImplementationOrderUnavailableError,
} from '#modules/bills_of_materials/services/implementation_order_slot'
import type { TemplateCatalogField } from '#modules/bills_of_materials/services/template_product_slot'
import {
  applyBillOfMaterialsTemplateRequestSchema,
  associateBillOfMaterialsTemplateProductRequestSchema,
  associateBillOfMaterialsTemplateProductVariantRequestSchema,
  createBillOfMaterialsRequestSchema,
  deriveBillOfMaterialsTemplateRequestSchema,
  billOfMaterialsRestoreConflictResponseSchema,
  listBillsOfMaterialsQuerySchema,
  updateBillOfMaterialsRequestSchema,
} from '@guardiola-foundry/shared-validation'
import type { HttpContext } from '@adonisjs/core/http'

export default class BillsOfMaterialsController {
  async index({ authenticatedSession, request, response }: HttpContext) {
    const query = listBillsOfMaterialsQuerySchema.safeParse(request.qs())
    if (!query.success) {
      return response.unprocessableEntity({ message: 'Invalid Bill of Materials filters.' })
    }
    if (query.data.includeDeleted && authenticatedSession.user.role !== 'admin') {
      return response.forbidden({ message: 'Only Admins can include deleted Bills of Materials.' })
    }
    return response.ok(
      await listBillsOfMaterials({
        search: query.data.search,
        kind: query.data.kind,
        includeDeleted: query.data.includeDeleted,
      })
    )
  }

  async show({ authenticatedSession, params, response }: HttpContext) {
    const billOfMaterials = await getBillOfMaterials(params.billOfMaterialsId, {
      includeDeleted: authenticatedSession.user.role === 'admin',
    })
    if (!billOfMaterials) return response.notFound({ message: 'Bill of Materials not found.' })
    return response.ok(billOfMaterials)
  }

  async destroy({ params, response }: HttpContext) {
    const result = await softDeleteBillOfMaterials(params.billOfMaterialsId)
    if (result === 'not-found') {
      return response.notFound({ message: 'Bill of Materials not found.' })
    }
    if (result === 'archived')
      return response.conflict({
        message: 'Unarchive the Production Order before deleting its Bill of Materials.',
      })
    return response.noContent()
  }

  async restore({ authenticatedSession, params, response }: HttpContext) {
    if (authenticatedSession.user.role !== 'admin') {
      return response.forbidden({ message: 'Only Admins can restore deleted Bills of Materials.' })
    }
    const result = await restoreBillOfMaterials(params.billOfMaterialsId)
    if (result === 'not-found') {
      return response.notFound({ message: 'Deleted Bill of Materials not found.' })
    }
    if ('conflict' in result) {
      const body = billOfMaterialsRestoreConflictResponseSchema.safeParse({
        message: `Restore blocked by ${result.conflict.name}.`,
        conflictingBillOfMaterials: result.conflict,
      })
      if (!body.success) {
        throw new Error('Bill of Materials restore conflict response is invalid.')
      }
      return response.conflict(body.data)
    }
    return response.ok(result)
  }

  async store({ authenticatedSession, request, response }: HttpContext) {
    const payload = createBillOfMaterialsRequestSchema.safeParse(request.body())
    if (!payload.success) {
      return response.unprocessableEntity({ errors: payload.error.flatten().fieldErrors })
    }

    try {
      return response.created(
        await createBillOfMaterials(authenticatedSession.user.id, payload.data)
      )
    } catch (error) {
      if (
        error instanceof BillOfMaterialsValidationError ||
        error instanceof ImplementationOrderUnavailableError
      ) {
        return response.unprocessableEntity({ errors: { [error.field]: [error.message] } })
      }
      if (error instanceof BillOfMaterialsProductConflictError) {
        return response.conflict({
          message: error.message,
          conflictingTemplate: error.conflictingTemplate,
        })
      }
      if (error instanceof ImplementationOrderConflictError) {
        return response.conflict({
          message: error.message,
          conflictingImplementation: error.conflictingImplementation,
        })
      }
      throw error
    }
  }

  async applyTemplate({ authenticatedSession, params, request, response }: HttpContext) {
    const payload = applyBillOfMaterialsTemplateRequestSchema.safeParse(request.body())
    if (!payload.success) {
      return response.unprocessableEntity({ errors: payload.error.flatten().fieldErrors })
    }

    try {
      return response.created(
        await applyBillOfMaterialsTemplate(
          params.billOfMaterialsId,
          authenticatedSession.user.id,
          payload.data
        )
      )
    } catch (error) {
      if (error instanceof BillOfMaterialsTemplateNotFoundError) {
        return response.notFound({ message: 'BOM Template not found.' })
      }
      if (
        error instanceof ImplementationOrderUnavailableError ||
        error instanceof BillOfMaterialsUpdateValidationError
      ) {
        return response.unprocessableEntity({ errors: { [error.field]: [error.message] } })
      }
      if (error instanceof ImplementationOrderConflictError) {
        return response.conflict({
          message: error.message,
          conflictingImplementation: error.conflictingImplementation,
        })
      }
      throw error
    }
  }

  async deriveTemplate({ authenticatedSession, params, request, response }: HttpContext) {
    const payload = deriveBillOfMaterialsTemplateRequestSchema.safeParse(request.body())
    if (!payload.success) {
      return response.unprocessableEntity({ errors: payload.error.flatten().fieldErrors })
    }

    try {
      return response.created(
        await deriveBillOfMaterialsTemplate(
          params.billOfMaterialsId,
          authenticatedSession.user.id,
          payload.data
        )
      )
    } catch (error) {
      if (error instanceof BillOfMaterialsDerivationOriginNotFoundError) {
        return response.notFound({ message: 'Bill of Materials origin not found.' })
      }
      if (error instanceof BillOfMaterialsValidationError) {
        return response.unprocessableEntity({ errors: { [error.field]: [error.message] } })
      }
      if (error instanceof BillOfMaterialsProductConflictError) {
        return response.conflict({
          message: error.message,
          conflictingTemplate: error.conflictingTemplate,
        })
      }
      throw error
    }
  }

  async update({ authenticatedSession, params, request, response }: HttpContext) {
    const payload = updateBillOfMaterialsRequestSchema.safeParse(request.body())
    if (!payload.success) {
      return response.unprocessableEntity({ errors: payload.error.flatten().fieldErrors })
    }

    try {
      return response.ok(
        await updateBillOfMaterials(
          params.billOfMaterialsId,
          authenticatedSession.user.id,
          payload.data
        )
      )
    } catch (error) {
      if (error instanceof BillOfMaterialsNotFoundError) {
        return response.notFound({ message: 'Bill of Materials not found.' })
      }
      if (error instanceof BillOfMaterialsUpdateValidationError) {
        return response.unprocessableEntity({ errors: { [error.field]: [error.message] } })
      }
      if (error instanceof BillOfMaterialsStaleConflictError) {
        return response.conflict({
          message: error.message,
          currentUpdatedAt: error.currentUpdatedAt,
        })
      }
      if (error instanceof BillOfMaterialsDeletedConflictError) {
        return response.conflict({ message: error.message, deleted: true })
      }
      throw error
    }
  }

  async associateProduct({ params, request, response }: HttpContext) {
    const payload = associateBillOfMaterialsTemplateProductRequestSchema.safeParse(request.body())
    if (!payload.success) {
      return response.unprocessableEntity({ errors: payload.error.flatten().fieldErrors })
    }

    return this.associateTemplate(
      params.billOfMaterialsId,
      payload.data.productId,
      'productId',
      response
    )
  }

  async associateProductVariant({ params, request, response }: HttpContext) {
    const payload = associateBillOfMaterialsTemplateProductVariantRequestSchema.safeParse(
      request.body()
    )
    if (!payload.success) {
      return response.unprocessableEntity({ errors: payload.error.flatten().fieldErrors })
    }

    return this.associateTemplate(
      params.billOfMaterialsId,
      payload.data.productVariantId,
      'productVariantId',
      response
    )
  }

  private async associateTemplate(
    billOfMaterialsId: string,
    destinationId: string,
    field: TemplateCatalogField,
    response: HttpContext['response']
  ) {
    const result = await associateBillOfMaterialsTemplate(billOfMaterialsId, destinationId, field)
    const destination = field === 'productId' ? 'Product' : 'Product Variant'
    if (result === 'template-not-found') {
      return response.notFound({ message: 'BOM Template not found.' })
    }
    if (result === 'template-already-associated') {
      return response.unprocessableEntity({
        errors: { [field]: [`A Template ${destination} association is permanent once assigned.`] },
      })
    }
    if (result === 'destination-unavailable') {
      return response.unprocessableEntity({
        errors: {
          [field]: [`BOM Templates can only be associated with an active ${destination}.`],
        },
      })
    }
    if ('conflict' in result) {
      return response.conflict({
        message: `${destination} is already associated with ${result.conflict.name}.`,
        conflictingTemplate: result.conflict,
      })
    }
    return response.ok(result)
  }
}
