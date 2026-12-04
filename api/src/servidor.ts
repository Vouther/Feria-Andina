import { app } from './app.ts'
import { baseDatos } from './infraestructura/base-datos.ts'

const puerto = Number(process.env.PORT ?? 3000)

if (!Number.isInteger(puerto) || puerto < 1 || puerto > 65535) {
  throw new Error('PORT debe ser un entero entre 1 y 65535')
}

const host = process.env.HOST ?? '127.0.0.1'
const servidor = app.listen(puerto, host, () => {
  console.info(`API disponible en http://${host}:${puerto}`)
})

const cerrarServidor = () => {
  servidor.close(() => {
    void baseDatos.end().catch((error: unknown) => {
      console.error('No se pudo cerrar la conexión a PostgreSQL:', error)
      process.exitCode = 1
    })
  })
}

process.once('SIGINT', cerrarServidor)
process.once('SIGTERM', cerrarServidor)
