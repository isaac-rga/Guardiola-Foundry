import { SoftDelete } from '#mixins/soft_delete'
import { compose } from '@adonisjs/core/helpers'
import { BaseModel, column } from '@adonisjs/lucid/orm'

export default class ProductionOrder extends compose(BaseModel, SoftDelete) {
  @column({ isPrimary: true })
  declare id: number

  @column()
  declare archived: boolean

  @column()
  declare name: string

  @column()
  declare storeReference: string | null
}
