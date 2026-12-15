import assert from 'node:assert/strict'
import { test } from 'node:test'
import request from 'supertest'
import { app } from '../../app.ts'
import { baseDatos } from '../../infraestructura/base-datos.ts'

const cliente = request(app)
const origen = 'http://127.0.0.1:5173'
const cookie = 'feria_sesion=' + Buffer.alloc(32, 4).toString('base64url')
const ruta = '/api/pedidos/1/estado'

test('RF4 exige origen válido y sesión', async ({ mock }) => {
  const consultar = mock.method(baseDatos, 'query', async () => ({ rows: [] }))
  await cliente
    .patch(ruta)
    .set('Cookie', cookie)
    .send({ estado: 'preparado' })
    .expect(403, { error: 'Origen no permitido' })
  await cliente
    .patch(ruta)
    .set('Origin', origen)
    .send({ estado: 'preparado' })
    .expect(401, { error: 'Autenticación requerida' })
  assert.equal(consultar.mock.callCount(), 0)
})

test('RF4 valida el ID, la forma del cuerpo y los destinos operativos admitidos', async ({
  mock,
}) => {
  mock.method(baseDatos, 'query', async () => ({
    rows: [{ usuarioId: '1', rol: 'cooperativa', cooperativaId: '7' }],
  }))
  const avanzar = (id = '1') =>
    cliente
      .patch('/api/pedidos/' + id + '/estado')
      .set('Origin', origen)
      .set('Cookie', cookie)
  await avanzar('9223372036854775808')
    .send({ estado: 'preparado' })
    .expect(400, { error: 'Identificador de pedido inválido' })
  await avanzar()
    .set('Content-Type', 'application/json')
    .send('{"estado":')
    .expect(400, { error: 'Solicitud inválida' })
  await avanzar().send({}).expect(400, { error: 'Solicitud inválida' })
  await avanzar()
    .send({ estado: 1 })
    .expect(400, { error: 'Solicitud inválida' })
  for (const estado of [
    'confirmado',
    'pendiente_confirmacion',
    'rechazado',
    'otro',
  ]) {
    await avanzar().send({ estado }).expect(422, { error: 'Estado inválido' })
  }
})

test('RF4 responde 503 sin exponer errores de PostgreSQL', async ({ mock }) => {
  mock.method(baseDatos, 'query', async () => {
    throw new Error('Detalle interno de prueba')
  })
  const registrar = mock.method(console, 'error', () => {})
  await cliente
    .patch(ruta)
    .set('Origin', origen)
    .set('Cookie', cookie)
    .send({ estado: 'preparado' })
    .expect(503, { error: 'Servicio no disponible' })
  assert.deepEqual(registrar.mock.calls[0]?.arguments, [
    'Error al procesar pedidos',
  ])
})
