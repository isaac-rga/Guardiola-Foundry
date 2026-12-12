import User from '#models/user'
import Product from '#models/product'
import ProductVariant from '#models/product_variant'
import ProductionOrder from '#modules/production_orders/models/production_order'
import { SoftDelete } from '#mixins/soft_delete'
import BillOfMaterialLine from '#modules/bills_of_materials/models/bill_of_material_line'
import { compose } from '@adonisjs/core/helpers'
import { BaseModel, belongsTo, column, hasMany } from '@adonisjs/lucid/orm'
import type { BelongsTo, HasMany } from '@adonisjs/lucid/types/relations'
import type { BillOfMaterialsKind } from '@guardiola-foundry/shared-types'
import { DateTime } from 'luxon'

export default class BillOfMaterial extends compose(BaseModel, SoftDelete) {
  static table = 'bills_of_materials'

  @column({ isPrimary: true })
  declare id: number

  @column({ columnName: 'public_id' })
  declare publicId: string

  @column()
  declare deletedWithOrder: boolean

  @column()
  declare kind: BillOfMaterialsKind

  @column({ prepare: (value: string) => value.trim() })
  declare name: string

  @column({ prepare: (value: string | null) => value?.trim() || null })
  declare description: string | null

  @column({ columnName: 'created_by_user_id' })
  declare createdByUserId: number

  @column({ columnName: 'product_id' })
  declare productId: number | null

  @column({ columnName: 'product_variant_id' })
  declare productVariantId: number | null

  @column({ columnName: 'production_order_id' })
  declare productionOrderId: number | null

  @column({ columnName: 'origin_bill_of_materials_id' })
  declare originBillOfMaterialsId: number | null

  @column.dateTime({ autoCreate: true })
  declare createdAt: DateTime

  @column.dateTime({ autoCreate: true, autoUpdate: true })
  declare updatedAt: DateTime

  @belongsTo(() => User, { foreignKey: 'createdByUserId' })
  declare createdBy: BelongsTo<typeof User>

  @belongsTo(() => Product, { foreignKey: 'productId' })
  declare product: BelongsTo<typeof Product>

  @belongsTo(() => ProductVariant, { foreignKey: 'productVariantId' })
  declare productVariant: BelongsTo<typeof ProductVariant>

  @belongsTo(() => ProductionOrder, { foreignKey: 'productionOrderId' })
  declare productionOrder: BelongsTo<typeof ProductionOrder>

  @belongsTo(() => BillOfMaterial, { foreignKey: 'originBillOfMaterialsId' })
  declare origin: BelongsTo<typeof BillOfMaterial>

  @hasMany(() => BillOfMaterialLine, { foreignKey: 'billOfMaterialsId' })
  declare lines: HasMany<typeof BillOfMaterialLine>
}
