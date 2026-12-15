import type { PoolClient } from 'pg'
import { baseDatos } from '../../infraestructura/base-datos.ts'
import type { UsuarioAutenticado } from '../autenticacion/sesiones.ts'
import { cantidadValida } from './carrito.ts'
import type { GrupoCarrito } from './carrito.ts'

type EstadoPedido =
  | 'pendiente_confirmacion'
  | 'confirmado'
  | 'preparado'
  | 'entregado'
  | 'rechazado'

interface Pedido {
  id: string
  usuarioId: string
  cooperativaId: string
  creadoEn: Date
  estado: EstadoPedido
  moneda: 'ARS'
  total: string
  lineas: {
    productoId: string
    cantidad: number
    precioListaUnitario: string
    descuentoAplicado: string
    precioUnitarioFinal: string
  }[]
}

interface GrupoFallido {
  cooperativaId: string
  codigoHttp: 404 | 422 | 503
  error: string
}

interface ProductoCarrito {
  id: string
  cooperativa_id: string
  precio: string
  stock: number | null
}

class OperacionIndeterminada extends Error {}

async function enTransaccion<T>(
  operacion: (cliente: PoolClient) => Promise<T>,
): Promise<T> {
  const cliente = await baseDatos.connect()
  let iniciada = false
  let confirmando = false
  let descartarConexion = false
  try {
    await cliente.query('BEGIN')
    iniciada = true
    const resultado = await operacion(cliente)
    confirmando = true
    await cliente.query('COMMIT')
    return resultado
  } catch (error) {
    if (iniciada) {
      try {
        await cliente.query('ROLLBACK')
      } catch {
        descartarConexion = true
      }
    }
    if (confirmando) throw new OperacionIndeterminada()
    throw error
  } finally {
    cliente.release(descartarConexion)
  }
}

const alcance =
  "p.id = $1 AND (($2 = 'comprador' AND p.usuario_id = $3)" +
  " OR ($2 = 'cooperativa' AND p.cooperativa_id = $4))"

function parametrosAlcance(id: string, usuario: UsuarioAutenticado) {
  return [id, usuario.rol, usuario.usuarioId, usuario.cooperativaId]
}

async function bloquearPedido(
  cliente: PoolClient,
  id: string,
  usuario: UsuarioAutenticado,
) {
  const { rows } = await cliente.query<{ id: string; estado: EstadoPedido }>(
    'SELECT p.id::text, p.estado FROM pedidos AS p WHERE ' +
      alcance +
      ' FOR NO KEY UPDATE',
    parametrosAlcance(id, usuario),
  )
  return rows[0]
}

export async function consultarPedido(
  id: string,
  usuario: UsuarioAutenticado,
  consulta: PoolClient | typeof baseDatos = baseDatos,
): Promise<Pedido | undefined> {
  const { rows } = await consulta.query<Pedido>(
    `
    SELECT p.id::text AS id, p.usuario_id::text AS "usuarioId",
           p.cooperativa_id::text AS "cooperativaId", p.creado_en AS "creadoEn",
           p.estado, 'ARS' AS moneda,
           round(sum(d.cantidad * d.precio_unitario_final), 2)::text AS total,
           jsonb_agg(jsonb_build_object(
             'productoId', d.producto_id::text,
             'cantidad', d.cantidad,
             'precioListaUnitario', d.precio_lista_unitario::text,
             'descuentoAplicado', d.descuento_aplicado::text,
             'precioUnitarioFinal', d.precio_unitario_final::text
           ) ORDER BY d.producto_id) AS lineas
    FROM pedidos AS p JOIN detalle_pedidos AS d
      ON d.pedido_id = p.id AND d.cooperativa_id = p.cooperativa_id
    WHERE ` +
      alcance +
      ' GROUP BY p.id',
    parametrosAlcance(id, usuario),
  )
  return rows[0]
}

async function crearGrupo(
  grupo: GrupoCarrito,
  comprador: Extract<UsuarioAutenticado, { rol: 'comprador' }>,
): Promise<Pedido | GrupoFallido> {
  const ids = new Set<string>()
  const cantidades: number[] = []
  const fallido = (
    codigoHttp: GrupoFallido['codigoHttp'],
    error: string,
  ): GrupoFallido => ({ cooperativaId: grupo.cooperativaId, codigoHttp, error })

  for (const { productoId, cantidad } of grupo.productos) {
    if (!cantidadValida(cantidad)) return fallido(422, 'Cantidad inválida')
    if (ids.has(productoId))
      return fallido(422, 'Producto repetido en el pedido')
    ids.add(productoId)
    cantidades.push(cantidad)
  }

  try {
    return await enTransaccion(async (cliente) => {
      const { rows } = await cliente.query<ProductoCarrito>(
        'SELECT id::text, cooperativa_id::text, precio_lista_actual::text AS precio, stock' +
          ' FROM productos WHERE id = ANY($1::bigint[])',
        [[...ids]],
      )
      const catalogo = new Map(rows.map((producto) => [producto.id, producto]))
      const precios: string[] = []
      for (const id of ids) {
        const producto = catalogo.get(id)
        if (!producto)
          return fallido(
            404,
            'El producto no existe. Revisá los ítems del pedido.',
          )
        if (producto.cooperativa_id !== grupo.cooperativaId)
          return fallido(422, 'El producto no pertenece a la cooperativa')
        if (producto.stock === null)
          return fallido(
            422,
            'El producto no tiene stock informado. Revisá los ítems del pedido.',
          )
        precios.push(producto.precio)
      }
      const {
        rows: [cabecera],
      } = await cliente.query<{ id: string }>(
        'INSERT INTO pedidos (usuario_id, cooperativa_id) VALUES ($1, $2) RETURNING id::text',
        [comprador.usuarioId, grupo.cooperativaId],
      )
      if (!cabecera) throw new Error('Falta la cabecera del pedido')
      await cliente.query(
        `
        INSERT INTO detalle_pedidos (pedido_id, producto_id, cooperativa_id, cantidad,
          precio_lista_unitario, descuento_aplicado, precio_unitario_final)
        SELECT $1, x.id, $2, x.cantidad, x.precio, 0, x.precio
        FROM unnest($3::bigint[], $4::integer[], $5::numeric[]) AS x(id, cantidad, precio)`,
        [cabecera.id, grupo.cooperativaId, [...ids], cantidades, precios],
      )
      const pedido = await consultarPedido(cabecera.id, comprador, cliente)
      if (!pedido) throw new Error('Falta el detalle del pedido')
      return pedido
    })
  } catch (error) {
    if (error instanceof OperacionIndeterminada) throw error
    return fallido(503, 'Servicio no disponible')
  }
}

