import assert from 'node:assert/strict'
import { test } from 'node:test'
import request from 'supertest'
import { app } from '../../app.ts'
import { baseDatos } from '../../infraestructura/base-datos.ts'

const origen = 'http://127.0.0.1:5173'
const cookie = 'feria_sesion=' + Buffer.alloc(32, 1).toString('base64url')
const cooperativa = { usuarioId: '42', rol: 'cooperativa', cooperativaId: '7' }
const datos = { nombre: 'Quinoa', precio: '1250.50', stock: 8 }

test('crea un producto para la cooperativa obtenida de la sesión', async ({
  mock,
}) => {
  const consultar = mock.method(baseDatos, 'query', async (sql: string) =>
    sql.includes('FROM sesiones')
      ? { rows: [cooperativa] }
      : { rows: [{ id: '21', ...datos }] },
  )
  await request(app)
    .post('/api/productos')
    .set('Origin', origen)
    .set('Cookie', cookie)
    .send(datos)
    .expect(201, { id: '21', ...datos })
  assert.match(
    String(consultar.mock.calls[1]?.arguments[0]),
    /VALUES \(\$1, \$2, \$3, \$4\)/,
  )
  assert.deepEqual(consultar.mock.calls[1]?.arguments[1], [
    '7',
    'Quinoa',
    '1250.50',
    8,
  ])
})

test('actualiza un producto propio activo y distingue stock nulo de omitido', async ({
  mock,
}) => {
  const consultar = mock.method(baseDatos, 'query', async (sql: string) =>
    sql.includes('FROM sesiones')
      ? { rows: [cooperativa] }
      : { rows: [{ id: '21', ...datos, stock: null }] },
  )
  for (const cambios of [{ stock: null }, { nombre: 'Quinoa' }]) {
    await request(app)
      .patch('/api/productos/21')
      .set('Origin', origen)
      .set('Cookie', cookie)
      .send(cambios)
      .expect(200, { id: '21', ...datos, stock: null })
  }
  assert.match(
    String(consultar.mock.calls[1]?.arguments[0]),
    /WHERE id = \$1 AND cooperativa_id = \$2 AND activo/,
  )
  assert.deepEqual(consultar.mock.calls[1]?.arguments[1], [
    '21',
    '7',
    null,
    null,
    true,
    null,
  ])
  assert.deepEqual(consultar.mock.calls[3]?.arguments[1], [
    '21',
    '7',
    'Quinoa',
    null,
    false,
    null,
  ])
})

test('da de baja un producto propio sin borrarlo y responde 204 al repetir', async ({
  mock,
}) => {
  const consultar = mock.method(baseDatos, 'query', async (sql: string) =>
    sql.includes('FROM sesiones') ? { rows: [cooperativa] } : { rowCount: 1 },
  )
  for (let intento = 0; intento < 2; intento++) {
    await request(app)
      .delete('/api/productos/21')
      .set('Origin', origen)
      .set('Cookie', cookie)
      .expect(204, '')
  }
  assert.match(
    String(consultar.mock.calls[1]?.arguments[0]),
    /^UPDATE productos SET activo = false WHERE id = \$1 AND cooperativa_id = \$2$/,
  )
  assert.deepEqual(consultar.mock.calls[1]?.arguments[1], ['21', '7'])
})

const escrituras = [
  ['post', '/api/productos'],
  ['patch', '/api/productos/21'],
  ['delete', '/api/productos/21'],
] as const

const cliente = request(app)

test('las tres escrituras requieren origen permitido y sesión de cooperativa', async ({
  mock,
}) => {
  const consultar = mock.method(baseDatos, 'query', async () => ({
    rows: [{ usuarioId: '41', rol: 'comprador', cooperativaId: null }],
  }))
  for (const [metodo, ruta] of escrituras) {
    await cliente[metodo](ruta)
      .set('Cookie', cookie)
      .expect(403, { error: 'Origen no permitido' })
    await cliente[metodo](ruta)
      .set('Origin', origen)
      .expect(401, { error: 'Autenticación requerida' })
    await cliente[metodo](ruta)
      .set('Origin', origen)
      .set('Cookie', cookie)
      .expect(403, { error: 'No tenés permiso para gestionar productos' })
  }
  assert.equal(consultar.mock.callCount(), 3)
})

test('rechaza cuerpos e identificadores inválidos y no toma la cooperativa del cliente', async ({
  mock,
}) => {
  const consultar = mock.method(baseDatos, 'query', async () => ({
    rows: [cooperativa],
  }))
  for (const cuerpo of [
    { ...datos, cooperativaId: '8' },
    { ...datos, nombre: '  ' },
    { ...datos, precio: '1.005' },
    { ...datos, precio: '10000000000.00' },
    { ...datos, stock: -1 },
    { ...datos, stock: 2147483648 },
    { nombre: datos.nombre, precio: datos.precio },
  ]) {
    await request(app)
      .post('/api/productos')
      .set('Origin', origen)
      .set('Cookie', cookie)
      .send(cuerpo)
      .expect(400, { error: 'Datos de producto inválidos' })
  }
  await request(app)
    .post('/api/productos')
    .set('Origin', origen)
    .set('Content-Type', 'application/json')
    .send('{"stock":')
    .expect(400, { error: 'Datos de producto inválidos' })
  await request(app)
    .patch('/api/productos/21')
    .set('Origin', origen)
    .set('Cookie', cookie)
    .send({})
    .expect(400, { error: 'Datos de producto inválidos' })
  await request(app)
    .delete('/api/productos/9223372036854775808')
    .set('Origin', origen)
    .set('Cookie', cookie)
    .expect(400, { error: 'Identificador de producto inválido' })
  assert.ok(
    consultar.mock.calls.every(({ arguments: [sql] }) =>
      String(sql).includes('FROM sesiones'),
    ),
  )
})

test('responde 404 si el recurso no está en el alcance de la cooperativa', async ({
  mock,
}) => {
  mock.method(baseDatos, 'query', async (sql: string) =>
    sql.includes('FROM sesiones')
      ? { rows: [cooperativa] }
      : { rows: [], rowCount: 0 },
  )
  await request(app)
    .patch('/api/productos/22')
    .set('Origin', origen)
    .set('Cookie', cookie)
    .send({ stock: 0 })
    .expect(404, { error: 'Producto no encontrado' })
  await request(app)
    .delete('/api/productos/22')
    .set('Origin', origen)
    .set('Cookie', cookie)
    .expect(404, { error: 'Producto no encontrado' })
})

test('responde 503 con un mensaje fijo si falla PostgreSQL', async ({
  mock,
}) => {
  mock.method(baseDatos, 'query', async (sql: string) => {
    if (sql.includes('FROM sesiones')) return { rows: [cooperativa] }
    throw new Error('Detalle interno ficticio')
  })
  const registrar = mock.method(console, 'error', () => {})
  for (const [metodo, ruta] of escrituras) {
    const solicitud = cliente[metodo](ruta)
      .set('Origin', origen)
      .set('Cookie', cookie)
    if (metodo !== 'delete') solicitud.send(datos)
    await solicitud.expect(503, { error: 'Servicio no disponible' })
  }
  assert.deepEqual(
    registrar.mock.calls.map((llamada) => llamada.arguments),
    Array(3).fill(['Error al gestionar productos']),
  )
})
