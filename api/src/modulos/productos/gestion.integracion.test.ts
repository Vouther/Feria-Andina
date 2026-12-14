import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import pg from 'pg'
import request from 'supertest'

const urlPrueba = process.env.FERIA_RF2_TEST_DATABASE_URL

test(
  'RF2 aplica permisos y conserva el catálogo en PostgreSQL',
  {
    skip: urlPrueba
      ? false
      : 'Configurar FERIA_RF2_TEST_DATABASE_URL para habilitar PostgreSQL',
  },
  async (contexto) => {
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
    const esquema = 'rf2_' + randomUUID().replaceAll('-', '')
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
        const { crearSesion } = await import('../autenticacion/sesiones.ts')
        for (const archivo of [
          '001_catalogo.sql',
          '002_stock_productos.sql',
          '003_autenticacion.sql',
        ]) {
          await baseDatos.query(
            await readFile(
              new URL('../../../sql/' + archivo, import.meta.url),
              'utf8',
            ),
          )
        }
        const prepararUsuario = async (nombre: string) => {
          const {
            rows: [cooperativa],
          } = await baseDatos.query<{ id: string }>(
            'INSERT INTO cooperativas (nombre) VALUES ($1) RETURNING id::text',
            [nombre],
          )
          assert.ok(cooperativa)
          const {
            rows: [usuario],
          } = await baseDatos.query<{ id: string }>(
            "INSERT INTO usuarios (correo, contrasena_hash, rol, cooperativa_id) VALUES ($1, $2, 'cooperativa', $3) RETURNING id::text",
            [
              nombre.toLowerCase() + '@example.com',
              'cuenta de prueba sin login',
              cooperativa.id,
            ],
          )
          assert.ok(usuario)
          return {
            id: cooperativa.id,
            cookie:
              'feria_sesion=' + (await crearSesion(usuario.id, undefined)),
          }
        }
        const propia = await prepararUsuario('Propia')
        const ajena = await prepararUsuario('Ajena')
        const datos = { nombre: 'Quinoa', precio: '10.00', stock: 8 }
        const altaDirecta = async (cooperativaId: string) => {
          const {
            rows: [producto],
          } = await baseDatos.query<{ id: string }>(
            'INSERT INTO productos (cooperativa_id, nombre, precio_lista_actual, stock) VALUES ($1, $2, $3, $4) RETURNING id::text',
            [cooperativaId, datos.nombre, datos.precio, datos.stock],
          )
          assert.ok(producto)
          return producto.id
        }

        await contexto.test(
          'POST publica para la cooperativa autenticada',
          async () => {
            const creado = await request(app)
              .post('/api/productos')
              .set('Origin', origen)
              .set('Cookie', propia.cookie)
              .send(datos)
              .expect(201)
            const producto: unknown = creado.body
            assert.ok(
              producto && typeof producto === 'object' && 'id' in producto,
            )
            await request(app)
              .get('/api/productos')
              .query({ cooperativaId: propia.id })
              .expect(200, { productos: [{ id: producto.id, ...datos }] })
            await request(app)
              .get('/api/productos')
              .query({ cooperativaId: ajena.id })
              .expect(200, { productos: [] })
          },
        )

        await contexto.test(
          'PATCH cambia el stock propio y rechaza un producto ajeno',
          async () => {
            const id = await altaDirecta(propia.id)
            const idAjeno = await altaDirecta(ajena.id)
            await request(app)
              .patch('/api/productos/' + id)
              .set('Origin', origen)
              .set('Cookie', propia.cookie)
              .send({ stock: null })
              .expect(200, { id, ...datos, stock: null })
            await request(app)
              .patch('/api/productos/' + idAjeno)
              .set('Origin', origen)
              .set('Cookie', propia.cookie)
              .send({ stock: 0 })
              .expect(404, { error: 'Producto no encontrado' })
            await request(app)
              .get('/api/productos')
              .query({ cooperativaId: ajena.id })
              .expect(200, { productos: [{ id: idAjeno, ...datos }] })
          },
        )

        await contexto.test(
          'DELETE hace una baja lógica y la lista filtra antes de paginar',
          async () => {
            const baja = await prepararUsuario('Baja')
            const id = await altaDirecta(baja.id)
            const lote = await baseDatos.query<{ id: string }>(
              'INSERT INTO productos (cooperativa_id, nombre, precio_lista_actual, stock)' +
                ' SELECT $1, $2, $3, $4 FROM generate_series(1, 20) RETURNING id::text',
              [baja.id, datos.nombre, datos.precio, datos.stock],
            )
            await request(app)
              .delete('/api/productos/' + id)
              .set('Origin', origen)
              .set('Cookie', ajena.cookie)
              .expect(404, { error: 'Producto no encontrado' })
            for (let i = 0; i < 2; i++) {
              await request(app)
                .delete('/api/productos/' + id)
                .set('Origin', origen)
                .set('Cookie', baja.cookie)
                .expect(204, '')
            }
            const inactivo = await baseDatos.query<{ activo: boolean }>(
              'SELECT activo FROM productos WHERE id = $1',
              [id],
            )
            assert.deepEqual(inactivo.rows, [{ activo: false }])
            const ordenados = lote.rows
              .map((fila) => ({ ...datos, id: fila.id }))
              .sort((a, b) => Number(a.id) - Number(b.id))
            await request(app)
              .get('/api/productos')
              .query({ cooperativaId: baja.id, pagina: 1 })
              .expect(200, { productos: ordenados })
            await request(app)
              .get('/api/productos')
              .query({ cooperativaId: baja.id, pagina: 2 })
              .expect(200, { productos: [] })
          },
        )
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
