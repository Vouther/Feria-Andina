import { Router, json } from 'express'
import type {
  ErrorRequestHandler,
  Request,
  RequestHandler,
  Response,
} from 'express'
import { validarOrigen } from '../autenticacion/origen.ts'
import { resolverSesion } from '../autenticacion/sesiones.ts'
import type { UsuarioAutenticado } from '../autenticacion/sesiones.ts'
import { esId, leerCarrito } from './carrito.ts'
import {
  avanzarEstadoPedido,
  confirmarPedido,
  consultarPedido,
  crearPedidos,
} from './servicio.ts'

const solicitudInvalida = { error: 'Solicitud inválida' }
const idInvalido = { error: 'Identificador de pedido inválido' }
type Parametros = Record<string, string>

type Operacion = (
  solicitud: Request<Parametros, unknown, unknown>,
  respuesta: Response<unknown>,
  usuario: UsuarioAutenticado,
) => Promise<void>

function conSesion(
  operacion: Operacion,
): RequestHandler<Parametros, unknown, unknown> {
  return async (solicitud, respuesta) => {
    respuesta.set('Cache-Control', 'no-store')
    try {
      const usuario = await resolverSesion(solicitud.get('Cookie'))
      if (!usuario) {
        respuesta.status(401).json({ error: 'Autenticación requerida' })
        return
      }
      await operacion(solicitud, respuesta, usuario)
    } catch {
      console.error('Error al procesar pedidos')
      respuesta.status(503).json({ error: 'Servicio no disponible' })
    }
  }
}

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
  respuesta.status(400).json(solicitudInvalida)
}

const crear = conSesion(async (solicitud, respuesta, usuario) => {
  if (usuario.rol !== 'comprador') {
    respuesta.status(403).json({ error: 'No tenés permiso para crear pedidos' })
    return
  }
  const entrada = leerCarrito(solicitud.body)
  if ('error' in entrada) {
    respuesta.status(entrada.codigo).json({ error: entrada.error })
    return
  }
  const resultado = await crearPedidos(entrada.grupos, usuario)
  if (!resultado.pedidos.length) {
    respuesta.status(404).json({
      error: 'No se pudo crear ningún pedido',
      fallidos: resultado.fallidos,
    })
    return
  }
  respuesta.status(201).json(resultado)
})

const consultar = conSesion(async (solicitud, respuesta, usuario) => {
  const { id } = solicitud.params
  if (!esId(id)) {
    respuesta.status(400).json(idInvalido)
    return
  }
  const pedido = await consultarPedido(id, usuario)
  if (!pedido) {
    respuesta.status(404).json({ error: 'Pedido no encontrado' })
    return
  }
  respuesta.json(pedido)
})

const confirmar = conSesion(async (solicitud, respuesta, usuario) => {
  const { id } = solicitud.params
  if (!esId(id)) {
    respuesta.status(400).json(idInvalido)
    return
  }
  const confirmacion = await confirmarPedido(id, usuario)
  if ('error' in confirmacion) {
    respuesta.status(confirmacion.codigo).json({ error: confirmacion.error })
    return
  }
  respuesta.json(confirmacion)
})

const avanzar = conSesion(async (solicitud, respuesta, usuario) => {
  const { id } = solicitud.params
  if (!esId(id)) {
    respuesta.status(400).json(idInvalido)
    return
  }
  const cuerpo = solicitud.body
  if (
    !cuerpo ||
    typeof cuerpo !== 'object' ||
    !('estado' in cuerpo) ||
    typeof cuerpo.estado !== 'string'
  ) {
    respuesta.status(400).json(solicitudInvalida)
    return
  }
  if (cuerpo.estado !== 'preparado' && cuerpo.estado !== 'entregado') {
    respuesta.status(422).json({ error: 'Estado inválido' })
    return
  }

  const resultado = await avanzarEstadoPedido(id, cuerpo.estado, usuario)
  if ('error' in resultado) {
    respuesta.status(resultado.codigo).json({ error: resultado.error })
    return
  }
  respuesta.json(resultado)
})

export const rutasPedidos = Router()
rutasPedidos.post(
  '/',
  validarOrigen,
  json({ limit: '64kb', inflate: false }),
  responderJsonInvalido,
  crear,
)
rutasPedidos.get('/:id', consultar)
rutasPedidos.post('/:id/confirmacion', validarOrigen, confirmar)
rutasPedidos.patch(
  '/:id/estado',
  validarOrigen,
  json({ limit: '16kb', inflate: false }),
  responderJsonInvalido,
  avanzar,
)
