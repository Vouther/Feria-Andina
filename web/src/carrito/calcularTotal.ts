interface ItemCarrito {
  precio: number
  cantidad: number
  descuento?: number
}

export function calcularTotal(items: readonly ItemCarrito[]): number {
  let total = 0

  for (const { precio, cantidad, descuento = 0 } of items) {
    if (cantidad < 0) {
      throw new Error('Cantidad inválida')
    }

    if (!(descuento >= 0 && descuento <= 1)) {
      throw new Error('Descuento inválido')
    }

    total += precio * cantidad * (1 - descuento)
  }

  const centavos = total * 100
  return Math.round(centavos + Math.abs(centavos) * Number.EPSILON) / 100
}
