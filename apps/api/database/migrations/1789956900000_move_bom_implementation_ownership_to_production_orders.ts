import { BaseSchema } from '@adonisjs/lucid/schema'

export default class extends BaseSchema {
  async up() {
    this.schema.raw('LOCK TABLE bills_of_materials IN ACCESS EXCLUSIVE MODE')
    this.refuseExistingImplementations(
      'Existing BOM Implementations require an explicit data migration before changing ownership.'
    )

    this.schema.alterTable('bills_of_materials', (table) => {
      table
        .integer('production_order_id')
        .nullable()
        .references('id')
        .inTable('production_orders')
        .onDelete('RESTRICT')
      table.dropColumn('product_variant_id')
    })
    this.schema.raw(`
      ALTER TABLE bills_of_materials
      ADD CONSTRAINT bills_of_materials_kind_relationship_check CHECK (
        (kind = 'template' AND production_order_id IS NULL)
        OR
        (kind = 'implementation' AND product_id IS NULL AND production_order_id IS NOT NULL)
      )
    `)
    this.schema.raw(`
      CREATE UNIQUE INDEX bills_of_materials_current_production_order_unique
      ON bills_of_materials (production_order_id)
      WHERE production_order_id IS NOT NULL AND deleted_at IS NULL
    `)
    this.schema.raw(`
      CREATE FUNCTION protect_bom_production_order() RETURNS trigger AS $$
      BEGIN
        IF NEW.production_order_id IS DISTINCT FROM OLD.production_order_id THEN
          RAISE EXCEPTION 'A BOM Implementation belongs permanently to its Production Order';
        END IF;
        RETURN NEW;
      END;
      $$ LANGUAGE plpgsql
    `)
    this.schema.raw(`
      CREATE TRIGGER protect_bom_production_order
      BEFORE UPDATE OF production_order_id ON bills_of_materials
      FOR EACH ROW EXECUTE FUNCTION protect_bom_production_order()
    `)
  }

  async down() {
    this.schema.raw('LOCK TABLE bills_of_materials IN ACCESS EXCLUSIVE MODE')
    this.refuseExistingImplementations(
      'Existing BOM Implementations require an explicit data migration before restoring Variant ownership.'
    )

    this.schema.raw('DROP TRIGGER protect_bom_production_order ON bills_of_materials')
    this.schema.raw('DROP FUNCTION protect_bom_production_order()')
    this.schema.alterTable('bills_of_materials', (table) => {
      table.dropColumn('production_order_id')
      table
        .integer('product_variant_id')
        .nullable()
        .references('id')
        .inTable('product_variants')
        .onDelete('RESTRICT')
    })
    this.schema.raw(`
      ALTER TABLE bills_of_materials
      ADD CONSTRAINT bills_of_materials_kind_relationship_check CHECK (
        (kind = 'template' AND product_variant_id IS NULL)
        OR
        (kind = 'implementation' AND product_id IS NULL AND product_variant_id IS NOT NULL)
      )
    `)
    this.schema.raw(`
      CREATE UNIQUE INDEX bills_of_materials_product_variant_unique
      ON bills_of_materials (product_variant_id)
      WHERE product_variant_id IS NOT NULL AND deleted_at IS NULL
    `)
  }

  private refuseExistingImplementations(message: string) {
    this.schema.raw(`
      DO $$
      BEGIN
        IF EXISTS (SELECT 1 FROM bills_of_materials WHERE kind = 'implementation') THEN
          RAISE EXCEPTION '${message}';
        END IF;
      END;
      $$
    `)
  }
}
