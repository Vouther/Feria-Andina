export const cantidadMaxima = 2147483647

export function esId(valor: unknown): valor is string {
  return (
    typeof valor === 'string' &&
    /^[1-9][0-9]{0,18}$/.test(valor) &&
    BigInt(valor) <= 9223372036854775807n
  )
}

export interface GrupoCarrito {
  cooperativaId: string
  productos: { productoId: string; cantidad: unknown }[]
}

type LecturaCarrito =
  { grupos: GrupoCarrito[] } | { codigo: 400 | 422; error: string }

const invalido = { codigo: 400, error: 'Solicitud inválida' } as const

export function leerCarrito(valor: unknown): LecturaCarrito {
  if (
    !valor ||
    typeof valor !== 'object' ||
    !('cooperativas' in valor) ||
    !Array.isArray(valor.cooperativas) ||
    !valor.cooperativas.length
  )
    return invalido

  const grupos: GrupoCarrito[] = []
  const cooperativas = new Set<string>()
  for (const grupo of valor.cooperativas as unknown[]) {
    if (
      !grupo ||
      typeof grupo !== 'object' ||
      !('cooperativaId' in grupo) ||
      !esId(grupo.cooperativaId) ||
      !('productos' in grupo) ||
      !Array.isArray(grupo.productos) ||
      !grupo.productos.length
    )
      return invalido

    if (cooperativas.has(grupo.cooperativaId)) {
      return { codigo: 422, error: 'Cooperativa repetida en la solicitud' }
    }
    cooperativas.add(grupo.cooperativaId)
    const productos: GrupoCarrito['productos'] = []
    for (const producto of grupo.productos as unknown[]) {
      if (
        !producto ||
        typeof producto !== 'object' ||
        !('productoId' in producto) ||
        !esId(producto.productoId) ||
        !('cantidad' in producto)
      )
        return invalido
      productos.push({
        productoId: producto.productoId,
        cantidad: producto.cantidad,
      })
    }
    grupos.push({ cooperativaId: grupo.cooperativaId, productos })
  }
  return { grupos }
}

export function cantidadValida(cantidad: unknown): cantidad is number {
  return (
    typeof cantidad === 'number' &&
    Number.isInteger(cantidad) &&
    cantidad > 0 &&
    cantidad <= cantidadMaxima
  )
}
