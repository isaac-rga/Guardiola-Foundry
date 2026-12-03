import {
  archiveProductionOrder,
  createProductionOrder,
  getProductionOrder,
  listProductionOrders,
  unarchiveProductionOrder,
  updateProductionOrder,
} from '#modules/production_orders/services/production_orders_service'
import type { HttpContext } from '@adonisjs/core/http'
import { saveProductionOrderRequestSchema } from '@guardiola-foundry/shared-validation'

export default class ProductionOrdersController {
  async index({ request, response }: HttpContext) {
    return response.ok(await listProductionOrders(request.input('archived') === 'true'))
  }

  async store({ request, response }: HttpContext) {
    const payload = saveProductionOrderRequestSchema.safeParse(request.body())
    if (!payload.success)
      return response.unprocessableEntity({ errors: payload.error.flatten().fieldErrors })

    return response.created(await createProductionOrder(payload.data))
  }

  async show({ params, response }: HttpContext) {
    const order = await getProductionOrder(params.orderNumber)
    if (!order) return response.notFound({ message: 'Production Order not found.' })
    return response.ok(order)
  }

  async archive({ params, response }: HttpContext) {
    const order = await archiveProductionOrder(params.orderNumber)
    if (!order) return response.notFound({ message: 'Active Production Order not found.' })
    return response.ok(order)
  }

  async unarchive({ authenticatedSession, params, response }: HttpContext) {
    if (authenticatedSession.user.role !== 'admin') {
      return response.forbidden({ message: 'Only Admins can unarchive Production Orders.' })
    }
    const result = await unarchiveProductionOrder(params.orderNumber)
    if (!result) return response.notFound({ message: 'Archived Production Order not found.' })
    return response.ok(result)
  }

  async update({ params, request, response }: HttpContext) {
    const payload = saveProductionOrderRequestSchema.safeParse(request.body())
    if (!payload.success)
      return response.unprocessableEntity({ errors: payload.error.flatten().fieldErrors })

    const order = await updateProductionOrder(params.orderNumber, payload.data)
    if (!order) return response.notFound({ message: 'Production Order not found.' })
    return response.ok(order)
  }
}
