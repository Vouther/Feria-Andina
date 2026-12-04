export interface Producto {
  id: string
  nombre: string
  precio: string
  stock: number | null
}

export function esProducto(valor: unknown): valor is Producto {
  return (
    typeof valor === 'object' &&
    valor !== null &&
    'id' in valor &&
    typeof valor.id === 'string' &&
    'nombre' in valor &&
    typeof valor.nombre === 'string' &&
    'precio' in valor &&
    typeof valor.precio === 'string' &&
    /^\d+(\.\d+)?$/.test(valor.precio) &&
    Number.isFinite(Number(valor.precio)) &&
    'stock' in valor &&
    (valor.stock === null ||
      (typeof valor.stock === 'number' &&
        Number.isSafeInteger(valor.stock) &&
        valor.stock >= 0))
  )
}
