import type { RequestHandler } from 'express'

export const validarOrigen: RequestHandler = (
  solicitud,
  respuesta,
  siguiente,
) => {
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
