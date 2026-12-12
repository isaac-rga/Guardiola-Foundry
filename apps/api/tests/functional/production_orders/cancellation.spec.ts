import db from '@adonisjs/lucid/services/db'
import testUtils from '@adonisjs/core/services/test_utils'
import { test } from '@japa/runner'
import {
  authenticateAs,
  createImplementation,
  createProductionOrder,
} from '#tests/functional/bills_of_materials/support/bom_test_support'

test.group('Production Order cancellation', (group) => {
  group.each.setup(() => testUtils.db('postgres_test').truncate())

  test('an Admin restores an order cancelled with an empty slot without recovering earlier BOMs', async ({
    client,
  }) => {
    const { token } = await authenticateAs(client, 'operator')
    const { token: admin } = await authenticateAs(client, 'admin')
    const number = await createProductionOrder(client, token, 'Lace veil')
    const path = `/production-orders/${number}`
    const old = await createImplementation(client, token, number, 'Earlier veil')
    const oldPath = `/bills-of-materials/${old.id}`
    const removeOld = await client.delete(oldPath).bearerToken(token)
    removeOld.assertStatus(204)
    const cancelled = await client.delete(path).bearerToken(token)
    cancelled.assertStatus(204)
    const hidden = await client.get(path).bearerToken(token)
    hidden.assertStatus(404)
    const active = await client.get('/production-orders').bearerToken(token)
    active.assertBody([])
    const retained = await client.get(oldPath).bearerToken(admin)
    retained.assertBodyContains({
      readOnlyReason: 'production-order-deleted',
      productionOrder: { number, name: 'Lace veil' },
    })
    const restoreOld = await client.post(`${oldPath}/restore`).bearerToken(admin)
    restoreOld.assertStatus(404)
    const forbidden = await client.post(`${path}/restore`).bearerToken(token)
    forbidden.assertStatus(403)
    const forbiddenList = await client.get('/production-orders?deleted=true').bearerToken(token)
    forbiddenList.assertStatus(403)
    const deletedList = await client.get('/production-orders?deleted=true').bearerToken(admin)
    deletedList.assertBodyContains([{ number }])
    const restored = await client.post(`${path}/restore`).bearerToken(admin)
    restored.assertStatus(200)
    restored.assertBodyContains({ number, name: 'Lace veil', currentImplementation: null })
    const stillDeleted = await client.get(oldPath).bearerToken(token)
    stillDeleted.assertStatus(404)
  })

  test('cancels and recovers the current Implementation with its lines and derived Template Origin', async ({
    client,
    assert,
  }) => {
    const { token } = await authenticateAs(client, 'operator')
    const { token: admin } = await authenticateAs(client, 'admin')
    const number = await createProductionOrder(client, token, 'Lined gown')
    const path = `/production-orders/${number}`
    const previous = await createImplementation(client, token, number, 'Superseded')
    const removePrevious = await client
      .delete(`/bills-of-materials/${previous.id}`)
      .bearerToken(token)
    removePrevious.assertStatus(204)
    const bom = await client
      .post('/bills-of-materials')
      .bearerToken(token)
      .json({
        kind: 'implementation',
        name: 'Final lining',
        description: null,
        productionOrderNumber: number,
        lines: [
          {
            constructionPiece: 'Lining',
            materialId: null,
            materialQuantity: null,
            lineNote: 'Silk',
          },
        ],
      })
    bom.assertStatus(201)
    const bomPath = `/bills-of-materials/${bom.body().id}`
    const derived = await client
      .post(`${bomPath}/templates`)
      .bearerToken(token)
      .json({ name: 'Reusable lining' })
    derived.assertStatus(201)
    const derivedPath = `/bills-of-materials/${derived.body().id}`
    const anonymousDelete = await client.delete(path)
    anonymousDelete.assertStatus(401)
    const cancelled = await client.delete(path).bearerToken(token)
    cancelled.assertStatus(204)
    const hidden = await client.get(bomPath).bearerToken(token)
    hidden.assertStatus(404)
    const list = await client.get('/bills-of-materials').bearerToken(token)
    assert.deepEqual(
      list.body().billsOfMaterials.map((item: { id: string }) => item.id),
      [derived.body().id]
    )
    const unavailableOrigin = await client.get(derivedPath).bearerToken(token)
    unavailableOrigin.assertBodyContains({
      origin: { id: bom.body().id, availability: 'unavailable' },
    })
    const anonymousRestore = await client.post(`${path}/restore`)
    anonymousRestore.assertStatus(401)
    const restored = await client.post(`${path}/restore`).bearerToken(admin)
    restored.assertBodyContains({ number, currentImplementation: { id: bom.body().id } })
    const recovered = await client.get(bomPath).bearerToken(token)
    assert.deepEqual(recovered.body().lines, bom.body().lines)
    const previousDetail = await client.get(`/bills-of-materials/${previous.id}`).bearerToken(token)
    previousDetail.assertStatus(404)
    const availableOrigin = await client.get(derivedPath).bearerToken(token)
    availableOrigin.assertBodyContains({ origin: { id: bom.body().id, availability: 'available' } })
  })

  test('rolls back the BOM transition if the order change fails during deletion or restoration', async ({
    client,
  }) => {
    const { token } = await authenticateAs(client, 'admin')
    const { token: operator } = await authenticateAs(client, 'operator')
    const number = await createProductionOrder(client, token, 'Rollback gown')
    const path = `/production-orders/${number}`
    const { id } = await createImplementation(client, token, number, 'Rollback lining')
    const bomPath = `/bills-of-materials/${id}`
    await db.rawQuery(
      'ALTER TABLE production_orders ADD CONSTRAINT prevent_order_delete CHECK (deleted_at IS NULL)'
    )
    try {
      const failure = await client.delete(path).bearerToken(token)
      failure.assertStatus(500)
      const active = await client.get(path).bearerToken(token)
      active.assertBodyContains({ currentImplementation: { id } })
      const current = await client.get(bomPath).bearerToken(token)
      current.assertStatus(200)
    } finally {
      await db.rawQuery('ALTER TABLE production_orders DROP CONSTRAINT prevent_order_delete')
    }
    const cancelled = await client.delete(path).bearerToken(token)
    cancelled.assertStatus(204)
    await db.rawQuery(
      'ALTER TABLE production_orders ADD CONSTRAINT prevent_order_restore CHECK (deleted_at IS NOT NULL)'
    )
    try {
      const failure = await client.post(`${path}/restore`).bearerToken(token)
      failure.assertStatus(500)
      const hidden = await client.get(path).bearerToken(token)
      hidden.assertStatus(404)
      const deletedBom = await client.get(bomPath).bearerToken(operator)
      deletedBom.assertStatus(404)
    } finally {
      await db.rawQuery('ALTER TABLE production_orders DROP CONSTRAINT prevent_order_restore')
    }
    const recovered = await client.post(`${path}/restore`).bearerToken(token)
    recovered.assertBodyContains({ currentImplementation: { id } })
  })
})
