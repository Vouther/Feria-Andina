import assert from 'node:assert/strict'
import { test } from 'node:test'
import request from 'supertest'
import { app } from '../../app.ts'
import { baseDatos } from '../../infraestructura/base-datos.ts'

test('devuelve el nombre y el estado de las cooperativas en orden de ID', async ({
  mock,
}) => {
  const cooperativas = [
    { id: '1', nombre: 'Quebrada del Sol', activa: true },
    { id: '2', nombre: 'Valle Alto', activa: false },
  ]
  const consultar = mock.method(baseDatos, 'query', async () => ({
    rows: cooperativas,
  }))

  await request(app).get('/api/cooperativas').expect(200, { cooperativas })

  const [sql] = consultar.mock.calls[0]?.arguments ?? []
  assert.match(
    String(sql),
    /SELECT id::text AS id, nombre, activa\s+FROM cooperativas\s+ORDER BY cooperativas\.id/,
  )
})
