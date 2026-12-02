import {
  createProductionOrder,
  getProductionOrder,
  listProductionOrders,
  updateProductionOrder,
} from '#modules/production_orders/services/production_orders_service'
import type { HttpContext } from '@adonisjs/core/http'
import { saveProductionOrderRequestSchema } from '@guardiola-foundry/shared-validation'

export default class ProductionOrdersController {
  async index({ response }: HttpContext) {
    return response.ok(await listProductionOrders())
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

  async update({ params, request, response }: HttpContext) {
    const payload = saveProductionOrderRequestSchema.safeParse(request.body())
    if (!payload.success)
      return response.unprocessableEntity({ errors: payload.error.flatten().fieldErrors })

    const order = await updateProductionOrder(params.orderNumber, payload.data)
    if (!order) return response.notFound({ message: 'Production Order not found.' })
    return response.ok(order)
  }
}
