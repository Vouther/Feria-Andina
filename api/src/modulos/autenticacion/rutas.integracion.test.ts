import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import pg from 'pg'
import request from 'supertest'
import { generarHashContrasena } from './credenciales.ts'

const urlPrueba = process.env.FERIA_RF1_TEST_DATABASE_URL

test(
  'POST /api/auth/login guarda y revoca sesiones, y limita intentos en PostgreSQL',
  {
    skip: urlPrueba
      ? false
      : 'Configurar FERIA_RF1_TEST_DATABASE_URL para habilitar PostgreSQL',
  },
  async () => {
    assert.ok(urlPrueba)
    const url = new URL(urlPrueba)
    assert.match(
      url.pathname,
      /^\/feria_pruebas(?:_[a-z0-9_]+)?$/,
      'Se requiere una base de prueba dedicada',
    )
    url.searchParams.delete('options')
    const administrador = new pg.Pool({
      connectionString: url.href,
      connectionTimeoutMillis: 5000,
    })
    const esquema = 'rf1_' + randomUUID().replaceAll('-', '')
    let esquemaCreado = false

    try {
      await administrador.query('CREATE SCHEMA ' + esquema)
      esquemaCreado = true
      url.searchParams.set('options', '-c search_path=' + esquema)
      process.env.DATABASE_URL = url.href
      const origen = 'http://127.0.0.1:5173'
      process.env.FERIA_WEB_ORIGEN = origen
      process.env.NODE_ENV = 'test'

      const { baseDatos } = await import('../../infraestructura/base-datos.ts')
      try {
        const { app } = await import('../../app.ts')
        const { resolverSesion } = await import('./sesiones.ts')
        for (const archivo of ['001_catalogo.sql', '003_autenticacion.sql']) {
          const ruta = new URL('../../../sql/' + archivo, import.meta.url)
          await baseDatos.query(await readFile(ruta, 'utf8'))
        }

        const {
          rows: [cooperativa],
        } = await baseDatos.query<{ id: string }>(
          'INSERT INTO cooperativas (nombre) VALUES ($1) RETURNING id::text',
          ['Cooperativa de pruebas'],
        )
        assert.ok(cooperativa)
        const contrasena = 'contraseña ficticia para integración'
        const hash = await generarHashContrasena(contrasena)
        const correo = 'comprador@example.com'
        const correoCooperativa = 'cooperativa@example.com'
        const { rows: cuentas } = await baseDatos.query<{
          id: string
          correo: string
        }>(
          'INSERT INTO usuarios (correo, contrasena_hash, rol, cooperativa_id)' +
            " VALUES ($1, $2, 'comprador', NULL), ($3, $2, 'cooperativa', $4) RETURNING id::text, correo",
          [correo, hash, correoCooperativa, cooperativa.id],
        )
        const comprador = cuentas.find((cuenta) => cuenta.correo === correo)
        const administradorCooperativa = cuentas.find(
          (cuenta) => cuenta.correo === correoCooperativa,
        )
        assert.ok(comprador && administradorCooperativa)

        const login = (correo: string, clave = contrasena) =>
          request(app)
            .post('/api/auth/login')
            .set('Origin', origen)
            .send({ correo, contrasena: clave })
        const primera = await login(correo).expect(200, {
          usuarioId: comprador.id,
          rol: 'comprador',
          cooperativaId: null,
        })
        const encabezados: unknown = primera.headers['set-cookie']
        assert.ok(
          Array.isArray(encabezados) && typeof encabezados[0] === 'string',
        )
        const cookie = encabezados[0].split(';')[0]
        assert.ok(cookie)
        assert.deepEqual(await resolverSesion(cookie), {
          usuarioId: comprador.id,
          rol: 'comprador',
          cooperativaId: null,
        })
        await login(correo).set('Cookie', cookie).expect(200)
        assert.equal(await resolverSesion(cookie), undefined)

        await login(correoCooperativa).expect(200, {
          usuarioId: administradorCooperativa.id,
          rol: 'cooperativa',
          cooperativaId: cooperativa.id,
        })
        for (let intento = 3; intento <= 5; intento += 1) {
          await login(correo, 'incorrecta').expect(401, {
            error: 'Credenciales inválidas',
          })
        }
        const bloqueada = await login(correo).expect(429)
        assert.ok(Number(bloqueada.headers['retry-after']) > 0)
      } finally {
        await baseDatos.end()
      }
    } finally {
      try {
        if (esquemaCreado)
          await administrador.query('DROP SCHEMA ' + esquema + ' CASCADE')
      } finally {
        await administrador.end()
      }
    }
  },
)
