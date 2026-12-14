import assert from 'node:assert/strict'
import { test } from 'node:test'
import { contrasenaValida, normalizarCorreo } from './credenciales.ts'

const dominio = ['a'.repeat(63), 'b'.repeat(63), 'c'.repeat(61)].join('.')

for (const [longitud, valido] of [
  [253, true],
  [254, true],
  [255, false],
] as const) {
  test('correo de ' + longitud + ' caracteres', () => {
    const correo = 'p'.repeat(longitud - dominio.length - 1) + '@' + dominio
    assert.equal(correo.length, longitud)
    assert.equal(normalizarCorreo(correo), valido ? correo : undefined)
  })
}

for (const [longitud, valido] of [
  [0, false],
  [1, true],
  [1023, true],
  [1024, true],
  [1025, false],
] as const) {
  test('contraseña de ' + longitud + ' caracteres Unicode', () => {
    assert.equal(contrasenaValida('🔑'.repeat(longitud)), valido)
  })
}

test('rechaza un correo sin arroba y una contraseña que no sea texto', () => {
  assert.equal(normalizarCorreo('persona.example.com'), undefined)
  assert.equal(contrasenaValida(123456), false)
})
