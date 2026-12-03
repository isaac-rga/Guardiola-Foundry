import BillOfMaterial from '#modules/bills_of_materials/models/bill_of_material'
import {
  authenticateAs,
  seedBomMaterials,
  createTemplate,
  createProductionOrder,
} from '#tests/functional/bills_of_materials/support/bom_test_support'
import testUtils from '@adonisjs/core/services/test_utils'
import db from '@adonisjs/lucid/services/db'
import { test } from '@japa/runner'

test.group('Bills of Materials', (group) => {
  group.each.setup(() => testUtils.db('postgres_test').truncate())

  test('derives an independent Template from a current BOM snapshot with immediate lineage', async ({
    assert,
    client,
  }) => {
    const session = await authenticateAs(client, 'operator')
    const source = await client
      .post('/bills-of-materials')
      .header('Authorization', `Bearer ${session.token}`)
      .json({
        kind: 'template',
        name: 'Atelier base',
        description: 'Current construction',
        lines: [
          {
            constructionPiece: 'Outer skirt',
            materialId: null,
            materialQuantity: null,
            patternSetId: null,
            lineNote: 'Cut on grain',
            verified: false,
          },
        ],
      })
    source.assertStatus(201)

    const derived = await client
      .post(`/bills-of-materials/${source.body().id}/templates`)
      .header('Authorization', `Bearer ${session.token}`)
      .json({ name: 'Atelier base — copy', productId: null })

    derived.assertStatus(201)
    derived.assertBodyContains({
      kind: 'template',
      name: 'Atelier base — copy',
      description: 'Current construction',
      product: null,
      origin: {
        id: source.body().id,
        name: 'Atelier base',
        kind: 'template',
        availability: 'available',
      },
    })
    assert.notEqual(derived.body().id, source.body().id)
    assert.notEqual(derived.body().lines[0].id, source.body().lines[0].id)
    assert.equal(derived.body().lines[0].verification.status, 'unverified')
  })

  test('enforces immutable non-self origin references at the persistence boundary', async ({
    assert,
    client,
  }) => {
    const session = await authenticateAs(client, 'operator')
    const source = await createTemplate(client, session.token, 'Constraint source')
    const derived = await client
      .post(`/bills-of-materials/${source.id}/templates`)
      .header('Authorization', `Bearer ${session.token}`)
      .json({ name: 'Constraint copy', productId: null })
    derived.assertStatus(201)

    await assert.rejects(
      () =>
        db
          .from('bills_of_materials')
          .where('public_id', derived.body().id)
          .update({ origin_bill_of_materials_id: null }),
      /Bill of Materials origin is immutable/
    )

    await assert.rejects(
      () =>
        db.table('bills_of_materials').insert({
          id: 999_999,
          public_id: 'BOM-SELF24',
          kind: 'template',
          name: 'Impossible self origin',
          description: null,
          created_by_user_id: session.userId,
          product_id: null,
          production_order_id: null,
          origin_bill_of_materials_id: 999_999,
          created_at: new Date(),
          updated_at: new Date(),
        }),
      /bills_of_materials_origin_not_self_check/
    )
  })

  test('keeps multi-generation lineage immediate and projects current origin state without propagation', async ({
    assert,
    client,
  }) => {
    const session = await authenticateAs(client, 'operator')
    const source = await client
      .post('/bills-of-materials')
      .header('Authorization', `Bearer ${session.token}`)
      .json({
        kind: 'template',
        name: 'Generation A',
        description: 'A snapshot',
        lines: [
          {
            constructionPiece: 'Original skirt',
            materialId: null,
            materialQuantity: null,
            patternSetId: null,
            lineNote: 'Original note',
            verified: false,
          },
        ],
      })
    source.assertStatus(201)
    const generationB = await client
      .post(`/bills-of-materials/${source.body().id}/templates`)
      .header('Authorization', `Bearer ${session.token}`)
      .json({ name: 'Generation B', productId: null })
    generationB.assertStatus(201)

    const renamedSource = await client
      .put(`/bills-of-materials/${source.body().id}`)
      .header('Authorization', `Bearer ${session.token}`)
      .json({
        updatedAt: source.body().updatedAt,
        name: 'Generation A renamed',
        description: 'A changed later',
        lines: [
          {
            id: source.body().lines[0].id,
            constructionPiece: 'Changed source skirt',
            materialId: null,
            materialQuantity: null,
            patternSetId: null,
            lineNote: 'Changed source note',
            verified: false,
          },
        ],
      })
    renamedSource.assertStatus(200)

    const generationBAfterSourceChange = await client
      .get(`/bills-of-materials/${generationB.body().id}`)
      .header('Authorization', `Bearer ${session.token}`)
    generationBAfterSourceChange.assertStatus(200)
    generationBAfterSourceChange.assertBodyContains({
      description: 'A snapshot',
      origin: {
        id: source.body().id,
        name: 'Generation A renamed',
        kind: 'template',
        availability: 'available',
      },
      lines: [{ constructionPiece: 'Original skirt', lineNote: 'Original note' }],
    })

    const generationC = await client
      .post(`/bills-of-materials/${generationB.body().id}/templates`)
      .header('Authorization', `Bearer ${session.token}`)
      .json({ name: 'Generation C', productId: null })
    generationC.assertStatus(201)
    generationC.assertBodyContains({
      origin: {
        id: generationB.body().id,
        name: 'Generation B',
        kind: 'template',
        availability: 'available',
      },
    })

    const changedGenerationB = await client
      .put(`/bills-of-materials/${generationB.body().id}`)
      .header('Authorization', `Bearer ${session.token}`)
      .json({
        updatedAt: generationBAfterSourceChange.body().updatedAt,
        name: 'Generation B changed',
        description: 'B changed later',
        lines: [
          {
            id: generationBAfterSourceChange.body().lines[0].id,
            constructionPiece: 'Changed B skirt',
            materialId: null,
            materialQuantity: null,
            patternSetId: null,
            lineNote: 'Changed B note',
            verified: false,
          },
        ],
      })
    changedGenerationB.assertStatus(200)

    const generationCModel = await BillOfMaterial.findByOrFail('publicId', generationC.body().id)
    const generationBModel = await BillOfMaterial.findByOrFail('publicId', generationB.body().id)
    const sourceModel = await BillOfMaterial.findByOrFail('publicId', source.body().id)
    assert.equal(generationBModel.originBillOfMaterialsId, sourceModel.id)
    assert.equal(generationCModel.originBillOfMaterialsId, generationBModel.id)
    assert.notEqual(generationCModel.originBillOfMaterialsId, generationCModel.id)

    await generationBModel.softDelete()
    const withDeletedOrigin = await client
      .get(`/bills-of-materials/${generationC.body().id}`)
      .header('Authorization', `Bearer ${session.token}`)
    withDeletedOrigin.assertStatus(200)
    withDeletedOrigin.assertBodyContains({
      description: 'A snapshot',
      origin: {
        id: generationB.body().id,
        name: 'Generation B changed',
        kind: 'template',
        availability: 'unavailable',
      },
      lines: [{ constructionPiece: 'Original skirt', lineNote: 'Original note' }],
    })

    await generationBModel.restore()
    const withRestoredOrigin = await client
      .get(`/bills-of-materials/${generationC.body().id}`)
      .header('Authorization', `Bearer ${session.token}`)
    withRestoredOrigin.assertStatus(200)
    assert.equal(withRestoredOrigin.body().origin.availability, 'available')
    assert.equal(withRestoredOrigin.body().lines[0].constructionPiece, 'Original skirt')
  })

  test('copies complete and pending Implementation lines into an independent standalone Template', async ({
    assert,
    client,
  }) => {
    await seedBomMaterials()
    const { token } = await authenticateAs(client, 'operator')
    const productionOrderNumber = await createProductionOrder(client, token, 'Custom Model')
    const pendingLine = {
      constructionPiece: 'Lining',
      materialId: null,
      materialQuantity: null,
      lineNote: 'Awaiting fitting',
    }
    const completeLine = {
      constructionPiece: 'Outer skirt',
      materialId: 'M-0001',
      materialQuantity: 3.125,
      lineNote: 'Cut on grain',
    }
    const source = await client
      .post('/bills-of-materials')
      .bearerToken(token)
      .json({
        kind: 'implementation',
        productionOrderNumber,
        name: 'Order construction',
        description: 'Chapel train',
        lines: [{ ...completeLine, verified: true }, pendingLine],
      })
    source.assertStatus(201)
    const sourcePath = `/bills-of-materials/${source.body().id}`
    const [skirt, lining] = source.body().lines

    const derived = await client
      .post(`${sourcePath}/templates`)
      .bearerToken(token)
      .json({ name: 'Reusable construction' })
    derived.assertStatus(201)
    derived.assertBodyContains({
      kind: 'template',
      name: 'Reusable construction',
      description: 'Chapel train',
      product: null,
      productVariant: null,
      productionOrder: null,
      origin: { id: source.body().id, kind: 'implementation', availability: 'available' },
      lines: [
        {
          ...completeLine,
          order: 0,
          completeness: 'complete',
          verification: { status: 'unverified' },
        },
        { ...pendingLine, order: 1, completeness: 'incomplete' },
      ],
    })
    assert.notEqual(derived.body().id, source.body().id)
    const [copiedSkirt, copiedLining] = derived.body().lines
    assert.notInclude([skirt.id, lining.id], copiedSkirt.id)
    assert.notInclude([skirt.id, lining.id], copiedLining.id)

    const templatePath = `/bills-of-materials/${derived.body().id}`
    const editTemplate = await client
      .put(templatePath)
      .bearerToken(token)
      .json({
        updatedAt: derived.body().updatedAt,
        name: 'Reusable construction',
        description: 'Chapel train',
        lines: [{ ...pendingLine, id: copiedLining.id, lineNote: 'Template fitting' }],
      })
    editTemplate.assertStatus(200)
    const original = await client.get(sourcePath).bearerToken(token)
    original.assertStatus(200)
    original.assertBodyContains({
      lines: [
        { id: skirt.id, ...completeLine, verification: { status: 'verified' } },
        { id: lining.id, ...pendingLine },
      ],
    })

    const editSource = await client.put(sourcePath).bearerToken(token).json({
      updatedAt: original.body().updatedAt,
      name: 'Order construction revised',
      description: null,
      lines: [],
    })
    editSource.assertStatus(200)
    const deleted = await client.delete(sourcePath).bearerToken(token)
    deleted.assertStatus(204)

    const retained = await client.get(templatePath).bearerToken(token)
    retained.assertStatus(200)
    retained.assertBodyContains({
      name: 'Reusable construction',
      description: 'Chapel train',
      origin: {
        id: source.body().id,
        name: 'Order construction revised',
        kind: 'implementation',
        availability: 'unavailable',
      },
      lines: [{ id: copiedLining.id, ...pendingLine, lineNote: 'Template fitting' }],
    })
    assert.lengthOf(retained.body().lines, 1)
  })
})