export async function crearPedidos(
  grupos: GrupoCarrito[],
  comprador: Extract<UsuarioAutenticado, { rol: 'comprador' }>,
) {
  const pedidos: Pedido[] = []
  const fallidos: GrupoFallido[] = []
  for (const grupo of grupos) {
    const resultado = await crearGrupo(grupo, comprador)
    if ('codigoHttp' in resultado) fallidos.push(resultado)
    else pedidos.push(resultado)
  }
  return { pedidos, fallidos }
}

type Confirmacion =
  | { id: string; estado: 'confirmado' | 'preparado' | 'entregado' }
  | { codigo: 403 | 404 | 409; error: string }

export async function confirmarPedido(
  id: string,
  usuario: UsuarioAutenticado,
): Promise<Confirmacion> {
  return enTransaccion(async (cliente) => {
    const pedido = await bloquearPedido(cliente, id, usuario)
    if (!pedido) return { codigo: 404, error: 'Pedido no encontrado' }
    if (usuario.rol !== 'comprador')
      return { codigo: 403, error: 'No tenés permiso para confirmar el pedido' }
    if (pedido.estado === 'rechazado')
      return { codigo: 409, error: 'Transición de estado no permitida' }
    if (pedido.estado !== 'pendiente_confirmacion')
      return { id: pedido.id, estado: pedido.estado }

    const { rows: lineas } = await cliente.query<{
      stock: number | null
      cantidad: number
    }>(
      `
      SELECT p.stock, d.cantidad FROM detalle_pedidos AS d JOIN productos AS p
        ON p.id = d.producto_id AND p.cooperativa_id = d.cooperativa_id
      WHERE d.pedido_id = $1 ORDER BY p.id FOR NO KEY UPDATE OF p`,
      [id],
    )
    if (!lineas.length) throw new Error('El pedido no tiene líneas')
    if (lineas.some(({ stock }) => stock === null))
      return { codigo: 409, error: 'Stock no informado' }
    if (
      lineas.some(({ stock, cantidad }) => stock !== null && stock < cantidad)
    )
      return { codigo: 409, error: 'Stock insuficiente' }

    const { rowCount } = await cliente.query(
      `
      UPDATE productos AS p SET stock = p.stock - d.cantidad FROM detalle_pedidos AS d
      WHERE d.pedido_id = $1 AND p.id = d.producto_id AND p.cooperativa_id = d.cooperativa_id
        AND p.stock >= d.cantidad`,
      [id],
    )
    if (rowCount !== lineas.length)
      throw new Error('No se pudo descontar inventario completo')
    const actualizacion = await cliente.query(
      "UPDATE pedidos SET estado = 'confirmado' WHERE id = $1 AND estado = 'pendiente_confirmacion'",
      [id],
    )
    if (actualizacion.rowCount !== 1)
      throw new Error('No se pudo actualizar el estado')
    return { id, estado: 'confirmado' }
  })
}

export type EstadoOperativo = 'preparado' | 'entregado'

const estadoAnterior: Record<EstadoOperativo, EstadoPedido> = {
  preparado: 'confirmado',
  entregado: 'preparado',
}

type ResultadoOperativo =
  | { id: string; estado: EstadoOperativo }
  | { codigo: 403 | 404 | 409; error: string }

export async function avanzarEstadoPedido(
  id: string,
  destino: EstadoOperativo,
  usuario: UsuarioAutenticado,
): Promise<ResultadoOperativo> {
  return enTransaccion(async (cliente) => {
    const pedido = await bloquearPedido(cliente, id, usuario)
    if (!pedido) return { codigo: 404, error: 'Pedido no encontrado' }
    if (usuario.rol !== 'cooperativa')
      return {
        codigo: 403,
        error: 'No tenés permiso para cambiar el estado del pedido',
      }
    if (pedido.estado === destino) return { id: pedido.id, estado: destino }
    if (pedido.estado !== estadoAnterior[destino])
      return { codigo: 409, error: 'Transición de estado no permitida' }

    const { rowCount } = await cliente.query(
      "UPDATE pedidos SET estado = $3, entregado_en = CASE WHEN $3 = 'entregado'" +
        ' THEN statement_timestamp() ELSE entregado_en END' +
        ' WHERE id = $1 AND cooperativa_id = $2 AND estado = $4',
      [id, usuario.cooperativaId, destino, pedido.estado],
    )
    if (rowCount !== 1)
      throw new Error('No se pudo avanzar el estado del pedido')
    return { id: pedido.id, estado: destino }
  })
}
