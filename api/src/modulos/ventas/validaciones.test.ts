import assert from 'node:assert/strict'
import { test } from 'node:test'
import { esMes } from './validaciones.ts'

for (const [mes, valido] of [
  ['2026-00', false],
  ['2026-01', true],
  ['2026-02', true],
  ['2026-11', true],
  ['2026-12', true],
  ['2026-13', false],
  ['0000-01', false],
  ['0001-01', true],
  ['0002-01', true],
  ['9998-12', true],
  ['9999-12', true],
  ['10000-12', false],
  [undefined, false],
  [['2026-01', '2026-02'], false],
] as const) {
  test('valida el mes ' + String(mes), () => {
    assert.equal(esMes(mes), valido)
  })
}
