import { BaseSchema } from '@adonisjs/lucid/schema'

export default class extends BaseSchema {
  async up() {
    this.schema.alterTable('production_orders', (table) => {
      table.timestamp('deleted_at', { useTz: true }).nullable()
    })
    this.schema.alterTable('bills_of_materials', (table) => {
      table.boolean('deleted_with_order').notNullable().defaultTo(false)
      table.check(
        'NOT deleted_with_order OR (production_order_id IS NOT NULL AND deleted_at IS NOT NULL)',
        [],
        'bom_order_cancellation_requires_deleted_implementation'
      )
    })
    this.schema.raw(
      'CREATE UNIQUE INDEX bom_deleted_with_order ON bills_of_materials (production_order_id) WHERE deleted_with_order'
    )
  }

  async down() {
    this.schema.alterTable('bills_of_materials', (table) => {
      table.dropColumn('deleted_with_order')
    })
    this.schema.alterTable('production_orders', (table) => {
      table.dropColumn('deleted_at')
    })
  }
}
