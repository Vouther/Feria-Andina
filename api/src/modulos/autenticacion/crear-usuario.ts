import { text } from 'node:stream/consumers'
import { baseDatos } from '../../infraestructura/base-datos.ts'
import {
  contrasenaValida,
  generarHashContrasena,
  normalizarCorreo,
} from './credenciales.ts'

try {
  const [, , correoIngresado, rol, cooperativaId] = process.argv
  const correo = normalizarCorreo(correoIngresado ?? '')
  const esComprador = rol === 'comprador' && cooperativaId === undefined
  const esCooperativa =
    rol === 'cooperativa' &&
    !!cooperativaId &&
    /^[1-9][0-9]{0,18}$/.test(cooperativaId) &&
    BigInt(cooperativaId) <= 9223372036854775807n

  if (!correo || (!esComprador && !esCooperativa) || process.stdin.isTTY) {
    console.error(
      'Uso: crear-usuario.ts <correo> <comprador|cooperativa> [cooperativaId]. Contraseña por entrada estándar.',
    )
    process.exitCode = 1
  } else {
    const contrasena = (await text(process.stdin)).replace(/\r?\n$/, '')
    if (!contrasenaValida(contrasena)) {
      console.error('Ingresá una contraseña válida.')
      process.exitCode = 1
    } else {
      const hash = await generarHashContrasena(contrasena)
      await baseDatos.query(
        'INSERT INTO usuarios (correo, contrasena_hash, rol, cooperativa_id) VALUES ($1, $2, $3, $4)',
        [correo, hash, rol, cooperativaId ?? null],
      )
      console.info('Cuenta creada.')
    }
  }
} catch {
  console.error(
    'No se pudo crear la cuenta. Revisá la base, el correo y la cooperativa.',
  )
  process.exitCode = 1
} finally {
  await baseDatos.end()
}
