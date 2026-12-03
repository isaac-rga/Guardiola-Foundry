import { BaseSchema } from '@adonisjs/lucid/schema'

export default class extends BaseSchema {
  async up() {
    this.schema.alterTable('bills_of_materials', (table) => {
      table
        .integer('product_variant_id')
        .nullable()
        .references('id')
        .inTable('product_variants')
        .onDelete('RESTRICT')
    })
    this.schema.raw(`
      ALTER TABLE bills_of_materials
      ADD CONSTRAINT bills_of_materials_template_variant_check
      CHECK (product_variant_id IS NULL OR (kind = 'template' AND product_id IS NULL))
    `)
    this.schema.raw(`
      CREATE UNIQUE INDEX bills_of_materials_product_variant_unique
      ON bills_of_materials (product_variant_id)
      WHERE product_variant_id IS NOT NULL AND deleted_at IS NULL
    `)
  }

  async down() {
    this.schema.alterTable('bills_of_materials', (table) => {
      table.dropColumn('product_variant_id')
    })
  }
}
