import { describe, expect, it } from 'vitest';
import { calcularTotal } from './calcularTotal.ts';

describe('calcularTotal', () => {
  it('devuelve 0 para un carrito vacío', () => {
    expect(calcularTotal([])).toBe(0);
  });

  it('calcula el total de un producto con descuento redondeado a 2 decimales', () => {
    expect(calcularTotal([{ precio: 99.99, cantidad: 1, descuento: 0.15 }])).toBe(84.99);
    expect(calcularTotal([{ precio: 100, cantidad: 2, descuento: 0.25 }])).toBe(150);
  });

  it('lanza un error cuando alguna cantidad es negativa', () => {
    expect(() =>
      calcularTotal([
        { precio: 100, cantidad: 1 },
        { precio: 50, cantidad: -2 },
      ]),
    ).toThrowError('Cantidad inválida');
  });
});
