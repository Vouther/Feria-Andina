import assert from 'node:assert/strict'
import { test } from 'node:test'
import request from 'supertest'
import { app } from '../../app.ts'
import { baseDatos } from '../../infraestructura/base-datos.ts'

const origen = 'http://127.0.0.1:5173'
const cookie = 'feria_sesion=' + Buffer.alloc(32, 1).toString('base64url')
const cliente = request(app)

test('las escrituras requieren origen y las tres operaciones requieren sesión', async ({
  mock,
}) => {
  const consultar = mock.method(baseDatos, 'query', async () => ({ rows: [] }))
  for (const ruta of ['/api/pedidos', '/api/pedidos/1/confirmacion']) {
    await cliente
      .post(ruta)
      .set('Cookie', cookie)
      .expect(403, { error: 'Origen no permitido' })
    await cliente
      .post(ruta)
      .set('Origin', origen)
      .expect(401, { error: 'Autenticación requerida' })
  }
  await cliente
    .get('/api/pedidos/1')
    .expect(401, { error: 'Autenticación requerida' })
  assert.equal(consultar.mock.callCount(), 0)
})

test('rechaza JSON inválido y un identificador de confirmación fuera del rango', async ({
  mock,
}) => {
  mock.method(baseDatos, 'query', async () => ({
    rows: [{ usuarioId: '1', rol: 'comprador', cooperativaId: null }],
  }))
  await cliente
    .post('/api/pedidos')
    .set('Origin', origen)
    .set('Cookie', cookie)
    .set('Content-Type', 'application/json')
    .send('{"cooperativas":')
    .expect(400, { error: 'Solicitud inválida' })
  await cliente
    .post('/api/pedidos/9223372036854775808/confirmacion')
    .set('Origin', origen)
    .set('Cookie', cookie)
    .expect(400, { error: 'Identificador de pedido inválido' })
})

test('una cuenta de cooperativa no puede crear pedidos', async ({ mock }) => {
  const consultar = mock.method(baseDatos, 'query', async () => ({
    rows: [{ usuarioId: '1', rol: 'cooperativa', cooperativaId: '7' }],
  }))
  await cliente
    .post('/api/pedidos')
    .set('Origin', origen)
    .set('Cookie', cookie)
    .send({ cooperativas: [] })
    .expect(403, { error: 'No tenés permiso para crear pedidos' })
  assert.equal(consultar.mock.callCount(), 1)
})

test('responde 503 con un error estable si no puede consultar la sesión', async ({
  mock,
}) => {
  mock.method(baseDatos, 'query', async () => {
    throw new Error('Falla ficticia de PostgreSQL')
  })
  const registrar = mock.method(console, 'error', () => {})
  await cliente
    .get('/api/pedidos/1')
    .set('Cookie', cookie)
    .expect(503, { error: 'Servicio no disponible' })
  assert.deepEqual(registrar.mock.calls[0]?.arguments, [
    'Error al procesar pedidos',
  ])
})
