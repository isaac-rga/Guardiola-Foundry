import {
  MATERIAL_IMPORT_FIXTURE,
  MATERIAL_SOURCE_IMPORT_FIXTURE,
} from '#database/fixtures/materials_import_fixture'
import { importMaterialsFromRows } from '#modules/materials/materials_importer'
import testUtils from '@adonisjs/core/services/test_utils'
import type { ApiClient } from '@japa/api-client'
import { test } from '@japa/runner'
import {
  authenticateAs,
  createProductionOrder,
  createTemplate,
} from '#tests/functional/bills_of_materials/support/bom_test_support'

const incompleteLine = {
  constructionPiece: 'Chapel train',
  materialId: null,
  materialQuantity: null,
  patternSetId: null,
  lineNote: 'Awaiting construction trial',
  verified: false,
}

test.group('BOM Implementation ownership by Production Orders', (group) => {
  group.each.setup(() => testUtils.db('postgres_test').truncate())

  test('saves and reopens incomplete requirements for a permanent owner with an independent name', async ({
    client,
  }) => {
    const { token } = await authenticateAs(client, 'operator')
    const order = await createProductionOrder(client, token, 'Custom veil')
    const otherOrder = await createProductionOrder(client, token, 'Sample veil')
    const getOrder = () => requestOrder(client, token, order)
    const emptyOrder = await getOrder()
    emptyOrder.assertBodyContains({ currentImplementation: null })

    const name = 'Chapel train requirements'
    const created = await createImplementation(client, token, order, name)
    created.assertStatus(201)
    const { id, updatedAt, lines } = created.body()
    const path = `/bills-of-materials/${id}`
    const draftLine = { ...incompleteLine, id: lines[0].id }
    created.assertBodyContains({
      name,
      product: null,
      productionOrder: { number: order, name: 'Custom veil' },
      lines: [
        {
          constructionPiece: incompleteLine.constructionPiece,
          completeness: 'incomplete',
          verification: { status: 'unverified' },
        },
      ],
    })
    const withImplementation = await getOrder()
    withImplementation.assertBodyContains({ currentImplementation: { id, name } })

    const attemptedMove = await client
      .put(path)
      .bearerToken(token)
      .json({
        updatedAt,
        description: null,
        name,
        productionOrderNumber: otherOrder,
        lines: [draftLine],
      })
    attemptedMove.assertStatus(422)

    const prematureVerification = await client
      .put(path)
      .bearerToken(token)
      .json({ updatedAt, description: null, name, lines: [{ ...draftLine, verified: true }] })
    prematureVerification.assertStatus(422)

    const revisedNote = 'Still awaiting quantity'
    const edited = await client
      .put(path)
      .bearerToken(token)
      .json({
        updatedAt,
        description: null,
        name,
        lines: [{ ...draftLine, lineNote: revisedNote }],
      })
    edited.assertStatus(200)
    edited.assertBodyContains({
      productionOrder: { number: order },
      lines: [{ id: lines[0].id, completeness: 'incomplete', lineNote: revisedNote }],
    })

    const sameName = await createImplementation(client, token, otherOrder, name)
    sameName.assertStatus(201)
    const renamedOrder = await client
      .put(`/production-orders/${order}`)
      .bearerToken(token)
      .json({ name: 'Renamed veil' })
    renamedOrder.assertStatus(200)
    const updatedOrder = await getOrder()
    updatedOrder.assertBodyContains({
      name: 'Renamed veil',
      currentImplementation: { id, name },
    })
    const detail = await client.get(path).bearerToken(token)
    detail.assertStatus(200)
    detail.assertBodyContains({
      id,
      name,
      productionOrder: { number: order, name: 'Renamed veil' },
      lines: [{ id: lines[0].id, completeness: 'incomplete', lineNote: revisedNote }],
    })

    const catalog = await client
      .get('/bills-of-materials')
      .bearerToken(token)
      .qs({ search: 'Renamed veil', kind: 'implementation' })
    catalog.assertStatus(200)
    catalog.assertBodyContains({ billsOfMaterials: [{ id, productionOrder: { number: order } }] })

    // The fixture defines a Material and its source without inventory for the order.
    await importMaterialsFromRows(MATERIAL_SOURCE_IMPORT_FIXTURE, MATERIAL_IMPORT_FIXTURE)
    const completed = await client
      .put(path)
      .bearerToken(token)
      .json({
        updatedAt: detail.body().updatedAt,
        description: null,
        name,
        lines: [
          {
            ...draftLine,
            lineNote: revisedNote,
            materialId: 'M-0001',
            materialQuantity: 2,
            verified: true,
          },
        ],
      })
    completed.assertStatus(200)
    completed.assertBodyContains({
      lines: [{ id: draftLine.id, completeness: 'complete', verification: { status: 'verified' } }],
    })
  })

  test('rejects the retired Variant payload and a missing Production Order', async ({ client }) => {
    const { token } = await authenticateAs(client, 'operator')
    const legacy = await client.post('/bills-of-materials').bearerToken(token).json({
      kind: 'implementation',
      name: 'Veil materials',
      description: null,
      productVariantId: 'PV-ABCDEF',
    })
    legacy.assertStatus(422)
    const missing = await createImplementation(client, token, 2147483647, 'Veil materials')
    missing.assertStatus(422)
    missing.assertBodyContains({
      errors: { productionOrderNumber: ['Select an active Production Order.'] },
    })
  })

  test('replaces a deleted Implementation and restores its identity, lines, and Origin only into a free slot', async ({
    client,
  }) => {
    const { token } = await authenticateAs(client, 'operator')
    const { token: admin } = await authenticateAs(client, 'admin')
    const order = await createProductionOrder(client, token, 'Custom veil')
    const template = await createTemplate(client, token, 'Veil construction')
    const applied = await client
      .post(`/bills-of-materials/${template.id}/implementations`)
      .bearerToken(token)
      .json({ productionOrderNumber: order, name: 'First construction' })
    applied.assertStatus(201)
    const { id, updatedAt } = applied.body()
    const path = `/bills-of-materials/${id}`
    const edited = await client
      .put(path)
      .bearerToken(token)
      .json({
        updatedAt,
        description: null,
        name: 'First construction',
        lines: [{ ...incompleteLine, id: null }],
      })
    edited.assertStatus(200)
    const lineId = edited.body().lines[0].id

    const deleted = await client.delete(path).bearerToken(token)
    deleted.assertStatus(204)
    const withVacancy = await requestOrder(client, token, order)
    withVacancy.assertBodyContains({ currentImplementation: null })
    const forbidden = await client.post(`${path}/restore`).bearerToken(token)
    forbidden.assertStatus(403)

    const replacement = await createImplementation(client, token, order, 'Replacement')
    replacement.assertStatus(201)
    const replacementId = replacement.body().id
    const blocked = await client.post(`${path}/restore`).bearerToken(admin)
    blocked.assertStatus(409)
    blocked.assertBodyContains({ conflictingBillOfMaterials: { id: replacementId } })

    await deleteImplementation(client, token, replacementId)
    const restored = await client.post(`${path}/restore`).bearerToken(admin)
    restored.assertStatus(200)
    restored.assertBodyContains({
      id,
      deletedAt: null,
      origin: { id: template.id },
      productionOrder: { number: order },
      lines: [{ id: lineId, completeness: 'incomplete' }],
    })
    const afterRestoration = await requestOrder(client, token, order)
    afterRestoration.assertBodyContains({ currentImplementation: { id } })
  })

  test('serializes concurrent creates, restores, and mixed claims for one order', async ({
    assert,
    client,
  }) => {
    const { token } = await authenticateAs(client, 'operator')
    const { token: admin } = await authenticateAs(client, 'admin')
    const order = await createProductionOrder(client, token, 'Custom veil')

    const claims = await Promise.all([
      createImplementation(client, token, order, 'First draft'),
      createImplementation(client, token, order, 'Second draft'),
    ])
    assert.sameMembers(
      claims.map((claim) => claim.status()),
      [201, 409]
    )
    const first = claims.find((claim) => claim.status() === 201)!.body().id
    await deleteImplementation(client, token, first)

    const replacement = await createImplementation(client, token, order, 'Third draft')
    replacement.assertStatus(201)
    const second = replacement.body().id
    await deleteImplementation(client, token, second)

    const restore = (id: string) =>
      client.post(`/bills-of-materials/${id}/restore`).bearerToken(admin)
    const restores = await Promise.all([restore(first), restore(second)])
    assert.sameMembers(
      restores.map((claim) => claim.status()),
      [200, 409]
    )
    const restored = restores.find((claim) => claim.status() === 200)!.body().id
    await deleteImplementation(client, token, restored)

    const mixed = await Promise.all([
      restore(first),
      createImplementation(client, token, order, 'Fourth draft'),
    ])
    assert.equal(mixed.filter((claim) => claim.status() === 409).length, 1)
    const winner = mixed.find((claim) => claim.status() === 200 || claim.status() === 201)!
    const current = await requestOrder(client, token, order)
    current.assertBodyContains({
      currentImplementation: { id: winner.body().id },
    })
  })
})

function createImplementation(client: ApiClient, token: string, order: number, name: string) {
  return client
    .post('/bills-of-materials')
    .bearerToken(token)
    .json({
      kind: 'implementation',
      name,
      description: null,
      productionOrderNumber: order,
      lines: [incompleteLine],
    })
}

function requestOrder(client: ApiClient, token: string, order: number) {
  return client.get(`/production-orders/${order}`).bearerToken(token)
}

async function deleteImplementation(client: ApiClient, token: string, id: string) {
  const response = await client.delete(`/bills-of-materials/${id}`).bearerToken(token)
  response.assertStatus(204)
}
