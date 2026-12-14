import assert from 'node:assert/strict'
import { test } from 'node:test'
import request from 'supertest'
import { app } from '../../app.ts'
import { baseDatos } from '../../infraestructura/base-datos.ts'
import { generarHashContrasena } from './credenciales.ts'
import { hashIdentificador, resolverSesion } from './sesiones.ts'

const origenLocal = 'http://127.0.0.1:5173'
const origenSeguro = 'https://feria.example'
const credenciales = {
  correo: ' Persona@EXAMPLE.COM ',
  contrasena: 'contraseña ficticia de prueba',
}
const contrasenaHash = await generarHashContrasena(credenciales.contrasena)
const comprador = { usuarioId: '41', rol: 'comprador', cooperativaId: null }
const cooperativa = { usuarioId: '42', rol: 'cooperativa', cooperativaId: '7' }
const intentoPermitido = { cantidad: 1, espera: 900 }
const tokenAnterior = Buffer.alloc(32, 1).toString('base64url')

for (const [usuario, origen] of [
  [comprador, origenLocal],
  [cooperativa, origenSeguro],
] as const) {
  test(
    'inicia sesión para ' +
      usuario.rol +
      ' con el rol y la cooperativa de PostgreSQL',
    async ({ mock }) => {
      const origenPrevio = process.env.FERIA_WEB_ORIGEN
      process.env.FERIA_WEB_ORIGEN = origen
      try {
        const consultar = mock.method(
          baseDatos,
          'query',
          async (sql: string) => {
            if (sql.startsWith('INSERT INTO intentos_login'))
              return { rows: [intentoPermitido] }
            if (sql.includes('FROM usuarios'))
              return { rows: [{ ...usuario, contrasenaHash }] }
            assert.match(
              sql,
              /UPDATE sesiones.*WHERE token_hash = \$1.*INSERT INTO sesiones.*VALUES \(\$2, \$3,/,
            )
            return { rows: [] }
          },
        )
        const respuesta = await request(app)
          .post('/api/auth/login')
          .set('Origin', origen)
          .set('Cookie', 'feria_sesion=' + tokenAnterior)
          .send(credenciales)
          .expect('Cache-Control', 'no-store')
          .expect(200, usuario)
        const cookies: unknown = respuesta.headers['set-cookie']
        assert.ok(Array.isArray(cookies))
        const cookie: unknown = cookies[0]
        assert.equal(typeof cookie, 'string')
        if (typeof cookie !== 'string')
          throw new Error('Falta la cookie de sesión')
        assert.match(cookie, /^feria_sesion=[A-Za-z0-9_-]{43};.*Max-Age=28800/)
        assert.match(cookie, /Path=\/api;.*HttpOnly;.*SameSite=Lax/)
        assert.equal(/; Secure\b/.test(cookie), origen === origenSeguro)
        const token = cookie.match(/^feria_sesion=([^;]+)/)?.[1]
        assert.ok(token && token !== tokenAnterior)
        assert.deepEqual(consultar.mock.calls[2]?.arguments[1], [
          'persona@example.com',
        ])
        assert.deepEqual(consultar.mock.calls[3]?.arguments[1], [
          hashIdentificador(tokenAnterior),
          hashIdentificador(token),
          usuario.usuarioId,
        ])
      } finally {
        if (origenPrevio === undefined) delete process.env.FERIA_WEB_ORIGEN
        else process.env.FERIA_WEB_ORIGEN = origenPrevio
      }
    },
  )
}

test('responde 400 para JSON mal formado o credenciales inválidas en estructura', async ({
  mock,
}) => {
  const consultar = mock.method(baseDatos, 'query', async () => ({ rows: [] }))
  for (const cuerpo of [
    '{"correo":',
    '{"correo":"persona@example.com"}',
    JSON.stringify({ ...credenciales, rol: 'cooperativa' }),
  ]) {
    await request(app)
      .post('/api/auth/login')
      .set('Origin', origenLocal)
      .set('Content-Type', 'application/json')
      .send(cuerpo)
      .expect(400, { error: 'Solicitud inválida' })
  }
  assert.equal(consultar.mock.callCount(), 0)
})

test('responde 403 para origen ausente o externo antes de consultar', async ({
  mock,
}) => {
  const consultar = mock.method(baseDatos, 'query', async () => ({ rows: [] }))
  await request(app)
    .post('/api/auth/login')
    .send(credenciales)
    .expect(403, { error: 'Origen no permitido' })
  await request(app)
    .post('/api/auth/login')
    .set('Origin', 'http://127.0.0.1:9999')
    .send(credenciales)
    .expect(403, { error: 'Origen no permitido' })
  assert.equal(consultar.mock.callCount(), 0)
})

test('responde el mismo 401 para contraseña incorrecta y cuenta inexistente', async ({
  mock,
}) => {
  const consultar = mock.method(
    baseDatos,
    'query',
    async (sql: string, parametros: unknown[]) => {
      if (sql.startsWith('INSERT INTO intentos_login'))
        return { rows: [intentoPermitido] }
      return {
        rows:
          parametros[0] === 'persona@example.com'
            ? [{ ...comprador, contrasenaHash }]
            : [],
      }
    },
  )
  for (const cuerpo of [
    { ...credenciales, contrasena: 'incorrecta' },
    { ...credenciales, correo: 'ausente@example.com' },
  ]) {
    const respuesta = await request(app)
      .post('/api/auth/login')
      .set('Origin', origenLocal)
      .send(cuerpo)
      .expect(401, { error: 'Credenciales inválidas' })
    assert.equal(respuesta.headers['set-cookie'], undefined)
  }
  assert.equal(consultar.mock.callCount(), 6)
})

test('responde 429 con Retry-After sin verificar la contraseña si el correo agotó los intentos', async ({
  mock,
}) => {
  const consultar = mock.method(
    baseDatos,
    'query',
    async (_sql: string, parametros: unknown[]) => ({
      rows:
        parametros[2] === 5
          ? [{ cantidad: 6, espera: 75 }]
          : [intentoPermitido],
    }),
  )
  await request(app)
    .post('/api/auth/login')
    .set('Origin', origenLocal)
    .send(credenciales)
    .expect('Retry-After', '75')
    .expect(429, { error: 'Demasiados intentos. Volvé a intentar más tarde.' })
  assert.equal(consultar.mock.callCount(), 2)
})

test('responde 503 y registra solo un mensaje fijo cuando falla PostgreSQL', async ({
  mock,
}) => {
  mock.method(baseDatos, 'query', async () => {
    throw new Error('Detalle ficticio')
  })
  const registrar = mock.method(console, 'error', () => {})
  const respuesta = await request(app)
    .post('/api/auth/login')
    .set('Origin', origenLocal)
    .send(credenciales)
    .expect(503, { error: 'Servicio no disponible' })
  assert.equal(respuesta.headers['set-cookie'], undefined)
  assert.deepEqual(registrar.mock.calls[0]?.arguments, [
    'Error al iniciar sesión',
  ])
})

test('resuelve la identidad con la sesión vigente en el servidor', async ({
  mock,
}) => {
  const consultar = mock.method(baseDatos, 'query', async () => ({
    rows: [cooperativa],
  }))
  assert.equal(await resolverSesion('feria_sesion=invalida'), undefined)
  assert.deepEqual(
    await resolverSesion('feria_sesion=' + tokenAnterior),
    cooperativa,
  )
  assert.equal(consultar.mock.callCount(), 1)
  assert.match(
    String(consultar.mock.calls[0]?.arguments[0]),
    /revocada_en IS NULL AND s.vence_en > CURRENT_TIMESTAMP/,
  )
  assert.deepEqual(consultar.mock.calls[0]?.arguments[1], [
    hashIdentificador(tokenAnterior),
  ])
})
