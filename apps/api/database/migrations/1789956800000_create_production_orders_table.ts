import { BaseSchema } from '@adonisjs/lucid/schema'

export default class extends BaseSchema {
  async up() {
    this.schema.createTable('production_orders', (table) => {
      table.increments('id')
      table.text('name').notNullable()
      table.text('store_reference').nullable()
    })
  }

  async down() {
    this.schema.dropTable('production_orders')
  }
}
