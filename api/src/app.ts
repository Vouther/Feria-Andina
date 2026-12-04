import express from 'express'
import { rutasCooperativas } from './modulos/cooperativas/rutas.ts'
import { rutasProductos } from './modulos/productos/rutas.ts'
import { rutasSalud } from './modulos/salud/rutas.ts'

export const app = express()

app.disable('x-powered-by')
app.use('/api/salud', rutasSalud)
app.use('/api', rutasCooperativas)
app.use('/api', rutasProductos)

app.use((_solicitud, respuesta) => {
  respuesta.status(404).json({ error: 'Ruta no encontrada' })
})
