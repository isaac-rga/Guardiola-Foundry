import BillOfMaterial from '#modules/bills_of_materials/models/bill_of_material'
import BillOfMaterialLine from '#modules/bills_of_materials/models/bill_of_material_line'
import Material from '#models/material'
import {
  MATERIAL_IMPORT_FIXTURE,
  MATERIAL_SOURCE_IMPORT_FIXTURE,
} from '#database/fixtures/materials_import_fixture'
import { importMaterialsFromRows } from '#modules/materials/materials_importer'
import {
  authenticateAs,
  createProduct,
  createProductionOrder,
  createPatternSet,
} from '#tests/functional/bills_of_materials/support/bom_test_support'
import testUtils from '@adonisjs/core/services/test_utils'
import db from '@adonisjs/lucid/services/db'
import { test } from '@japa/runner'

test.group('Bills of Materials', (group) => {
  group.each.setup(() => testUtils.db('postgres_test').truncate())

  test('applies an associated Template as an independent ordered Implementation snapshot', async ({
    assert,
    client,
  }) => {
    await importMaterialsFromRows(MATERIAL_SOURCE_IMPORT_FIXTURE, MATERIAL_IMPORT_FIXTURE)
    const session = await authenticateAs(client, 'admin')
    const productId = await createProduct(client, session.token, 'Jackie')
    const orderNumber = await createProductionOrder(client, session.token, 'Showroom Jackie')
    const patternSet = await createPatternSet(client, session.token, 'Jackie patterns')
    const source = await client
      .post('/bills-of-materials')
      .header('Authorization', `Bearer ${session.token}`)
      .json({
        kind: 'template',
        name: 'Jackie base construction',
        description: 'Current reusable construction',
        productId,
        lines: [
          {
            constructionPiece: 'Outer skirt',
            materialId: 'M-0001',
            materialQuantity: 3.125,
            patternSetId: patternSet.id,
            lineNote: 'Cut on grain',
            verified: true,
          },
          {
            constructionPiece: 'Lining',
            materialId: null,
            materialQuantity: null,
            patternSetId: null,
            lineNote: null,
            verified: false,
          },
        ],
      })
    source.assertStatus(201)
    const material = await Material.findByOrFail('publicId', 'M-0001')
    await material.softDelete()
    const retiredPatternSet = await client
      .delete(`/pattern-sets/${patternSet.id}`)
      .header('Authorization', `Bearer ${session.token}`)
    retiredPatternSet.assertStatus(204)
    const sourceSnapshot = await client
      .get(`/bills-of-materials/${source.body().id}`)
      .header('Authorization', `Bearer ${session.token}`)
    sourceSnapshot.assertStatus(200)

    const draftLines = [
      {
        id: source.body().lines[0].id,
        constructionPiece: 'Custom skirt',
        materialId: 'M-0001',
        materialQuantity: 4.5,
        patternSetId: patternSet.id,
        lineNote: 'Cut on grain',
        verified: true,
      },
      {
        id: null,
        constructionPiece: 'Sleeve',
        materialId: null,
        materialQuantity: null,
        patternSetId: null,
        lineNote: null,
        verified: false,
      },
    ]
    const invalid = await client
      .post(`/bills-of-materials/${source.body().id}/implementations`)
      .header('Authorization', `Bearer ${session.token}`)
      .json({
        name: 'Invalid draft',
        productionOrderNumber: orderNumber,
        lines: [draftLines[0], { ...draftLines[1], materialId: 'M-0001' }],
      })
    invalid.assertStatus(422)
    const applied = await client
      .post(`/bills-of-materials/${source.body().id}/implementations`)
      .header('Authorization', `Bearer ${session.token}`)
      .json({ name: 'Jackie - Blush', productionOrderNumber: orderNumber, lines: draftLines })
    const unchangedSource = await client
      .get(`/bills-of-materials/${source.body().id}`)
      .header('Authorization', `Bearer ${session.token}`)
    await material.restore()
    const restoredPatternSet = await client
      .post(`/pattern-sets/${patternSet.id}/restore`)
      .header('Authorization', `Bearer ${session.token}`)
    restoredPatternSet.assertStatus(200)
    unchangedSource.assertStatus(200)
    assert.deepEqual(unchangedSource.body(), {
      ...sourceSnapshot.body(),
      descendantCount: 1,
    })

    applied.assertStatus(201)
    applied.assertBodyContains({
      kind: 'implementation',
      name: 'Jackie - Blush',
      description: 'Current reusable construction',
      product: null,
      productionOrder: { number: orderNumber },
      origin: { id: source.body().id, name: 'Jackie base construction' },
    })
    assert.deepEqual(
      applied.body().lines.map((line: any) => ({
        constructionPiece: line.constructionPiece,
        materialId: line.material?.id ?? null,
        materialQuantity: line.materialQuantity,
        patternSetId: line.patternSet?.id ?? null,
        lineNote: line.lineNote,
        order: line.order,
        verification: line.verification.status,
        attention: line.attention,
      })),
      [
        {
          constructionPiece: 'Custom skirt',
          materialId: 'M-0001',
          materialQuantity: 4.5,
          patternSetId: patternSet.id,
          lineNote: 'Cut on grain',
          order: 0,
          verification: 'unverified',
          attention: ['material-needs-attention', 'pattern-needs-attention'],
        },
        {
          constructionPiece: 'Sleeve',
          materialId: null,
          materialQuantity: null,
          patternSetId: null,
          lineNote: null,
          order: 1,
          verification: 'unverified',
          attention: [],
        },
      ]
    )
    assert.notDeepEqual(
      applied.body().lines.map((line: any) => line.id),
      source.body().lines.map((line: any) => line.id)
    )
  })

  test('keeps the applied snapshot independent when source and destination are edited later', async ({
    assert,
    client,
  }) => {
    const session = await authenticateAs(client, 'operator')
    const productId = await createProduct(client, session.token, 'Jackie')
    const orderNumber = await createProductionOrder(client, session.token, 'Showroom Jackie')
    const source = await client
      .post('/bills-of-materials')
      .header('Authorization', `Bearer ${session.token}`)
      .json({
        kind: 'template',
        name: 'Jackie base',
        description: 'Shared starting point',
        productId,
        lines: [
          {
            constructionPiece: 'Outer skirt',
            materialId: null,
            materialQuantity: null,
            patternSetId: null,
            lineNote: 'Original note',
            verified: false,
          },
        ],
      })
    source.assertStatus(201)
    const applied = await client
      .post(`/bills-of-materials/${source.body().id}/implementations`)
      .header('Authorization', `Bearer ${session.token}`)
      .json({ name: 'Jackie - Blush', productionOrderNumber: orderNumber })
    applied.assertStatus(201)

    const changedSource = await client
      .put(`/bills-of-materials/${source.body().id}`)
      .header('Authorization', `Bearer ${session.token}`)
      .json({
        updatedAt: source.body().updatedAt,
        name: source.body().name,
        description: 'Source changed later',
        lines: [
          {
            id: source.body().lines[0].id,
            constructionPiece: 'Source-only change',
            materialId: null,
            materialQuantity: null,
            patternSetId: null,
            lineNote: 'Source note changed',
            verified: false,
          },
        ],
      })
    changedSource.assertStatus(200)
    const destinationAfterSourceChange = await client
      .get(`/bills-of-materials/${applied.body().id}`)
      .header('Authorization', `Bearer ${session.token}`)
    destinationAfterSourceChange.assertStatus(200)
    assert.equal(destinationAfterSourceChange.body().description, 'Shared starting point')
    assert.equal(destinationAfterSourceChange.body().lines[0].constructionPiece, 'Outer skirt')
    assert.equal(destinationAfterSourceChange.body().lines[0].lineNote, 'Original note')

    const changedDestination = await client
      .put(`/bills-of-materials/${applied.body().id}`)
      .header('Authorization', `Bearer ${session.token}`)
      .json({
        updatedAt: destinationAfterSourceChange.body().updatedAt,
        name: applied.body().name,
        description: 'Destination changed later',
        lines: [
          {
            id: destinationAfterSourceChange.body().lines[0].id,
            constructionPiece: 'Destination-only change',
            materialId: null,
            materialQuantity: null,
            patternSetId: null,
            lineNote: 'Destination note changed',
            verified: false,
          },
        ],
      })
    changedDestination.assertStatus(200)
    const sourceAfterDestinationChange = await client
      .get(`/bills-of-materials/${source.body().id}`)
      .header('Authorization', `Bearer ${session.token}`)
    sourceAfterDestinationChange.assertStatus(200)
    assert.equal(sourceAfterDestinationChange.body().description, 'Source changed later')
    assert.equal(
      sourceAfterDestinationChange.body().lines[0].constructionPiece,
      'Source-only change'
    )
    assert.equal(sourceAfterDestinationChange.body().lines[0].lineNote, 'Source note changed')
  })

  test('rolls back the destination and copied lines when a line copy fails', async ({
    assert,
    client,
  }) => {
    const session = await authenticateAs(client, 'operator')
    const productId = await createProduct(client, session.token, 'Jackie')
    const orderNumber = await createProductionOrder(client, session.token, 'Showroom Jackie')
    const source = await client
      .post('/bills-of-materials')
      .header('Authorization', `Bearer ${session.token}`)
      .json({
        kind: 'template',
        name: 'Jackie base',
        description: null,
        productId,
        lines: [
          {
            constructionPiece: 'Copy first',
            materialId: null,
            materialQuantity: null,
            patternSetId: null,
            lineNote: null,
            verified: false,
          },
          {
            constructionPiece: 'Rollback sentinel',
            materialId: null,
            materialQuantity: null,
            patternSetId: null,
            lineNote: null,
            verified: false,
          },
        ],
      })
    source.assertStatus(201)

    await db.rawQuery(`
      CREATE FUNCTION issue_12_reject_copy() RETURNS trigger AS $$
      BEGIN
        IF NEW.construction_piece = 'Rollback sentinel' THEN
          RAISE EXCEPTION 'forced copy failure';
        END IF;
        RETURN NEW;
      END;
      $$ LANGUAGE plpgsql;
      CREATE TRIGGER issue_12_reject_copy
      BEFORE INSERT ON bill_of_materials_lines
      FOR EACH ROW EXECUTE FUNCTION issue_12_reject_copy();
    `)
    try {
      const response = await client
        .post(`/bills-of-materials/${source.body().id}/implementations`)
        .header('Authorization', `Bearer ${session.token}`)
        .json({ name: 'Must roll back', productionOrderNumber: orderNumber })
      response.assertStatus(500)
    } finally {
      await db.rawQuery('DROP TRIGGER issue_12_reject_copy ON bill_of_materials_lines')
      await db.rawQuery('DROP FUNCTION issue_12_reject_copy()')
    }

    const implementations = await BillOfMaterial.query().where('kind', 'implementation')
    assert.lengthOf(implementations, 0)
    const sourceModel = await BillOfMaterial.findByOrFail('publicId', source.body().id)
    const sourceLines = await BillOfMaterialLine.query().where('billOfMaterialsId', sourceModel.id)
    assert.lengthOf(sourceLines, 2)
  })

  test('atomically allows only one concurrent application to a Production Order', async ({
    assert,
    client,
  }) => {
    const session = await authenticateAs(client, 'operator')
    const productId = await createProduct(client, session.token, 'Contended Jackie')
    const orderNumber = await createProductionOrder(client, session.token, 'Showroom Jackie')
    const source = await client
      .post('/bills-of-materials')
      .header('Authorization', `Bearer ${session.token}`)
      .json({
        kind: 'template',
        name: 'Jackie base',
        description: 'Reusable construction',
        productId,
        lines: [
          {
            constructionPiece: 'Outer skirt',
            materialId: null,
            materialQuantity: null,
            patternSetId: null,
            lineNote: 'Cut on grain',
            verified: false,
          },
          {
            constructionPiece: 'Lining',
            materialId: null,
            materialQuantity: null,
            patternSetId: null,
            lineNote: null,
            verified: false,
          },
        ],
      })
    source.assertStatus(201)

    const responses = await Promise.all(
      ['First application', 'Second application'].map((name) =>
        client
          .post(`/bills-of-materials/${source.body().id}/implementations`)
          .header('Authorization', `Bearer ${session.token}`)
          .json({ name, productionOrderNumber: orderNumber })
      )
    )

    assert.deepEqual(responses.map((response) => response.status()).sort(), [201, 409])
    const winner = responses.find((response) => response.status() === 201)!
    const conflict = responses.find((response) => response.status() === 409)!
    conflict.assertBodyContains({
      conflictingImplementation: { id: winner.body().id, name: winner.body().name },
    })
    assert.lengthOf(winner.body().lines, 2)
    assert.deepEqual(
      winner.body().lines.map((line: any) => line.constructionPiece),
      ['Outer skirt', 'Lining']
    )

    const implementations = await BillOfMaterial.query().where('kind', 'implementation')
    assert.lengthOf(implementations, 1)
    assert.equal(implementations[0].publicId, winner.body().id)
    const allLines = await BillOfMaterialLine.all()
    assert.lengthOf(allLines, 4)
    assert.lengthOf(
      allLines.filter((line) => line.billOfMaterialsId === implementations[0].id),
      2
    )
  })
})
