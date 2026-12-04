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

test('lanza un error si alguna cantidad es negativa', () => {
  expect(() =>
    calcularTotal([
      { precio: 10, cantidad: 2 },
      { precio: 5, cantidad: -1 },
    ]),
  ).toThrow(new Error('Cantidad inválida'))
})
