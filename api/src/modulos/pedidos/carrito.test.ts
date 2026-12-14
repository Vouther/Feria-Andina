import assert from 'node:assert/strict'
import { test } from 'node:test'
import { cantidadValida, esId, leerCarrito } from './carrito.ts'

test('valida IDs bigint canónicos sin pérdida de precisión', () => {
  for (const id of ['1', '9223372036854775807']) assert.equal(esId(id), true)
  for (const id of ['0', '01', '9223372036854775808', 1])
    assert.equal(esId(id), false)
})

test('acepta cantidades enteras positivas dentro del rango almacenado', () => {
  for (const cantidad of [1, 2, 2147483646, 2147483647])
    assert.equal(cantidadValida(cantidad), true)
  for (const cantidad of [-1, 0, 1.5, 2147483648, '1'])
    assert.equal(cantidadValida(cantidad), false)
})

test('acepta el ID justo por debajo del máximo y rechaza signos y espacios', () => {
  assert.equal(esId('9223372036854775806'), true)
  for (const id of ['+1', '-1', ' 1', '1 ', '1e0'])
    assert.equal(esId(id), false)
})

for (const [caso, cuerpo] of [
  [
    'grupo sin productos',
    { cooperativas: [{ cooperativaId: '1', productos: [] }] },
  ],
  [
    'ID de cooperativa con ceros iniciales',
    {
      cooperativas: [
        { cooperativaId: '01', productos: [{ productoId: '2', cantidad: 1 }] },
      ],
    },
  ],
  [
    'ID de producto por encima de bigint',
    {
      cooperativas: [
        {
          cooperativaId: '1',
          productos: [{ productoId: '9223372036854775808', cantidad: 1 }],
        },
      ],
    },
  ],
  [
    'línea sin cantidad',
    {
      cooperativas: [{ cooperativaId: '1', productos: [{ productoId: '2' }] }],
    },
  ],
  ['línea nula', { cooperativas: [{ cooperativaId: '1', productos: [null] }] }],
] as const) {
  test('rechaza ' + caso + ' como estructura inválida', () => {
    assert.deepEqual(leerCarrito(cuerpo), {
      codigo: 400,
      error: 'Solicitud inválida',
    })
  })
}

test('distingue estructura inválida, cooperativa repetida y cantidades a validar por grupo', () => {
  const grupo = {
    cooperativaId: '1',
    productos: [{ productoId: '2', cantidad: -1 }],
  }
  assert.deepEqual(leerCarrito({ cooperativas: [] }), {
    codigo: 400,
    error: 'Solicitud inválida',
  })
  assert.deepEqual(leerCarrito({ cooperativas: [grupo, grupo] }), {
    codigo: 422,
    error: 'Cooperativa repetida en la solicitud',
  })
  assert.deepEqual(leerCarrito({ cooperativas: [grupo] }), { grupos: [grupo] })
})
