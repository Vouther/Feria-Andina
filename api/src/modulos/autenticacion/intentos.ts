import { baseDatos } from '../../infraestructura/base-datos.ts'
import { hashIdentificador } from './sesiones.ts'

export const limitePorCorreo = 5
export const limitePorDireccion = 30
const ventanaEnSegundos = 15 * 60

export async function registrarIntento(
  clave: string,
  limite: number,
): Promise<number> {
  const { rows } = await baseDatos.query<{ cantidad: number; espera: number }>(
    'INSERT INTO intentos_login AS i (clave, cantidad, vence_en)' +
      " VALUES ($1, 1, statement_timestamp() + $2::integer * INTERVAL '1 second')" +
      ' ON CONFLICT (clave) DO UPDATE SET' +
      ' cantidad = CASE WHEN i.vence_en <= statement_timestamp() THEN 1' +
      ' ELSE LEAST(i.cantidad + 1, $3::integer + 1) END,' +
      ' vence_en = CASE WHEN i.vence_en <= statement_timestamp() THEN EXCLUDED.vence_en ELSE i.vence_en END' +
      ' RETURNING i.cantidad, GREATEST(1, CEIL(EXTRACT(EPOCH FROM i.vence_en - statement_timestamp())))::integer AS espera',
    [hashIdentificador(clave), ventanaEnSegundos, limite],
  )
  const resultado = rows[0]
  if (!resultado)
    throw new Error('No se pudo registrar el intento de inicio de sesión')
  return resultado.cantidad > limite ? resultado.espera : 0
}
