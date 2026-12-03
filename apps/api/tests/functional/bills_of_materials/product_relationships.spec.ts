import BillOfMaterial from '#modules/bills_of_materials/models/bill_of_material'
import {
  authenticateAs,
  createProduct,
  createTemplate,
  inactivateProduct,
} from '#tests/functional/bills_of_materials/support/bom_test_support'
import testUtils from '@adonisjs/core/services/test_utils'
import type { ApiClient } from '@japa/api-client'
import { test } from '@japa/runner'

test.group('Bills of Materials', (group) => {
  group.each.setup(() => testUtils.db('postgres_test').truncate())

  test('associates an unassociated Template once and rejects reassignment', async ({ client }) => {
    const session = await authenticateAs(client, 'operator')
    const firstProductId = await createProduct(client, session.token, 'Jackie')
    const secondProductId = await createProduct(client, session.token, 'Paloma')
    const template = await createTemplate(client, session.token, 'Shared construction')

    const associated = await client
      .post(`/bills-of-materials/${template.id}/product`)
      .header('Authorization', `Bearer ${session.token}`)
      .json({ productId: firstProductId })

    associated.assertStatus(200)
    associated.assertBodyContains({
      id: template.id,
      product: { id: firstProductId, name: 'Jackie', availability: 'available' },
    })

    const reassigned = await client
      .post(`/bills-of-materials/${template.id}/product`)
      .header('Authorization', `Bearer ${session.token}`)
      .json({ productId: secondProductId })

    reassigned.assertStatus(422)
    reassigned.assertBodyContains({
      errors: { productId: ['A Template Product association is permanent once assigned.'] },
    })
  })

  test('associates separate Templates to a Product and its Variant', async ({ client }) => {
    const { token } = await authenticateAs(client, 'operator')
    const productId = await createProduct(client, token, 'Jackie')
    const variantId = await createProductVariant(client, token, productId, 'Chapel Train')
    const productTemplate = await createTemplate(client, token, 'Shared construction')
    const variantTemplate = await createTemplate(client, token, 'Train construction')
    const productAssociation = await client
      .post(`/bills-of-materials/${productTemplate.id}/product`)
      .bearerToken(token)
      .json({ productId })
    productAssociation.assertStatus(200)

    const directVariant = {
      id: variantId,
      name: 'Chapel Train',
      availability: 'available',
      product: { id: productId, name: 'Jackie', availability: 'available' },
    }
    const associated = await client
      .post(`/bills-of-materials/${variantTemplate.id}/product-variant`)
      .bearerToken(token)
      .json({ productVariantId: variantId })
    associated.assertStatus(200)
    associated.assertBodyContains({
      id: variantTemplate.id,
      product: null,
      productVariant: directVariant,
    })

    const secondProduct = await createProduct(client, token, 'Paloma')
    const secondVariant = await createProductVariant(client, token, secondProduct, 'Fishtail')
    const reassignToVariant = await client
      .post(`/bills-of-materials/${productTemplate.id}/product-variant`)
      .bearerToken(token)
      .json({ productVariantId: secondVariant })
    reassignToVariant.assertStatus(422)
    const reassignToProduct = await client
      .post(`/bills-of-materials/${variantTemplate.id}/product`)
      .bearerToken(token)
      .json({ productId: secondProduct })
    reassignToProduct.assertStatus(422)

    const variantDetail = await client
      .get(`/bills-of-materials/${variantTemplate.id}`)
      .bearerToken(token)
    variantDetail.assertStatus(200)
    variantDetail.assertBodyContains({ product: null, productVariant: directVariant })

    const productDetail = await client
      .get(`/bills-of-materials/${productTemplate.id}`)
      .bearerToken(token)
    productDetail.assertStatus(200)
    productDetail.assertBodyContains({ product: { id: productId }, productVariant: null })

    const catalog = await client
      .get('/bills-of-materials')
      .bearerToken(token)
      .qs({ search: 'Chapel Train' })
    catalog.assertStatus(200)
    catalog.assertBodyContains({
      billsOfMaterials: [{ id: variantTemplate.id, product: null, productVariant: directVariant }],
    })
  })

  test('restores a deleted Variant Template only when its slot is free', async ({
    assert,
    client,
  }) => {
    const { token } = await authenticateAs(client, 'admin')
    const productId = await createProduct(client, token, 'Jackie')
    const productVariantId = await createProductVariant(client, token, productId, 'Chapel Train')
    const first = await createTemplate(client, token, 'Original construction')
    const replacement = await createTemplate(client, token, 'Replacement construction')

    for (const { id } of [first, replacement]) {
      const association = await client
        .post(`/bills-of-materials/${id}/product-variant`)
        .bearerToken(token)
        .json({ productVariantId })
      association.assertStatus(200)

      if (id === first.id) {
        const deletion = await client.delete(`/bills-of-materials/${id}`).bearerToken(token)
        deletion.assertStatus(204)
      }
    }

    const blocked = await client.post(`/bills-of-materials/${first.id}/restore`).bearerToken(token)
    blocked.assertStatus(409)
    blocked.assertBodyContains({
      conflictingBillOfMaterials: { id: replacement.id, name: 'Replacement construction' },
    })
    const deletedReplacement = await client
      .delete(`/bills-of-materials/${replacement.id}`)
      .bearerToken(token)
    deletedReplacement.assertStatus(204)

    const restorations = await Promise.all(
      [first, replacement].map(({ id }) =>
        client.post(`/bills-of-materials/${id}/restore`).bearerToken(token)
      )
    )
    assert.deepEqual(restorations.map((response) => response.status()).sort(), [200, 409])
    const restored = restorations.find((response) => response.status() === 200)!
    restored.assertBodyContains({ deletedAt: null, productVariant: { id: productVariantId } })
    const conflict = restorations.find((response) => response.status() === 409)!
    conflict.assertBodyContains({ conflictingBillOfMaterials: { id: restored.body().id } })
  })

  test('atomically gives a Variant slot to one competing Template association', async ({
    assert,
    client,
  }) => {
    const { token } = await authenticateAs(client, 'operator')
    const productId = await createProduct(client, token, 'Jackie')
    const productVariantId = await createProductVariant(client, token, productId, 'Chapel Train')
    const first = await createTemplate(client, token, 'First construction')
    const second = await createTemplate(client, token, 'Second construction')

    const responses = await Promise.all(
      [first, second].map(({ id }) =>
        client
          .post(`/bills-of-materials/${id}/product-variant`)
          .bearerToken(token)
          .json({ productVariantId })
      )
    )
    assert.deepEqual(responses.map((response) => response.status()).sort(), [200, 409])
    const winner = responses.find((response) => response.status() === 200)!
    winner.assertBodyContains({ productVariant: { id: productVariantId } })
    const conflict = responses.find((response) => response.status() === 409)!
    conflict.assertBodyContains({ conflictingTemplate: { id: winner.body().id } })

    const catalog = await client
      .get('/bills-of-materials')
      .bearerToken(token)
      .qs({ search: productVariantId })
    catalog.assertStatus(200)
    assert.deepEqual(
      catalog.body().billsOfMaterials.map((template: { id: string }) => template.id),
      [winner.body().id]
    )
  })

  test('rejects new associations to an inactive Variant or a Variant of an unavailable Product', async ({
    client,
  }) => {
    const { token } = await authenticateAs(client, 'operator')
    const productId = await createProduct(client, token, 'Jackie')
    const name = 'Chapel Train'
    const productVariantId = await createProductVariant(client, token, productId, name)
    const variantPath = `/products/${productId}/variants/${productVariantId}`
    const template = await createTemplate(client, token, 'Pending construction')
    const associationPath = `/bills-of-materials/${template.id}/product-variant`

    const inactivated = await client
      .put(variantPath)
      .bearerToken(token)
      .json({ name, status: 'inactive' })
    inactivated.assertStatus(200)
    const inactiveVariant = await client
      .post(associationPath)
      .bearerToken(token)
      .json({ productVariantId })
    inactiveVariant.assertStatus(422)
    inactiveVariant.assertBodyContains({
      errors: {
        productVariantId: ['BOM Templates can only be associated with an active Product Variant.'],
      },
    })

    const reactivated = await client
      .put(variantPath)
      .bearerToken(token)
      .json({ name, status: 'active' })
    reactivated.assertStatus(200)
    await inactivateProduct(client, token, productId)
    const inactiveParent = await client
      .post(associationPath)
      .bearerToken(token)
      .json({ productVariantId })
    inactiveParent.assertStatus(422)

    const deleted = await client.delete(`/products/${productId}`).bearerToken(token)
    deleted.assertStatus(204)
    const deletedParent = await client
      .post(associationPath)
      .bearerToken(token)
      .json({ productVariantId })
    deletedParent.assertStatus(422)
    const detail = await client.get(`/bills-of-materials/${template.id}`).bearerToken(token)
    detail.assertStatus(200)
    detail.assertBodyContains({ product: null, productVariant: null })
  })

  test('keeps a deleted Variant association visible and read-only when its Template is restored', async ({
    client,
  }) => {
    const { token } = await authenticateAs(client, 'admin')
    const productId = await createProduct(client, token, 'Jackie')
    const productVariantId = await createProductVariant(client, token, productId, 'Chapel Train')
    const template = await createTemplate(client, token, 'Train construction')
    const pending = await createTemplate(client, token, 'Pending construction')
    const bomPath = `/bills-of-materials/${template.id}`
    const associated = await client
      .post(`${bomPath}/product-variant`)
      .bearerToken(token)
      .json({ productVariantId })
    associated.assertStatus(200)

    const deletedVariant = await client
      .delete(`/products/${productId}/variants/${productVariantId}`)
      .bearerToken(token)
    deletedVariant.assertStatus(204)
    const rejected = await client
      .post(`/bills-of-materials/${pending.id}/product-variant`)
      .bearerToken(token)
      .json({ productVariantId })
    rejected.assertStatus(422)
    const deletedTemplate = await client.delete(bomPath).bearerToken(token)
    deletedTemplate.assertStatus(204)

    const restored = await client.post(`${bomPath}/restore`).bearerToken(token)
    restored.assertStatus(200)
    restored.assertBodyContains({
      readOnlyReason: 'product-variant-deleted',
      productVariant: {
        id: productVariantId,
        availability: 'unavailable',
        product: { id: productId, availability: 'available' },
      },
    })
    const update = await client.put(bomPath).bearerToken(token).json({
      updatedAt: restored.body().updatedAt,
      name: 'Revised train construction',
      description: null,
      lines: [],
    })
    update.assertStatus(422)
    update.assertBodyContains({
      errors: {
        updatedAt: ['Restore the assigned Product Variant before editing this Bill of Materials.'],
      },
    })
  })

  test('rejects unavailable Products while preserving an existing association', async ({
    client,
  }) => {
    const session = await authenticateAs(client, 'operator')
    const inactiveProductId = await createProduct(client, session.token, 'Inactive Jackie')
    await inactivateProduct(client, session.token, inactiveProductId)
    const deletedProductId = await createProduct(client, session.token, 'Deleted Paloma')
    await client
      .delete(`/products/${deletedProductId}`)
      .header('Authorization', `Bearer ${session.token}`)

    for (const productId of [inactiveProductId, deletedProductId]) {
      const response = await client
        .post('/bills-of-materials')
        .header('Authorization', `Bearer ${session.token}`)
        .json({ kind: 'template', name: `Blocked ${productId}`, description: null, productId })

      response.assertStatus(422)
      response.assertBodyContains({
        errors: { productId: ['BOM Templates can only be associated with an active Product.'] },
      })
    }

    const activeProductId = await createProduct(client, session.token, 'Associated Jackie')
    const template = await createTemplate(client, session.token, 'Associated construction', {
      productId: activeProductId,
    })
    const updateResponse = await client
      .put(`/products/${activeProductId}`)
      .header('Authorization', `Bearer ${session.token}`)
      .json({
        name: 'Associated Jackie',
        shortDescription: null,
        lifecycleStatus: 'approved',
        productCategory: null,
        collectionId: null,
      })
    updateResponse.assertStatus(200)
    await inactivateProduct(client, session.token, activeProductId)

    const preserved = await client
      .get(`/bills-of-materials/${template.id}`)
      .header('Authorization', `Bearer ${session.token}`)

    preserved.assertStatus(200)
    preserved.assertBodyContains({
      product: { id: activeProductId, name: 'Associated Jackie', availability: 'unavailable' },
    })

    await client
      .delete(`/products/${activeProductId}`)
      .header('Authorization', `Bearer ${session.token}`)
    const preservedAfterDeletion = await client
      .get(`/bills-of-materials/${template.id}`)
      .header('Authorization', `Bearer ${session.token}`)

    preservedAfterDeletion.assertStatus(200)
    preservedAfterDeletion.assertBodyContains({
      product: { id: activeProductId, name: 'Associated Jackie', availability: 'unavailable' },
    })
  })

  test('atomically gives a Product slot to only one competing Template creation', async ({
    assert,
    client,
  }) => {
    const session = await authenticateAs(client, 'operator')
    const productId = await createProduct(client, session.token, 'Contended Jackie')

    const responses = await Promise.all(
      ['First construction', 'Second construction'].map((name) =>
        client
          .post('/bills-of-materials')
          .header('Authorization', `Bearer ${session.token}`)
          .json({ kind: 'template', name, description: null, productId })
      )
    )

    assert.deepEqual(responses.map((response) => response.status()).sort(), [201, 409])
    const conflict = responses.find((response) => response.status() === 409)!
    assert.match(conflict.body().conflictingTemplate.id, /^BOM-[A-Z2-9]{6}$/)
    assert.include(
      ['First construction', 'Second construction'],
      conflict.body().conflictingTemplate.name
    )

    const associatedCount = await BillOfMaterial.query()
      .whereNotNull('productId')
      .count('* as total')
    assert.equal(Number(associatedCount[0].$extras.total), 1)
  })

  test('atomically gives a Product slot to only one competing existing Template', async ({
    assert,
    client,
  }) => {
    const session = await authenticateAs(client, 'operator')
    const productId = await createProduct(client, session.token, 'Association race Jackie')
    const templates = await Promise.all([
      createTemplate(client, session.token, 'First existing construction'),
      createTemplate(client, session.token, 'Second existing construction'),
    ])

    const responses = await Promise.all(
      templates.map((template) =>
        client
          .post(`/bills-of-materials/${template.id}/product`)
          .header('Authorization', `Bearer ${session.token}`)
          .json({ productId })
      )
    )

    assert.deepEqual(responses.map((response) => response.status()).sort(), [200, 409])
    const winner = responses.find((response) => response.status() === 200)!
    const conflict = responses.find((response) => response.status() === 409)!
    assert.equal(conflict.body().conflictingTemplate.id, winner.body().id)

    const associated = await BillOfMaterial.query().whereNotNull('productId')
    assert.lengthOf(associated, 1)
    assert.equal(associated[0].publicId, winner.body().id)
  })
})

async function createProductVariant(
  client: ApiClient,
  token: string,
  productId: string,
  name: string
) {
  const response = await client
    .post(`/products/${productId}/variants`)
    .bearerToken(token)
    .json({ name })
  response.assertStatus(201)
  return response.body().id as string
}
