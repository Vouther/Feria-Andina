import { expect, test } from 'vitest'
import { calcularTotal } from './calcularTotal'

test('devuelve cero para un carrito vacío', () => {
  expect(calcularTotal([])).toBe(0)
})

test('aplica el descuento y redondea el total a dos decimales', () => {
  expect(calcularTotal([{ precio: 6.25, cantidad: 3, descuento: 0.1 }])).toBe(
    16.88,
  )
})

test.each([
  { descuento: 0, esperado: 100 },
  { descuento: 0.0001, esperado: 99.99 },
  { descuento: 0.9999, esperado: 0.01 },
  { descuento: 1, esperado: 0 },
])('devuelve $esperado con descuento $descuento', ({ descuento, esperado }) => {
  expect(calcularTotal([{ precio: 100, cantidad: 1, descuento }])).toBe(
    esperado,
  )
})

test.each([-0.0001, 1.0001])(
  'rechaza el descuento fuera de rango %s',
  (descuento) => {
    expect(() =>
      calcularTotal([{ precio: 100, cantidad: 1, descuento }]),
    ).toThrow(new Error('Descuento inválido'))
  },
)

test('redondea una sola vez después de sumar todas las líneas', () => {
  expect(
    calcularTotal([
      { precio: 1.01, cantidad: 1, descuento: 0.5 },
      { precio: 1.01, cantidad: 1, descuento: 0.5 },
    ]),
  ).toBe(1.01)
})

test('lanza un error si alguna cantidad es negativa', () => {
  expect(() =>
    calcularTotal([
      { precio: 10, cantidad: 2 },
      { precio: 5, cantidad: -1 },
    ]),
  ).toThrow(new Error('Cantidad inválida'))
})
