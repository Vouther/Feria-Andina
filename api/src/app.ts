import express from 'express'
import { rutasAutenticacion } from './modulos/autenticacion/rutas.ts'
import { rutasCooperativas } from './modulos/cooperativas/rutas.ts'
import { rutasPedidos } from './modulos/pedidos/rutas.ts'
import { rutasProductos } from './modulos/productos/rutas.ts'
import { rutasSalud } from './modulos/salud/rutas.ts'
import { rutasVentas } from './modulos/ventas/rutas.ts'

export const app = express()

app.disable('x-powered-by')
app.use('/api/auth', rutasAutenticacion)
app.use('/api/pedidos', rutasPedidos)
app.use('/api/salud', rutasSalud)
app.use('/api/ventas', rutasVentas)
app.use('/api', rutasCooperativas)
app.use('/api', rutasProductos)

app.use((_solicitud, respuesta) => {
  respuesta.status(404).json({ error: 'Ruta no encontrada' })
})
