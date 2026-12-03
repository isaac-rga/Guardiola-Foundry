import User from '#models/user'
import type { ApiClient } from '@japa/api-client'
import { test } from '@japa/runner'

test.group('Production Order registration', () => {
  test('registers a sold piece without a BOM or catalog association and makes it browsable', async ({
    assert,
    client,
  }) => {
    const authorization = await authenticateOperator(client)

    const created = await client
      .post('/production-orders')
      .header('Authorization', authorization)
      .json({ name: '  Custom chapel veil  ', storeReference: '0042' })

    created.assertStatus(201)
    const { number } = created.body()
    assert.isTrue(Number.isInteger(number) && number > 0)
    const order = { number, name: 'Custom chapel veil', storeReference: '0042' }
    created.assertBody(order)

    const list = await client.get('/production-orders').header('Authorization', authorization)
    list.assertStatus(200)
    assert.deepInclude(list.body(), order)

    const detail = await client
      .get(`/production-orders/${number}`)
      .header('Authorization', authorization)
    detail.assertStatus(200)
    detail.assertBody({ ...order, archived: false, currentImplementation: null })
  })

  test('edits name and reference without changing the generated number', async ({ client }) => {
    const authorization = await authenticateOperator(client)
    const created = await client
      .post('/production-orders')
      .header('Authorization', authorization)
      .json({ name: 'Overskirt' })
    created.assertStatus(201)
    const { number } = created.body()
    created.assertBody({ number, name: 'Overskirt', storeReference: null })
    const path = `/production-orders/${number}`

    const updated = await client
      .put(path)
      .header('Authorization', authorization)
      .json({ number: number + 1, name: 'Silk overskirt', storeReference: 'Maya Torres' })
    const order = { number, name: 'Silk overskirt', storeReference: 'Maya Torres' }
    updated.assertStatus(200)
    updated.assertBody({ ...order, archived: false, currentImplementation: null })
    const detail = await client.get(path).header('Authorization', authorization)
    detail.assertStatus(200)
    detail.assertBody({ ...order, archived: false, currentImplementation: null })

    const cleared = await client
      .put(path)
      .header('Authorization', authorization)
      .json({ name: 'Silk overskirt', storeReference: '' })
    cleared.assertStatus(200)
    cleared.assertBody({
      ...order,
      storeReference: null,
      archived: false,
      currentImplementation: null,
    })
  })

  test('gives identical pieces distinct numbers when registered concurrently', async ({
    assert,
    client,
  }) => {
    const authorization = await authenticateOperator(client)
    const piece = { name: 'Cathedral veil', storeReference: '0042' }
    const [first, second] = await Promise.all([
      client.post('/production-orders').header('Authorization', authorization).json(piece),
      client.post('/production-orders').header('Authorization', authorization).json(piece),
    ])
    first.assertStatus(201)
    second.assertStatus(201)
    assert.equal(Math.abs(first.body().number - second.body().number), 1)

    const list = await client.get('/production-orders').header('Authorization', authorization)
    list.assertStatus(200)
    assert.deepInclude(list.body(), { number: first.body().number, ...piece })
    assert.deepInclude(list.body(), { number: second.body().number, ...piece })
  })

  test('rejects invalid registration and editing without changing persisted orders', async ({
    client,
  }) => {
    const authorization = await authenticateOperator(client)
    const register = (payload: object) =>
      client.post('/production-orders').header('Authorization', authorization).json(payload)
    const before = await client.get('/production-orders').header('Authorization', authorization)
    before.assertStatus(200)

    const invalidName = await register({ name: '   ' })
    invalidName.assertStatus(422)
    invalidName.assertBodyContains({ errors: { name: ['Production Order name is required.'] } })
    const invalidReference = await register({ name: 'Veil', storeReference: 42 })
    invalidReference.assertStatus(422)

    const after = await client.get('/production-orders').header('Authorization', authorization)
    after.assertStatus(200)
    after.assertBody(before.body())

    const created = await register({ name: 'Veil', storeReference: '0042' })
    created.assertStatus(201)
    const path = `/production-orders/${created.body().number}`
    const invalidUpdate = await client
      .put(path)
      .header('Authorization', authorization)
      .json({ storeReference: 'Revised' })
    invalidUpdate.assertStatus(422)

    const detail = await client.get(path).header('Authorization', authorization)
    detail.assertStatus(200)
    detail.assertBody({ ...created.body(), archived: false, currentImplementation: null })
  })

  test('requires authentication to browse, register, or edit Production Orders', async ({
    client,
  }) => {
    const responses = await Promise.all([
      client.get('/production-orders'),
      client.get('/production-orders/1'),
      client.post('/production-orders').json({ name: 'Veil' }),
      client.put('/production-orders/1').json({ name: 'Veil' }),
    ])
    for (const response of responses) response.assertStatus(401)
  })

  test('returns not found for numbers outside the stored range', async ({ client }) => {
    const authorization = await authenticateOperator(client)
    const path = '/production-orders/2147483648'
    const detail = await client.get(path).header('Authorization', authorization)
    detail.assertStatus(404)
    const update = await client
      .put(path)
      .header('Authorization', authorization)
      .json({ name: 'Veil' })
    update.assertStatus(404)
  })
})

async function authenticateOperator(client: ApiClient) {
  const email = 'production-orders@example.com'
  await User.firstOrCreate({ email }, { password: 'Password123', role: 'operator', active: true })
  const session = await client.post('/auth/login').json({ email, password: 'Password123' })
  session.assertStatus(200)
  return `Bearer ${session.body().token}`
}
