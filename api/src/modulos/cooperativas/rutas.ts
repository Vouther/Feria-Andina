import { Router } from 'express'
import { baseDatos } from '../../infraestructura/base-datos.ts'

interface CooperativaListado {
  id: string
  nombre: string
  activa: boolean
}

export const rutasCooperativas = Router()

rutasCooperativas.get('/cooperativas', async (_solicitud, respuesta) => {
  try {
    const { rows: cooperativas } = await baseDatos.query<CooperativaListado>(
      `SELECT id::text AS id, nombre, activa
       FROM cooperativas
       ORDER BY cooperativas.id`,
    )
    respuesta.json({ cooperativas })
  } catch (error) {
    console.error('Error al consultar las cooperativas:', error)
    respuesta
      .status(503)
      .json({ error: 'No se pudieron consultar las cooperativas' })
  }
})
