import assert from 'node:assert/strict'
import { test } from 'node:test'
import { idValido, leerDatos } from './gestion.ts'

for (const [stock, valido] of [
  [-1, false],
  [0, true],
  [1, true],
  [2147483646, true],
  [2147483647, true],
  [2147483648, false],
  [0.5, false],
] as const) {
  test('valida el stock ' + stock, () => {
    assert.deepEqual(leerDatos({ stock }), valido ? { stock } : undefined)
  })
}

for (const [precio, valido] of [
  ['-0.01', false],
  ['0.00', true],
  ['0.01', true],
  ['9999999999.98', true],
  ['9999999999.99', true],
  ['10000000000.00', false],
  ['1.001', false],
] as const) {
  test('valida el precio ' + precio, () => {
    assert.deepEqual(leerDatos({ precio }), valido ? { precio } : undefined)
  })
}

for (const [id, valido] of [
  [undefined, false],
  ['0', false],
  ['1', true],
  ['2', true],
  ['01', false],
  ['9223372036854775806', true],
  ['9223372036854775807', true],
  ['9223372036854775808', false],
] as const) {
  test('valida el ID ' + String(id), () => {
    assert.equal(idValido(id), valido)
  })
}
