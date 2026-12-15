import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { MockTracker } from 'node:test'
import { baseDatos } from '../../infraestructura/base-datos.ts'
import { avanzarEstadoPedido } from './servicio.ts'

const id = '9223372036854775807'
const usuario = {
  usuarioId: '41',
  rol: 'cooperativa',
  cooperativaId: '7',
} as const
const conflicto = { codigo: 409, error: 'Transición de estado no permitida' }

function simularPedido(
  mock: MockTracker,
  estado: string,
  filasActualizadas = 1,
) {
  const consultar = mock.fn(
    async (...[sql]: [sql: string, parametros?: unknown[]]) => {
      if (sql.startsWith('SELECT')) return { rows: [{ id, estado }] }
      if (sql.startsWith('UPDATE')) return { rowCount: filasActualizadas }
      return { rows: [] }
    },
  )
  const liberar = mock.fn()
  mock.method(baseDatos, 'connect', async () => ({
    query: consultar,
    release: liberar,
  }))
  return { consultar, liberar }
}

for (const [actual, destino] of [
  ['pendiente_confirmacion', 'preparado'],
  ['confirmado', 'entregado'],
  ['entregado', 'preparado'],
  ['rechazado', 'preparado'],
] as const) {
  test(
    'RF4 rechaza ' + actual + ' → ' + destino + ' sin escribir',
    async ({ mock }) => {
      const { consultar, liberar } = simularPedido(mock, actual)
      assert.deepEqual(
        await avanzarEstadoPedido(id, destino, usuario),
        conflicto,
      )
      assert.equal(consultar.mock.callCount(), 3)
      assert.deepEqual(consultar.mock.calls[0]?.arguments, ['BEGIN'])
      assert.deepEqual(consultar.mock.calls[1]?.arguments[1], [
        id,
        'cooperativa',
        '41',
        '7',
      ])
      assert.deepEqual(consultar.mock.calls[2]?.arguments, ['COMMIT'])
      assert.equal(liberar.mock.callCount(), 1)
    },
  )
}

for (const estado of ['preparado', 'entregado'] as const) {
  test(
    'RF4 conserva ' + estado + ' al repetir el destino, sin actualizar la fila',
    async ({ mock }) => {
      const { consultar } = simularPedido(mock, estado)
      assert.deepEqual(await avanzarEstadoPedido(id, estado, usuario), {
        id,
        estado,
      })
      assert.equal(consultar.mock.callCount(), 3)
      assert.deepEqual(consultar.mock.calls[2]?.arguments, ['COMMIT'])
    },
  )
}

test('RF4 revierte la transacción si el avance no actualiza la fila esperada', async ({
  mock,
}) => {
  const { consultar, liberar } = simularPedido(mock, 'preparado', 0)
  await assert.rejects(
    avanzarEstadoPedido(id, 'entregado', usuario),
    /No se pudo avanzar/,
  )
  assert.match(
    String(consultar.mock.calls[2]?.arguments[0]),
    /WHERE id = \$1 AND cooperativa_id = \$2 AND estado = \$4/,
  )
  assert.deepEqual(consultar.mock.calls[2]?.arguments[1], [
    id,
    '7',
    'entregado',
    'preparado',
  ])
  assert.deepEqual(
    consultar.mock.calls.map(({ arguments: [sql] }) => sql.split(' ')[0]),
    ['BEGIN', 'SELECT', 'UPDATE', 'ROLLBACK'],
  )
  assert.equal(liberar.mock.callCount(), 1)
})
