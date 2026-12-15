import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import pg from 'pg'
import request from 'supertest'

const urlPrueba = process.env.FERIA_RF3_TEST_DATABASE_URL

test(
  'RF3 a RF5 operan con pedidos en PostgreSQL',
  {
    skip: urlPrueba
      ? false
      : 'Configurar FERIA_RF3_TEST_DATABASE_URL para habilitar PostgreSQL',
  },
  async (contexto) => {
    assert.ok(urlPrueba)
    const url = new URL(urlPrueba)
    assert.match(
      url.pathname,
      /^\/feria_pruebas(?:_[a-z0-9_]+)?$/,
      'Se requiere una base dedicada de prueba',
    )
    url.searchParams.delete('options')
    const administrador = new pg.Pool({
      connectionString: url.href,
      connectionTimeoutMillis: 5000,
    })
    const esquema = 'rf3_' + randomUUID().replaceAll('-', '')
    let esquemaCreado = false

    try {
      await administrador.query('CREATE SCHEMA ' + esquema)
      esquemaCreado = true
      url.searchParams.set('options', '-c search_path=' + esquema)
      process.env.DATABASE_URL = url.href
      process.env.NODE_ENV = 'test'
      const origen = 'http://127.0.0.1:5173'
      process.env.FERIA_WEB_ORIGEN = origen
      const { baseDatos } = await import('../../infraestructura/base-datos.ts')
      try {
        const { app } = await import('../../app.ts')
        const { crearSesion } = await import('../autenticacion/sesiones.ts')
        const agente = request(app)
        for (const archivo of [
          '001_catalogo.sql',
          '002_stock_productos.sql',
          '003_autenticacion.sql',
          '004_pedidos.sql',
          '004_pedidos.sql',
          '005_ventas.sql',
        ]) {
          await baseDatos.query(
            await readFile(
              new URL('../../../sql/' + archivo, import.meta.url),
              'utf8',
            ),
          )
        }
        const crearCooperativa = async (nombre: string) => {
          const {
            rows: [fila],
          } = await baseDatos.query<{ id: string }>(
            'INSERT INTO cooperativas (nombre) VALUES ($1) RETURNING id::text',
            [nombre],
          )
          assert.ok(fila)
          return fila.id
        }
        const prepararUsuario = async (
          correo: string,
          cooperativaId: string | null = null,
        ) => {
          const {
            rows: [fila],
          } = await baseDatos.query<{ id: string }>(
            'INSERT INTO usuarios (correo, contrasena_hash, rol, cooperativa_id) VALUES ($1,$2,$3,$4) RETURNING id::text',
            [
              correo,
              'cuenta de prueba',
              cooperativaId === null ? 'comprador' : 'cooperativa',
              cooperativaId,
            ],
          )
          assert.ok(fila)
          return {
            id: fila.id,
            cookie: 'feria_sesion=' + (await crearSesion(fila.id, undefined)),
          }
        }
        const prepararProducto = async (
          cooperativaId: string,
          stock: number | null,
          precio = '10.01',
        ) => {
          const {
            rows: [fila],
          } = await baseDatos.query<{ id: string }>(
            'INSERT INTO productos (cooperativa_id,nombre,precio_lista_actual,stock) VALUES ($1,$2,$3,$4) RETURNING id::text',
            [cooperativaId, 'Quinoa ficticia', precio, stock],
          )
          assert.ok(fila)
          return fila.id
        }
        const grupo = (
          cooperativaId: string,
          productoId: string,
          cantidad: number,
        ) => ({ cooperativaId, productos: [{ productoId, cantidad }] })
        const comprador = await prepararUsuario('comprador@example.com')
        const ajeno = await prepararUsuario('ajeno@example.com')
        const cooperativaId = await crearCooperativa('Cooperativa propia')
        const otraId = await crearCooperativa('Cooperativa ajena')
        const administradorPropio = await prepararUsuario(
          'propia@example.com',
          cooperativaId,
        )
        const administradorAjeno = await prepararUsuario(
          'otra@example.com',
          otraId,
        )
        const enviar = (
          cooperativas: {
            cooperativaId: string
            productos: { productoId: string; cantidad: number }[]
          }[],
        ) =>
          agente
            .post('/api/pedidos')
            .set('Origin', origen)
            .set('Cookie', comprador.cookie)
            .send({ cooperativas })
        const ver = (id: string, cookie = comprador.cookie) =>
          agente.get('/api/pedidos/' + id).set('Cookie', cookie)
        const confirmar = (id: string, cookie = comprador.cookie) =>
          agente
            .post('/api/pedidos/' + id + '/confirmacion')
            .set('Origin', origen)
            .set('Cookie', cookie)

        function leerId(cuerpo: unknown): string {
          assert.ok(
            cuerpo &&
              typeof cuerpo === 'object' &&
              'pedidos' in cuerpo &&
              Array.isArray(cuerpo.pedidos),
          )
          const primer: unknown = cuerpo.pedidos[0]
          assert.ok(
            primer &&
              typeof primer === 'object' &&
              'id' in primer &&
              typeof primer.id === 'string',
          )
          return primer.id
        }

        await contexto.test(
          'POST conserva los pedidos válidos y no reserva inventario al crear',
          async () => {
            const productoId = await prepararProducto(cooperativaId, 1)
            const bueno = grupo(cooperativaId, productoId, 3)
            const malo = grupo(otraId, '9223372036854775807', 1)
            await enviar([bueno, bueno]).expect(422, {
              error: 'Cooperativa repetida en la solicitud',
            })
            await enviar([malo]).expect(404, {
              error: 'No se pudo crear ningún pedido',
              fallidos: [
                {
                  cooperativaId: otraId,
                  codigoHttp: 404,
                  error: 'El producto no existe. Revisá los ítems del pedido.',
                },
              ],
            })
            const creado = await enviar([bueno, malo]).expect(201)
            const id = leerId(creado.body)
            assert.deepEqual(creado.body.fallidos, [
              {
                cooperativaId: otraId,
                codigoHttp: 404,
                error: 'El producto no existe. Revisá los ítems del pedido.',
              },
            ])
            assert.equal(
              creado.body.pedidos[0].estado,
              'pendiente_confirmacion',
            )
            assert.equal(creado.body.pedidos[0].total, '30.03')
            assert.deepEqual(creado.body.pedidos[0].lineas, [
              {
                productoId,
                cantidad: 3,
                precioListaUnitario: '10.01',
                descuentoAplicado: '0',
                precioUnitarioFinal: '10.01',
              },
            ])
            const stock = await baseDatos.query(
              'SELECT stock FROM productos WHERE id = $1',
              [productoId],
            )
            assert.deepEqual(stock.rows, [{ stock: 1 }])
            await confirmar(id).expect(409, { error: 'Stock insuficiente' })
          },
        )

        await contexto.test(
          'GET mantiene precios históricos y limita la consulta al titular o la cooperativa',
          async () => {
            const productoId = await prepararProducto(cooperativaId, 2)
            const id = leerId(
              (await enviar([grupo(cooperativaId, productoId, 2)]).expect(201))
                .body,
            )
            await baseDatos.query(
              'UPDATE productos SET precio_lista_actual = $1 WHERE id = $2',
              ['99.99', productoId],
            )
            const propio = await ver(id).expect(200)
            assert.equal(propio.body.total, '20.02')
            await ver(id, administradorPropio.cookie).expect(200, propio.body)
            await ver(id, administradorAjeno.cookie).expect(404, {
              error: 'Pedido no encontrado',
            })
            await ver(id, ajeno.cookie).expect(404, {
              error: 'Pedido no encontrado',
            })
            await ver('01').expect(400, {
              error: 'Identificador de pedido inválido',
            })
            await agente
              .get('/api/pedidos/' + id)
              .expect(401, { error: 'Autenticación requerida' })
          },
        )

        await contexto.test(
          'confirmar revierte fallos y descuenta una sola vez con confirmaciones concurrentes',
          async () => {
            const p1 = await prepararProducto(cooperativaId, 3)
            const p2 = await prepararProducto(cooperativaId, 2)
            const entrada = [
              {
                cooperativaId,
                productos: [
                  { productoId: p1, cantidad: 3 },
                  { productoId: p2, cantidad: 2 },
                ],
              },
            ]
            const id = leerId((await enviar(entrada).expect(201)).body)
            await confirmar(id, administradorPropio.cookie).expect(403, {
              error: 'No tenés permiso para confirmar el pedido',
            })
            await confirmar(id, ajeno.cookie).expect(404, {
              error: 'Pedido no encontrado',
            })
            await baseDatos.query(
              'UPDATE productos SET stock = NULL WHERE id = $1',
              [p2],
            )
            await confirmar(id).expect(409, { error: 'Stock no informado' })
            assert.equal(
              (await ver(id).expect(200)).body.estado,
              'pendiente_confirmacion',
            )
            const consultarStock = () =>
              baseDatos.query(
                'SELECT stock FROM productos WHERE id = ANY($1::bigint[]) ORDER BY id',
                [[p1, p2]],
              )
            assert.deepEqual((await consultarStock()).rows, [
              { stock: 3 },
              { stock: null },
            ])
            await baseDatos.query(
              'UPDATE productos SET stock = 2 WHERE id = $1',
              [p2],
            )
            await Promise.all([
              confirmar(id).expect(200, { id, estado: 'confirmado' }),
              confirmar(id).expect(200, { id, estado: 'confirmado' }),
            ])
            assert.deepEqual((await consultarStock()).rows, [
              { stock: 0 },
              { stock: 0 },
            ])
            assert.equal((await ver(id).expect(200)).body.estado, 'confirmado')

            const compartido = await prepararProducto(cooperativaId, 1)
            const grupoCompartido = [grupo(cooperativaId, compartido, 1)]
            const primero = leerId(
              (await enviar(grupoCompartido).expect(201)).body,
            )
            const segundo = leerId(
              (await enviar(grupoCompartido).expect(201)).body,
            )
            const resultados = await Promise.all([
              confirmar(primero),
              confirmar(segundo),
            ])
            assert.deepEqual(
              resultados.map(({ status }) => status).sort(),
              [200, 409],
            )
            const rechazado = resultados.find(({ status }) => status === 409)
            assert.deepEqual(rechazado?.body, { error: 'Stock insuficiente' })
            const pendiente = resultados[0]?.status === 409 ? primero : segundo
            assert.equal(
              (await ver(pendiente).expect(200)).body.estado,
              'pendiente_confirmacion',
            )
            assert.deepEqual(
              (
                await baseDatos.query(
                  'SELECT stock FROM productos WHERE id = $1',
                  [compartido],
                )
              ).rows,
              [{ stock: 0 }],
            )
          },
        )
        await contexto.test(
          'PATCH solo permite a la cooperativa titular preparar y entregar una vez',
          async () => {
            const productoId = await prepararProducto(cooperativaId, 4)
            const id = leerId(
              (await enviar([grupo(cooperativaId, productoId, 2)]).expect(201))
                .body,
            )
            const avanzar = (
              estado: string,
              cookie = administradorPropio.cookie,
            ) =>
              agente
                .patch('/api/pedidos/' + id + '/estado')
                .set('Origin', origen)
                .set('Cookie', cookie)
                .send({ estado })
            const conflicto = { error: 'Transición de estado no permitida' }
            await avanzar('preparado').expect(409, conflicto)
            await confirmar(id).expect(200, { id, estado: 'confirmado' })
            const historico = (await ver(id).expect(200)).body

            await avanzar('preparado', administradorAjeno.cookie).expect(404, {
              error: 'Pedido no encontrado',
            })
            await avanzar('preparado', comprador.cookie).expect(403, {
              error: 'No tenés permiso para cambiar el estado del pedido',
            })
            await avanzar('entregado').expect(409, conflicto)
            await ver(id).expect(200, historico)
            await avanzar('preparado').expect(200, { id, estado: 'preparado' })
            await avanzar('preparado').expect(200, { id, estado: 'preparado' })

            const fechaEntrega = async () => {
              const { rows } = await baseDatos.query<{
                entregado_en: string | null
              }>('SELECT entregado_en::text FROM pedidos WHERE id = $1', [id])
              return rows[0]?.entregado_en
            }
            assert.equal(await fechaEntrega(), null)
            await avanzar('entregado').expect(200, { id, estado: 'entregado' })
            const registrada = await fechaEntrega()
            assert.ok(registrada)
            await avanzar('entregado').expect(200, { id, estado: 'entregado' })
            await avanzar('preparado').expect(409, conflicto)
            assert.equal(await fechaEntrega(), registrada)
            await ver(id).expect(200, { ...historico, estado: 'entregado' })
            const { rows } = await baseDatos.query(
              'SELECT stock FROM productos WHERE id = $1',
              [productoId],
            )
            assert.deepEqual(rows, [{ stock: 2 }])
          },
        )
        await contexto.test(
          'GET /ventas agrupa entregas por producto y mes local de la cooperativa titular',
          async () => {
            const idCooperativa = await crearCooperativa(
              'Cooperativa de ventas',
            )
            const administrador = await prepararUsuario(
              'ventas@example.com',
              idCooperativa,
            )
            const quinoa = await prepararProducto(idCooperativa, 10)
            const miel = await prepararProducto(idCooperativa, 10)
            const ajeno = await prepararProducto(otraId, 50)
            await baseDatos.query(
              'UPDATE productos SET nombre = $1, activo = false WHERE id = $2',
              ['Miel ficticia', miel],
            )

            const registrarPedido = async (
              cooperativaId: string,
              productoId: string,
              cantidad: number,
              entrega: string | null,
            ) => {
              const {
                rows: [pedido],
              } = await baseDatos.query<{ id: string }>(
                `INSERT INTO pedidos (usuario_id, cooperativa_id, creado_en, estado, entregado_en)
                 VALUES ($1, $2, $3, $4, $5) RETURNING id::text`,
                [
                  comprador.id,
                  cooperativaId,
                  '2026-01-05T00:00:00Z',
                  entrega === null ? 'preparado' : 'entregado',
                  entrega,
                ],
              )
              assert.ok(pedido)
              await baseDatos.query(
                `INSERT INTO detalle_pedidos
                 (pedido_id, cooperativa_id, producto_id, cantidad, precio_lista_unitario, precio_unitario_final)
                 VALUES ($1, $2, $3, $4, 1, 1)`,
                [pedido.id, cooperativaId, productoId, cantidad],
              )
            }

            await registrarPedido(
              idCooperativa,
              quinoa,
              8,
              '2026-02-01T02:59:59Z',
            )
            await registrarPedido(
              idCooperativa,
              quinoa,
              2,
              '2026-02-01T03:00:00Z',
            )
            await registrarPedido(
              idCooperativa,
              quinoa,
              3,
              '2026-03-01T02:59:59Z',
            )
            await registrarPedido(
              idCooperativa,
              quinoa,
              1,
              '2026-03-01T03:00:00Z',
            )
            await registrarPedido(
              idCooperativa,
              miel,
              2,
              '2026-02-15T12:00:00Z',
            )
            await registrarPedido(otraId, ajeno, 50, '2026-02-15T12:00:00Z')
            await registrarPedido(idCooperativa, quinoa, 80, null)
            await registrarPedido(
              idCooperativa,
              quinoa,
              9,
              '2026-04-01T03:00:00Z',
            )

            const consultar = (hasta: string) =>
              agente
                .get('/api/ventas')
                .query({ desde: '2026-02', hasta })
                .set('Cookie', administrador.cookie)
            const febrero = [
              {
                mes: '2026-02',
                productoId: quinoa,
                nombre: 'Quinoa ficticia',
                unidadesVendidas: 5,
              },
              {
                mes: '2026-02',
                productoId: miel,
                nombre: 'Miel ficticia',
                unidadesVendidas: 2,
              },
            ]
            await consultar('2026-02').expect(200, { ventas: febrero })
            await consultar('2026-03').expect(200, {
              ventas: [
                ...febrero,
                {
                  mes: '2026-03',
                  productoId: quinoa,
                  nombre: 'Quinoa ficticia',
                  unidadesVendidas: 1,
                },
              ],
            })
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
