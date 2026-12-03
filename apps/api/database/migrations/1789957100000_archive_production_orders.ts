import { BaseSchema } from '@adonisjs/lucid/schema'

export default class extends BaseSchema {
  async up() {
    this.schema.alterTable('production_orders', (table) => {
      table.boolean('archived').notNullable().defaultTo(false)
    })
  }

  async down() {
    this.schema.alterTable('production_orders', (table) => {
      table.dropColumn('archived')
    })
  }
}
