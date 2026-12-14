import { Router } from 'express'
import { baseDatos } from '../../infraestructura/base-datos.ts'

import { rutasGestionProductos } from './gestion.ts'
import type { ProductoListado } from './producto.ts'

const productosPorPagina = 20

function leerEnteroPositivo(valor: unknown): number | undefined {
  if (typeof valor !== 'string' || !/^\d+$/.test(valor)) {
    return undefined
  }

  const entero = Number(valor)
  return Number.isSafeInteger(entero) && entero > 0 ? entero : undefined
}

type ParametrosProductos =
  { cooperativaId: number; pagina: number } | { error: string }

function validarConsultaProductos(
  cooperativaRecibida: unknown,
  paginaRecibida: unknown,
): ParametrosProductos {
  const cooperativaId = leerEnteroPositivo(cooperativaRecibida)
  if (cooperativaId === undefined) {
    return { error: 'cooperativaId debe ser un entero positivo' }
  }

  const pagina =
    paginaRecibida === undefined ? 1 : leerEnteroPositivo(paginaRecibida)
  if (pagina === undefined) {
    return { error: 'pagina debe ser un entero positivo' }
  }

  return { cooperativaId, pagina }
}

async function listarProductos(
  cooperativaId: number,
  pagina: number,
): Promise<ProductoListado[]> {
  const desplazamiento = BigInt(pagina - 1) * BigInt(productosPorPagina)
  const { rows } = await baseDatos.query<ProductoListado>(
    `SELECT id::text AS id, nombre, precio_lista_actual::text AS precio, stock
     FROM productos
     WHERE cooperativa_id = $1 AND activo
     ORDER BY productos.id ASC
     LIMIT $2 OFFSET $3`,
    [cooperativaId, productosPorPagina, desplazamiento],
  )

  return rows
}

export const rutasProductos = Router()

rutasProductos.get('/productos', async (solicitud, respuesta) => {
  const consulta = solicitud.query
  const parametros = validarConsultaProductos(
    consulta.cooperativaId,
    consulta.pagina,
  )
  if ('error' in parametros) {
    respuesta.status(400).json(parametros)
    return
  }

  const { cooperativaId, pagina } = parametros

  try {
    const productos = await listarProductos(cooperativaId, pagina)
    respuesta.json({ productos })
  } catch {
    console.error('Error al consultar los productos')
    respuesta
      .status(503)
      .json({ error: 'No se pudieron consultar los productos' })
  }
})

rutasProductos.use('/productos', rutasGestionProductos)
