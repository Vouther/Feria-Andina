import { createHash, randomBytes } from 'node:crypto'
import { baseDatos } from '../../infraestructura/base-datos.ts'

export type UsuarioAutenticado =
  | { usuarioId: string; rol: 'comprador'; cooperativaId: null }
  | { usuarioId: string; rol: 'cooperativa'; cooperativaId: string }

export const nombreCookieSesion = 'feria_sesion'
export const duracionSesionMs = 8 * 60 * 60 * 1000

export function hashIdentificador(valor: string): Buffer {
  return createHash('sha256').update(valor).digest()
}

function leerToken(cookie: string | undefined): string | undefined {
  const prefijo = nombreCookieSesion + '='
  const campos = cookie
    ?.split(';')
    .map((campo) => campo.trim())
    .filter((campo) => campo.startsWith(prefijo))
  const token =
    campos?.length === 1 ? campos[0]?.slice(prefijo.length) : undefined
  if (token && /^[A-Za-z0-9_-]{43}$/.test(token)) return token
}

export async function crearSesion(
  usuarioId: string,
  cookieAnterior: string | undefined,
): Promise<string> {
  const token = randomBytes(32).toString('base64url')
  const anterior = leerToken(cookieAnterior)
  await baseDatos.query(
    'WITH revocada AS (' +
      ' UPDATE sesiones SET revocada_en = CURRENT_TIMESTAMP' +
      ' WHERE token_hash = $1 AND revocada_en IS NULL' +
      ') INSERT INTO sesiones (token_hash, usuario_id, creada_en, vence_en)' +
      " VALUES ($2, $3, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP + INTERVAL '8 hours')",
    [
      anterior ? hashIdentificador(anterior) : null,
      hashIdentificador(token),
      usuarioId,
    ],
  )
  return token
}

export async function resolverSesion(
  cookie: string | undefined,
): Promise<UsuarioAutenticado | undefined> {
  const token = leerToken(cookie)
  if (!token) return undefined
  const { rows } = await baseDatos.query<UsuarioAutenticado>(
    'SELECT u.id::text AS "usuarioId", u.rol, u.cooperativa_id::text AS "cooperativaId"' +
      ' FROM sesiones AS s JOIN usuarios AS u ON u.id = s.usuario_id' +
      ' WHERE s.token_hash = $1 AND s.revocada_en IS NULL AND s.vence_en > CURRENT_TIMESTAMP',
    [hashIdentificador(token)],
  )
  return rows[0]
}
