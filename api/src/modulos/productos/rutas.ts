import { Router } from 'express'
import { baseDatos } from '../../infraestructura/base-datos.ts'

interface ProductoListado {
  id: string
  nombre: string
  precio: string
  stock: number | null
}

const productosPorPagina = 20

function leerEnteroPositivo(valor: unknown): number | undefined {
  if (typeof valor !== 'string' || !/^\d+$/.test(valor)) {
    return undefined
  }

  const entero = Number(valor)
  return Number.isSafeInteger(entero) && entero > 0 ? entero : undefined
}

export const rutasProductos = Router()

rutasProductos.get('/productos', async (solicitud, respuesta) => {
  const cooperativaId = leerEnteroPositivo(solicitud.query.cooperativaId)
  if (cooperativaId === undefined) {
    respuesta
      .status(400)
      .json({ error: 'cooperativaId debe ser un entero positivo' })
    return
  }

  const pagina =
    solicitud.query.pagina === undefined
      ? 1
      : leerEnteroPositivo(solicitud.query.pagina)
  if (pagina === undefined) {
    respuesta.status(400).json({ error: 'pagina debe ser un entero positivo' })
    return
  }

  const desplazamiento = BigInt(pagina - 1) * BigInt(productosPorPagina)

  try {
    const { rows: productos } = await baseDatos.query<ProductoListado>(
      `SELECT id::text AS id, nombre, precio_lista_actual::text AS precio, stock
       FROM productos
       WHERE cooperativa_id = $1
       ORDER BY productos.id ASC
       LIMIT $2 OFFSET $3`,
      [cooperativaId, productosPorPagina, desplazamiento],
    )

    respuesta.json({ productos })
  } catch (error) {
    console.error('Error al consultar los productos:', error)
    respuesta
      .status(503)
      .json({ error: 'No se pudieron consultar los productos' })
  }
})
