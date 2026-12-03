import {
  authenticateAs,
  createProductionOrder,
  createProduct,
  inactivateProduct,
  createTemplate,
} from '#tests/functional/bills_of_materials/support/bom_test_support'
import db from '@adonisjs/lucid/services/db'
import testUtils from '@adonisjs/core/services/test_utils'
import type { ApiClient } from '@japa/api-client'
import { test } from '@japa/runner'

async function createSource(client: ApiClient, token: string) {
  const productionOrderNumber = await createProductionOrder(client, token, 'Atelier order')
  const response = await client
    .post('/bills-of-materials')
    .bearerToken(token)
    .json({
      kind: 'implementation',
      productionOrderNumber,
      name: 'Atelier construction',
      description: null,
      lines: [
        { constructionPiece: 'Lining', materialId: null, materialQuantity: null, lineNote: null },
      ],
    })
  response.assertStatus(201)
  return response.body()
}

test.group('Save Implementation as Product or Variant', (group) => {
  group.each.setup(() => testUtils.db('postgres_test').truncate())

  test('creates a Product with Base and its directly associated independent Template', async ({
    client,
    assert,
  }) => {
    const { token } = await authenticateAs(client, 'operator')
    const source = await createSource(client, token)
    const saved = await client
      .post(`/bills-of-materials/${source.id}/templates`)
      .bearerToken(token)
      .json({
        name: 'Reusable lining',
        catalog: { kind: 'product', name: 'Atelier gown' },
      })
    saved.assertStatus(201)
    saved.assertBodyContains({
      kind: 'template',
      name: 'Reusable lining',
      product: { name: 'Atelier gown' },
      productVariant: null,
      origin: { id: source.id, kind: 'implementation' },
      lines: [
        {
          constructionPiece: 'Lining',
          completeness: 'incomplete',
          verification: { status: 'unverified' },
        },
      ],
    })
    assert.notEqual(saved.body().lines[0].id, source.lines[0].id)
    const variants = await client
      .get(`/products/${saved.body().product.id}/variants`)
      .bearerToken(token)
    variants.assertStatus(200)
    variants.assertBodyContains({ variants: [{ name: 'Base', status: 'active' }] })
    assert.lengthOf(variants.body().variants, 1)
  })

  test('rejects an existing Product name before creating any catalog records', async ({
    client,
    assert,
  }) => {
    const { token } = await authenticateAs(client, 'operator')
    const source = await createSource(client, token)
    const productId = await createProduct(client, token, 'Atelier gown')
    const response = await client
      .post(`/bills-of-materials/${source.id}/templates`)
      .bearerToken(token)
      .json({ name: 'Reusable lining', catalog: { kind: 'product', name: '  ATELIER Gown  ' } })

    response.assertStatus(422)
    response.assertBodyContains({
      errors: { 'catalog.name': ['A Product with this name already exists.'] },
    })
    const products = await client.get('/products').bearerToken(token)
    assert.deepEqual(
      products.body().products.map((product: { id: string }) => product.id),
      [productId]
    )
    const boms = await client.get('/bills-of-materials').bearerToken(token)
    assert.deepEqual(
      boms.body().billsOfMaterials.map((bom: { id: string }) => bom.id),
      [source.id]
    )
  })

  test('creates an independent Variant slot and enforces parent availability and name uniqueness', async ({
    client,
  }) => {
    const { token } = await authenticateAs(client, 'operator')
    const source = await createSource(client, token)
    const productId = await createProduct(client, token, 'Jackie')
    const save = (name: string) =>
      client
        .post(`/bills-of-materials/${source.id}/templates`)
        .bearerToken(token)
        .json({
          name: 'Train construction',
          catalog: { kind: 'variant', productId, name },
        })
    const saved = await save('Chapel')
    saved.assertStatus(201)
    saved.assertBodyContains({
      product: null,
      productVariant: { name: 'Chapel', product: { id: productId } },
      origin: { id: source.id, kind: 'implementation' },
    })
    const duplicate = await save('chapel')
    duplicate.assertStatus(422)
    duplicate.assertBodyContains({
      errors: { 'catalog.name': ['A Variant with this name already exists for this Product.'] },
    })
    await inactivateProduct(client, token, productId)
    const unavailable = await save('Cathedral')
    unavailable.assertStatus(422)
  })

  test('only a current Implementation can create a catalog destination', async ({
    assert,
    client,
  }) => {
    const { token } = await authenticateAs(client, 'operator')
    const template = await createTemplate(client, token, 'Source Template')
    const source = await createSource(client, token)
    const payload = { name: 'New template', catalog: { kind: 'product', name: 'New product' } }
    const invalid = await client
      .post(`/bills-of-materials/${template.id}/templates`)
      .bearerToken(token)
      .json(payload)
    invalid.assertStatus(422)
    const deleted = await client.delete(`/bills-of-materials/${source.id}`).bearerToken(token)
    deleted.assertStatus(204)
    const missing = await client
      .post(`/bills-of-materials/${source.id}/templates`)
      .bearerToken(token)
      .json(payload)
    missing.assertStatus(404)
    const products = await client.get('/products').bearerToken(token)
    products.assertStatus(200)
    assert.lengthOf(products.body().products, 0)
  })

  test('rolls back either catalog destination and its Template if a copied line fails', async ({
    client,
    assert,
  }) => {
    const { token } = await authenticateAs(client, 'operator')
    const source = await createSource(client, token)
    const productId = await createProduct(client, token, 'Existing product')
    await db.rawQuery(`ALTER TABLE bill_of_materials_lines ADD CONSTRAINT reject_copied_lining
      CHECK (construction_piece <> 'Lining') NOT VALID`)
    try {
      for (const catalog of [
        { kind: 'product', name: 'Failed product' },
        { kind: 'variant', name: 'Failed variant', productId },
      ]) {
        const result = await client
          .post(`/bills-of-materials/${source.id}/templates`)
          .bearerToken(token)
          .json({ name: 'Failed template', catalog })
        result.assertStatus(500)
      }
    } finally {
      await db.rawQuery('ALTER TABLE bill_of_materials_lines DROP CONSTRAINT reject_copied_lining')
    }
    const products = await client.get('/products').bearerToken(token)
    products.assertStatus(200)
    assert.deepEqual(
      products.body().products.map((p: { id: string }) => p.id),
      [productId]
    )
    const variants = await client.get(`/products/${productId}/variants`).bearerToken(token)
    variants.assertStatus(200)
    assert.deepEqual(
      variants.body().variants.map((v: { name: string }) => v.name),
      ['Base']
    )
    const boms = await client.get('/bills-of-materials').bearerToken(token)
    boms.assertStatus(200)
    assert.deepEqual(
      boms.body().billsOfMaterials.map((b: { id: string }) => b.id),
      [source.id]
    )
  })
})
