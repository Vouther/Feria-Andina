import assert from 'node:assert/strict'
import { test } from 'node:test'
import request from 'supertest'
import { app } from '../../app.ts'
import { baseDatos } from '../../infraestructura/base-datos.ts'

test('lista los productos de la cooperativa para la página solicitada', async ({
  mock,
}) => {
  const productos = [
    { id: '21', nombre: 'Quinoa', precio: '1250.50', stock: 8 },
    { id: '22', nombre: 'Amaranto', precio: '950.00', stock: 0 },
    { id: '23', nombre: 'Maíz', precio: '850.50', stock: null },
  ]
  const consultar = mock.method(baseDatos, 'query', async () => ({
    rows: productos,
  }))

  await request(app)
    .get('/api/productos?cooperativaId=7&pagina=2')
    .expect(200, { productos })

  assert.equal(consultar.mock.callCount(), 1)
  const [sql, parametros] = consultar.mock.calls[0]?.arguments ?? []
  assert.match(
    String(sql),
    /WHERE cooperativa_id = \$1\s+ORDER BY productos\.id ASC\s+LIMIT \$2 OFFSET \$3/,
  )
  assert.deepEqual(parametros, [7, 20, 20n])
})

test('usa la primera página cuando se omite pagina', async ({ mock }) => {
  const consultar = mock.method(baseDatos, 'query', async () => ({ rows: [] }))

  await request(app)
    .get('/api/productos?cooperativaId=7')
    .expect(200, { productos: [] })

  assert.equal(consultar.mock.callCount(), 1)
  assert.deepEqual(consultar.mock.calls[0]?.arguments[1], [7, 20, 0n])
})

test('rechaza un cooperativaId ausente antes de consultar PostgreSQL', async ({
  mock,
}) => {
  const consultar = mock.method(baseDatos, 'query', async () => ({ rows: [] }))

  await request(app).get('/api/productos').expect(400, {
    error: 'cooperativaId debe ser un entero positivo',
  })

  assert.equal(consultar.mock.callCount(), 0)
})

test('rechaza un cooperativaId repetido antes de consultar PostgreSQL', async ({
  mock,
}) => {
  const consultar = mock.method(baseDatos, 'query', async () => ({ rows: [] }))

  await request(app)
    .get('/api/productos?cooperativaId=7&cooperativaId=8')
    .expect(400, {
      error: 'cooperativaId debe ser un entero positivo',
    })

  assert.equal(consultar.mock.callCount(), 0)
})

test('rechaza pagina=0 antes de consultar PostgreSQL', async ({ mock }) => {
  const consultar = mock.method(baseDatos, 'query', async () => ({ rows: [] }))

  await request(app)
    .get('/api/productos?cooperativaId=7&pagina=0')
    .expect(400, {
      error: 'pagina debe ser un entero positivo',
    })

  assert.equal(consultar.mock.callCount(), 0)
})
