import { Router, json } from 'express'
import type { ErrorRequestHandler, RequestHandler } from 'express'
import { baseDatos } from '../../infraestructura/base-datos.ts'
import {
  contrasenaValida,
  normalizarCorreo,
  verificarContrasena,
} from './credenciales.ts'
import {
  limitePorCorreo,
  limitePorDireccion,
  registrarIntento,
} from './intentos.ts'
import {
  crearSesion,
  duracionSesionMs,
  nombreCookieSesion,
} from './sesiones.ts'
import type { UsuarioAutenticado } from './sesiones.ts'

type Cuenta = UsuarioAutenticado & { contrasenaHash: string }

function leerCredenciales(cuerpo: unknown) {
  if (
    !cuerpo ||
    typeof cuerpo !== 'object' ||
    Object.keys(cuerpo).length !== 2 ||
    !('correo' in cuerpo) ||
    typeof cuerpo.correo !== 'string' ||
    !('contrasena' in cuerpo) ||
    !contrasenaValida(cuerpo.contrasena)
  )
    return

  const correo = normalizarCorreo(cuerpo.correo)
  if (correo) return { correo, contrasena: cuerpo.contrasena }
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
  respuesta.status(400).json({ error: 'Solicitud inválida' })
}

export const rutasAutenticacion = Router()

const validarOrigen: RequestHandler = (solicitud, respuesta, siguiente) => {
  respuesta.set('Cache-Control', 'no-store')
  const origen = process.env.FERIA_WEB_ORIGEN ?? 'http://127.0.0.1:5173'
  const permiteHttpLocal =
    process.env.NODE_ENV !== 'production' &&
    /^http:\/\/(?:127\.0\.0\.1|localhost|\[::1\])(?::[0-9]+)?$/.test(origen)

  if (
    solicitud.get('Origin') !== origen ||
    (!origen.startsWith('https://') && !permiteHttpLocal)
  ) {
    respuesta.status(403).json({ error: 'Origen no permitido' })
    return
  }
  siguiente()
}

const iniciarSesion: RequestHandler<
  Record<string, string>,
  unknown,
  unknown
> = async (solicitud, respuesta) => {
  const credenciales = leerCredenciales(solicitud.body)
  if (!credenciales) {
    respuesta.status(400).json({ error: 'Solicitud inválida' })
    return
  }

  try {
    const { correo, contrasena } = credenciales
    const direccion =
      solicitud.ip ?? solicitud.socket.remoteAddress ?? 'desconocida'
    const espera =
      (await registrarIntento('direccion:' + direccion, limitePorDireccion)) ||
      (await registrarIntento('correo:' + correo, limitePorCorreo))
    if (espera) {
      respuesta.set('Retry-After', String(espera))
      respuesta
        .status(429)
        .json({ error: 'Demasiados intentos. Volvé a intentar más tarde.' })
      return
    }

    const { rows } = await baseDatos.query<Cuenta>(
      'SELECT id::text AS "usuarioId", rol, cooperativa_id::text AS "cooperativaId",' +
        ' contrasena_hash AS "contrasenaHash" FROM usuarios WHERE correo = $1',
      [correo],
    )
    const cuenta = rows[0]
    const contrasenaCorrecta = await verificarContrasena(
      contrasena,
      cuenta?.contrasenaHash,
    )
    if (!cuenta || !contrasenaCorrecta) {
      respuesta.status(401).json({ error: 'Credenciales inválidas' })
      return
    }

    const token = await crearSesion(cuenta.usuarioId, solicitud.get('Cookie'))
    const { usuarioId, rol, cooperativaId } = cuenta
    respuesta.cookie(nombreCookieSesion, token, {
      httpOnly: true,
      sameSite: 'lax',
      secure: solicitud.get('Origin')?.startsWith('https://') === true,
      path: '/api',
      maxAge: duracionSesionMs,
    })
    respuesta.json({ usuarioId, rol, cooperativaId })
  } catch {
    console.error('Error al iniciar sesión')
    respuesta.status(503).json({ error: 'Servicio no disponible' })
  }
}

rutasAutenticacion.post(
  '/login',
  validarOrigen,
  json({ limit: '16kb', inflate: false }),
  responderJsonInvalido,
  iniciarSesion,
)
