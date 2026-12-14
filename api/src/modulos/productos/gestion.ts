import { Router, json } from 'express'
import type {
  ErrorRequestHandler,
  Request,
  RequestHandler,
  Response,
} from 'express'
import { baseDatos } from '../../infraestructura/base-datos.ts'
import { validarOrigen } from '../autenticacion/origen.ts'
import { resolverSesion } from '../autenticacion/sesiones.ts'
import type { ProductoListado } from './producto.ts'

const datosInvalidos = { error: 'Datos de producto inválidos' }
const idInvalido = { error: 'Identificador de producto inválido' }
const productoNoEncontrado = { error: 'Producto no encontrado' }
const camposDevueltos =
  'id::text AS id, nombre, precio_lista_actual::text AS precio, stock'
const stockMaximo = 2147483647

interface DatosProducto {
  nombre?: string
  precio?: string
  stock?: number | null
}

export function leerDatos(cuerpo: unknown): DatosProducto | undefined {
  if (!cuerpo || typeof cuerpo !== 'object' || Array.isArray(cuerpo)) return
  const claves = Object.keys(cuerpo)
  if (
    !claves.length ||
    claves.some((campo) => !['nombre', 'precio', 'stock'].includes(campo))
  )
    return

  const datos: DatosProducto = {}
  if ('nombre' in cuerpo) {
    if (
      typeof cuerpo.nombre !== 'string' ||
      !cuerpo.nombre.trim() ||
      cuerpo.nombre.includes('\0')
    )
      return
    datos.nombre = cuerpo.nombre
  }
  if ('precio' in cuerpo) {
    if (
      typeof cuerpo.precio !== 'string' ||
      !/^[0-9]{1,10}\.[0-9]{2}$/.test(cuerpo.precio)
    )
      return
    datos.precio = cuerpo.precio
  }
  if ('stock' in cuerpo) {
    const { stock } = cuerpo
    if (
      stock !== null &&
      (typeof stock !== 'number' ||
        !Number.isInteger(stock) ||
        stock < 0 ||
        stock > stockMaximo)
    )
      return
    datos.stock = stock
  }
  return datos
}

export function idValido(id: string | undefined): id is string {
  return (
    id !== undefined &&
    /^[1-9][0-9]{0,18}$/.test(id) &&
    BigInt(id) <= 9223372036854775807n
  )
}

type Parametros = Record<string, string>
type Operacion = (
  solicitud: Request<Parametros, unknown, unknown>,
  respuesta: Response<unknown>,
  cooperativaId: string,
) => Promise<void>

function conCooperativa(
  operacion: Operacion,
): RequestHandler<Parametros, unknown, unknown> {
  return async (solicitud, respuesta) => {
    try {
      const usuario = await resolverSesion(solicitud.get('Cookie'))
      if (!usuario) {
        respuesta.status(401).json({ error: 'Autenticación requerida' })
        return
      }
      if (usuario.rol !== 'cooperativa') {
        respuesta
          .status(403)
          .json({ error: 'No tenés permiso para gestionar productos' })
        return
      }
      await operacion(solicitud, respuesta, usuario.cooperativaId)
    } catch {
      console.error('Error al gestionar productos')
      respuesta.status(503).json({ error: 'Servicio no disponible' })
    }
  }
}

const analizarJson = json({ limit: '16kb', inflate: false })
const responderJsonInvalido: ErrorRequestHandler = (
  error: unknown,
  _solicitud,
  respuesta,
  siguiente,
) => {
  if (respuesta.headersSent) {
    siguiente(error)
    return
  }
  respuesta.status(400).json(datosInvalidos)
}

const crearProducto = conCooperativa(
  async (solicitud, respuesta, cooperativaId) => {
    const datos = leerDatos(solicitud.body)
    if (
      !datos ||
      datos.nombre === undefined ||
      datos.precio === undefined ||
      datos.stock === undefined
    ) {
      respuesta.status(400).json(datosInvalidos)
      return
    }
    const {
      rows: [producto],
    } = await baseDatos.query<ProductoListado>(
      'INSERT INTO productos (cooperativa_id, nombre, precio_lista_actual, stock) VALUES ($1, $2, $3, $4)' +
        ' RETURNING ' +
        camposDevueltos,
      [cooperativaId, datos.nombre, datos.precio, datos.stock],
    )
    if (!producto) throw new Error('La escritura no devolvió el producto')
    respuesta.status(201).json(producto)
  },
)

const modificarProducto = conCooperativa(
  async (solicitud, respuesta, cooperativaId) => {
    const { id } = solicitud.params
    if (!idValido(id)) {
      respuesta.status(400).json(idInvalido)
      return
    }
    const datos = leerDatos(solicitud.body)
    if (!datos) {
      respuesta.status(400).json(datosInvalidos)
      return
    }
    const {
      rows: [producto],
    } = await baseDatos.query<ProductoListado>(
      'UPDATE productos SET nombre = COALESCE($3, nombre),' +
        ' precio_lista_actual = COALESCE($4, precio_lista_actual),' +
        ' stock = CASE WHEN $5::boolean THEN $6::integer ELSE stock END' +
        ' WHERE id = $1 AND cooperativa_id = $2 AND activo' +
        ' RETURNING ' +
        camposDevueltos,
      [
        id,
        cooperativaId,
        datos.nombre ?? null,
        datos.precio ?? null,
        datos.stock !== undefined,
        datos.stock ?? null,
      ],
    )
    if (!producto) {
      respuesta.status(404).json(productoNoEncontrado)
      return
    }
    respuesta.json(producto)
  },
)

const darDeBajaProducto = conCooperativa(
  async (solicitud, respuesta, cooperativaId) => {
    const { id } = solicitud.params
    if (!idValido(id)) {
      respuesta.status(400).json(idInvalido)
      return
    }
    const { rowCount } = await baseDatos.query(
      'UPDATE productos SET activo = false WHERE id = $1 AND cooperativa_id = $2',
      [id, cooperativaId],
    )
    if (!rowCount) {
      respuesta.status(404).json(productoNoEncontrado)
      return
    }
    respuesta.status(204).end()
  },
)

export const rutasGestionProductos = Router()
rutasGestionProductos.post(
  '/',
  validarOrigen,
  analizarJson,
  responderJsonInvalido,
  crearProducto,
)
rutasGestionProductos.patch(
  '/:id',
  validarOrigen,
  analizarJson,
  responderJsonInvalido,
  modificarProducto,
)
rutasGestionProductos.delete('/:id', validarOrigen, darDeBajaProducto)
