import assert from 'node:assert/strict'
import { test } from 'node:test'
import { baseDatos } from '../../infraestructura/base-datos.ts'
import {
  limitePorCorreo,
  limitePorDireccion,
  registrarIntento,
} from './intentos.ts'

for (const limite of [limitePorCorreo, limitePorDireccion]) {
  for (const [cantidad, espera] of [
    [limite - 1, 0],
    [limite, 0],
    [limite + 1, 75],
  ] as const) {
    test('intento ' + cantidad + ' con límite ' + limite, async ({ mock }) => {
      mock.method(baseDatos, 'query', async () => ({
        rows: [{ cantidad, espera: 75 }],
      }))
      assert.equal(await registrarIntento('clave ficticia', limite), espera)
    })
  }
}

test('rechaza un registro de intento que no devuelve su contador', async ({
  mock,
}) => {
  mock.method(baseDatos, 'query', async () => ({ rows: [] }))
  await assert.rejects(
    registrarIntento('clave ficticia', limitePorCorreo),
    /No se pudo registrar el intento/,
  )
})
