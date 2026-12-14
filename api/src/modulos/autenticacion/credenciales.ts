import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto'

const opciones = { N: 2 ** 15, r: 8, p: 3, maxmem: 64 * 1024 * 1024 }
const formatoHash = /^scrypt-v1:([a-f0-9]{32}):([a-f0-9]{64})$/

function derivar(contrasena: string, sal: Buffer): Promise<Buffer> {
  return new Promise((resolver, rechazar) => {
    scrypt(contrasena, sal, 32, opciones, (error, clave) => {
      if (error) rechazar(error)
      else resolver(clave)
    })
  })
}

export function normalizarCorreo(valor: string): string | undefined {
  const correo = valor.trim().toLowerCase()
  if (correo.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/u.test(correo))
    return correo
}

export function contrasenaValida(valor: unknown): valor is string {
  return (
    typeof valor === 'string' &&
    valor.length > 0 &&
    Array.from(valor).length <= 1024
  )
}

export async function generarHashContrasena(
  contrasena: string,
): Promise<string> {
  const sal = randomBytes(16)
  const clave = await derivar(contrasena, sal)
  return 'scrypt-v1:' + sal.toString('hex') + ':' + clave.toString('hex')
}

export async function verificarContrasena(
  contrasena: string,
  hash: string | undefined,
): Promise<boolean> {
  const partes = formatoHash.exec(hash ?? '')
  const sal = partes?.[1] ? Buffer.from(partes[1], 'hex') : Buffer.alloc(16)
  const esperada = partes?.[2]
    ? Buffer.from(partes[2], 'hex')
    : Buffer.alloc(32)
  const coincide = timingSafeEqual(await derivar(contrasena, sal), esperada)
  return partes !== null && coincide
}
