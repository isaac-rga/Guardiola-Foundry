import { BaseModel, column } from '@adonisjs/lucid/orm'

export default class ProductionOrder extends BaseModel {
  @column({ isPrimary: true })
  declare id: number

  @column()
  declare archived: boolean

  @column()
  declare name: string

  @column()
  declare storeReference: string | null
}
