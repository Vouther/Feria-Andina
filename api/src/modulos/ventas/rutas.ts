import { Router } from 'express'
import { baseDatos } from '../../infraestructura/base-datos.ts'
import { resolverSesion } from '../autenticacion/sesiones.ts'
import { esMes } from './validaciones.ts'

interface VentaConsultada {
  mes: string
  productoId: string
  nombre: string
  unidadesVendidas: string
}

const consultaVentas = `
  SELECT to_char(p.entregado_en AT TIME ZONE 'America/Argentina/Buenos_Aires', 'YYYY-MM') AS mes,
         d.producto_id::text AS "productoId",
         pr.nombre,
         sum(d.cantidad) AS "unidadesVendidas"
  FROM pedidos AS p
  JOIN detalle_pedidos AS d ON d.pedido_id = p.id AND d.cooperativa_id = p.cooperativa_id
  JOIN productos AS pr ON pr.id = d.producto_id AND pr.cooperativa_id = d.cooperativa_id
  WHERE p.cooperativa_id = $1 AND p.estado = 'entregado'
    AND p.entregado_en >= (($2::text || '-01')::date::timestamp
                           AT TIME ZONE 'America/Argentina/Buenos_Aires')
    AND p.entregado_en < ((($3::text || '-01')::date + INTERVAL '1 month')
                          AT TIME ZONE 'America/Argentina/Buenos_Aires')
  GROUP BY mes, d.producto_id, pr.nombre
  ORDER BY mes, "unidadesVendidas" DESC, d.producto_id`

export const rutasVentas = Router()

rutasVentas.get('/', async (solicitud, respuesta) => {
  respuesta.set('Cache-Control', 'no-store')
  try {
    const usuario = await resolverSesion(solicitud.get('Cookie'))
    if (!usuario) {
      respuesta.status(401).json({ error: 'Autenticación requerida' })
      return
    }
    if (usuario.rol !== 'cooperativa') {
      respuesta
        .status(403)
        .json({ error: 'No tenés permiso para consultar las ventas' })
      return
    }
    const { desde, hasta } = solicitud.query
    if (!esMes(desde) || !esMes(hasta) || desde > hasta) {
      respuesta.status(400).json({ error: 'Período inválido' })
      return
    }

    const { rows } = await baseDatos.query<VentaConsultada>(consultaVentas, [
      usuario.cooperativaId,
      desde,
      hasta,
    ])
    const ventas = rows.map(({ unidadesVendidas, ...venta }) => {
      const unidades = Number(unidadesVendidas)
      if (!Number.isSafeInteger(unidades) || unidades < 1)
        throw new Error('Total de unidades fuera de rango')
      return { ...venta, unidadesVendidas: unidades }
    })
    respuesta.json({ ventas })
  } catch {
    console.error('Error al consultar ventas')
    respuesta.status(503).json({ error: 'Servicio no disponible' })
  }
})
