import testUtils from '@adonisjs/core/services/test_utils'
import { test } from '@japa/runner'
import {
  authenticateAs,
  createImplementation,
  createProductionOrder,
} from '#tests/functional/bills_of_materials/support/bom_test_support'

test.group('Production Order archiving', (group) => {
  group.each.setup(() => testUtils.db('postgres_test').truncate())

  test('archives a finished piece for consultation and retains its current Implementation', async ({
    assert,
    client,
  }) => {
    const { token } = await authenticateAs(client, 'operator')
    const number = await createProductionOrder(client, token, 'Finished veil')
    const { id } = await createImplementation(client, token, number, 'Veil construction')
    const path = `/production-orders/${number}`
    const archived = await client.post(`${path}/archive`).bearerToken(token)
    archived.assertStatus(200)

    const active = await client.get('/production-orders').bearerToken(token)
    assert.notInclude(
      active.body().map((order: { number: number }) => order.number),
      number
    )
    const archive = await client.get('/production-orders').qs({ archived: true }).bearerToken(token)
    archive.assertBodyContains([{ number }])
    const detail = await client.get(path).bearerToken(token)
    detail.assertBodyContains({ number, archived: true, currentImplementation: { id } })
    const bom = await client.get(`/bills-of-materials/${id}`).bearerToken(token)
    bom.assertStatus(200)
    bom.assertBodyContains({ readOnlyReason: 'production-order-archived' })
    const editBom = await client.put(`/bills-of-materials/${id}`).bearerToken(token).json({
      name: 'Changed',
      description: null,
      updatedAt: bom.body().updatedAt,
      lines: [],
    })
    editBom.assertStatus(422)
    const deleteBom = await client.delete(`/bills-of-materials/${id}`).bearerToken(token)
    deleteBom.assertStatus(409)
    const edit = await client.put(path).bearerToken(token).json({ name: 'Edited' })
    edit.assertStatus(404)
  })

  test('only an Admin can return an archived piece to active use with its current BOM or a free slot', async ({
    client,
  }) => {
    const { token } = await authenticateAs(client, 'operator')
    const { token: admin } = await authenticateAs(client, 'admin')
    for (const withBom of [true, false]) {
      const number = await createProductionOrder(client, token, 'Finished piece')
      if (withBom) {
        const previous = await createImplementation(
          client,
          token,
          number,
          'Superseded construction'
        )
        const deleted = await client.delete(`/bills-of-materials/${previous.id}`).bearerToken(token)
        deleted.assertStatus(204)
      }
      const current = withBom
        ? await createImplementation(client, token, number, 'Current BOM')
        : null
      const path = `/production-orders/${number}`
      const anonymousArchive = await client.post(`${path}/archive`)
      anonymousArchive.assertStatus(401)
      const archive = await client.post(`${path}/archive`).bearerToken(token)
      archive.assertStatus(200)
      const anonymousUnarchive = await client.post(`${path}/unarchive`)
      anonymousUnarchive.assertStatus(401)
      const forbidden = await client.post(`${path}/unarchive`).bearerToken(token)
      forbidden.assertStatus(403)
      const result = await client.post(`${path}/unarchive`).bearerToken(admin)
      result.assertStatus(200)
      result.assertBodyContains({
        order: { number, archived: false, currentImplementation: current && { id: current.id } },
        recoveredImplementation: null,
      })
      const active = await client.get('/production-orders').bearerToken(token)
      active.assertBodyContains([{ number }])
    }
  })

  test('recovers the last deleted Implementation even when it was created first', async ({
    client,
  }) => {
    const { token } = await authenticateAs(client, 'operator')
    const { token: admin } = await authenticateAs(client, 'admin')
    const number = await createProductionOrder(client, token, 'Finished gown')
    const path = `/production-orders/${number}`
    const first = await createImplementation(client, token, number, 'Final construction')
    const firstPath = `/bills-of-materials/${first.id}`
    const deletedFirst = await client.delete(firstPath).bearerToken(token)
    deletedFirst.assertStatus(204)
    const second = await createImplementation(client, token, number, 'Earlier construction')
    const deletedSecond = await client.delete(`/bills-of-materials/${second.id}`).bearerToken(token)
    deletedSecond.assertStatus(204)
    const restoredFirst = await client.post(`${firstPath}/restore`).bearerToken(admin)
    restoredFirst.assertStatus(200)
    const lastDeleted = await client.delete(firstPath).bearerToken(token)
    lastDeleted.assertStatus(204)
    const archived = await client.post(`${path}/archive`).bearerToken(token)
    archived.assertStatus(200)
    const manualRestore = await client.post(`${firstPath}/restore`).bearerToken(admin)
    manualRestore.assertStatus(404)
    const newBom = await client.post('/bills-of-materials').bearerToken(token).json({
      kind: 'implementation',
      name: 'Changed',
      description: null,
      productionOrderNumber: number,
      lines: [],
    })
    newBom.assertStatus(422)
    const result = await client.post(`${path}/unarchive`).bearerToken(admin)
    result.assertStatus(200)
    const recovered = { id: first.id, name: 'Final construction' }
    result.assertBodyContains({
      order: { number, archived: false, currentImplementation: recovered },
      recoveredImplementation: recovered,
    })
    const detail = await client.get(path).bearerToken(token)
    detail.assertBodyContains({ currentImplementation: recovered })
  })

  test('returns a consistent order detail while unarchiving its only deleted BOM', async ({
    client,
  }) => {
    const { token } = await authenticateAs(client, 'admin')
    const number = await createProductionOrder(client, token, 'Silk train')
    const { id } = await createImplementation(client, token, number, 'Train materials')
    const deleted = await client.delete(`/bills-of-materials/${id}`).bearerToken(token)
    deleted.assertStatus(204)
    const path = `/production-orders/${number}`
    const archive = await client.post(`${path}/archive`).bearerToken(token)
    archive.assertStatus(200)
    const [unarchive, ...readers] = await Promise.all([
      client.post(`${path}/unarchive`).bearerToken(token),
      ...Array.from({ length: 8 }, () => client.get(path).bearerToken(token)),
    ])
    unarchive.assertStatus(200)
    const recovered = { id, name: 'Train materials' }
    unarchive.assertBodyContains({
      order: { number, archived: false, currentImplementation: recovered },
      recoveredImplementation: recovered,
    })
    for (const detail of readers) {
      detail.assertStatus(200)
      detail.assertBodyContains({
        number,
        currentImplementation: detail.body().archived ? null : recovered,
      })
    }
  })
})
