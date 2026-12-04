import { Router } from 'express'
import { baseDatos } from '../../infraestructura/base-datos.ts'

export const rutasSalud = Router()

rutasSalud.get('/', async (_solicitud, respuesta) => {
  respuesta.set('Cache-Control', 'no-store')

  try {
    await baseDatos.query('SELECT 1')
    respuesta.json({ estado: 'disponible' })
  } catch {
    respuesta.status(503).json({ estado: 'base_de_datos_no_disponible' })
  }
})
