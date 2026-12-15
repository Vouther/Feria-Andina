import assert from 'node:assert/strict'
import { test } from 'node:test'
import request from 'supertest'
import { app } from '../../app.ts'
import { baseDatos } from '../../infraestructura/base-datos.ts'

const cliente = request(app)
const cookie = 'feria_sesion=' + Buffer.alloc(32, 5).toString('base64url')
const cooperativa = { usuarioId: '41', rol: 'cooperativa', cooperativaId: '7' }
const periodo = { desde: '2026-02', hasta: '2026-03' }

test('ventas requiere sesión de cooperativa', async ({ mock }) => {
  const consultar = mock.method(baseDatos, 'query', async () => ({
    rows: [{ usuarioId: '45', rol: 'comprador', cooperativaId: null }],
  }))
  await cliente
    .get('/api/ventas')
    .query(periodo)
    .expect(401, { error: 'Autenticación requerida' })
  await cliente
    .get('/api/ventas')
    .set('Cookie', cookie)
    .query(periodo)
    .expect(403, { error: 'No tenés permiso para consultar las ventas' })
  assert.equal(consultar.mock.callCount(), 1)
})

test('ventas rechaza meses ausentes, repetidos, fuera de rango o desordenados', async ({
  mock,
}) => {
  const consultar = mock.method(baseDatos, 'query', async () => ({
    rows: [cooperativa],
  }))
  const periodosInvalidos = [
    { desde: '2026-02' },
    { hasta: '2026-02' },
    { desde: '2026-2', hasta: '2026-03' },
    { desde: '2026-00', hasta: '2026-03' },
    { desde: '2026-02', hasta: '2026-13' },
    { desde: '0000-12', hasta: '2026-03' },
    { desde: '2026-04', hasta: '2026-03' },
  ]
  for (const query of periodosInvalidos) {
    await cliente
      .get('/api/ventas')
      .set('Cookie', cookie)
      .query(query)
      .expect(400, { error: 'Período inválido' })
  }
  await cliente
    .get('/api/ventas?desde=2026-02&desde=2026-03&hasta=2026-04')
    .set('Cookie', cookie)
    .expect(400, { error: 'Período inválido' })
  assert.equal(consultar.mock.callCount(), periodosInvalidos.length + 1)
  assert.ok(
    consultar.mock.calls.every(({ arguments: [sql] }) =>
      String(sql).includes('FROM sesiones'),
    ),
  )
})

test('ventas agrupa con parámetros de sesión y devuelve las unidades como números', async ({
  mock,
}) => {
  const fila = {
    mes: '2026-02',
    productoId: '21',
    nombre: 'Quinoa',
    unidadesVendidas: '8',
  }
  const consultar = mock.method(baseDatos, 'query', async (sql: string) => ({
    rows: sql.includes('FROM sesiones') ? [cooperativa] : [fila],
  }))
  await cliente
    .get('/api/ventas')
    .set('Cookie', cookie)
    .query({ ...periodo, cooperativaId: 'otro' })
    .expect('Cache-Control', 'no-store')
    .expect(200, { ventas: [{ ...fila, unidadesVendidas: 8 }] })
  assert.match(
    String(consultar.mock.calls[1]?.arguments[0]),
    /p\.cooperativa_id = \$1 AND p\.estado = 'entregado'/,
  )
  assert.deepEqual(consultar.mock.calls[1]?.arguments[1], [
    '7',
    '2026-02',
    '2026-03',
  ])
})

test('ventas acepta consultar un solo mes sin entregas', async ({ mock }) => {
  mock.method(baseDatos, 'query', async (sql: string) => ({
    rows: sql.includes('FROM sesiones') ? [cooperativa] : [],
  }))
  await cliente
    .get('/api/ventas')
    .set('Cookie', cookie)
    .query({ desde: '2026-12', hasta: '2026-12' })
    .expect(200, { ventas: [] })
})

test('ventas protege la precisión del total y rechaza totales no positivos', async ({
  mock,
}) => {
  const fila = {
    mes: '2026-02',
    productoId: '21',
    nombre: 'Quinoa',
  }
  let unidadesVendidas = ''
  mock.method(baseDatos, 'query', async (sql: string) => ({
    rows: sql.includes('FROM sesiones')
      ? [cooperativa]
      : [{ ...fila, unidadesVendidas }],
  }))
  const registrar = mock.method(console, 'error', () => {})
  const consultar = () =>
    cliente.get('/api/ventas').set('Cookie', cookie).query(periodo)

  for (const total of [
    1,
    Number.MAX_SAFE_INTEGER - 1,
    Number.MAX_SAFE_INTEGER,
  ]) {
    unidadesVendidas = String(total)
    await consultar().expect(200, {
      ventas: [{ ...fila, unidadesVendidas: total }],
    })
  }
  for (const total of [-1, 0, Number.MAX_SAFE_INTEGER + 1]) {
    unidadesVendidas = String(total)
    await consultar().expect(503, { error: 'Servicio no disponible' })
  }
  assert.deepEqual(
    registrar.mock.calls.map(({ arguments: argumentos }) => argumentos),
    Array.from({ length: 3 }, () => ['Error al consultar ventas']),
  )
})

test('ventas devuelve 503 sin exponer el detalle de PostgreSQL', async ({
  mock,
}) => {
  mock.method(baseDatos, 'query', async (sql: string) => {
    if (sql.includes('FROM sesiones')) return { rows: [cooperativa] }
    throw new Error('Detalle de prueba')
  })
  const registrar = mock.method(console, 'error', () => {})
  await cliente
    .get('/api/ventas')
    .set('Cookie', cookie)
    .query(periodo)
    .expect(503, { error: 'Servicio no disponible' })
  assert.deepEqual(registrar.mock.calls[0]?.arguments, [
    'Error al consultar ventas',
  ])
})
