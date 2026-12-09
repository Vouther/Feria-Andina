import pg from 'pg'

const configuracionConexion = process.env.DATABASE_URL
  ? { connectionString: process.env.DATABASE_URL }
  : {
      host: '127.0.0.1',
      port: 5433,
      user: 'feria',
      database: 'feria_andina',
      password: process.env.FERIA_DB_PASSWORD,
    }

export const baseDatos = new pg.Pool({
  ...configuracionConexion,
  connectionTimeoutMillis: 2000,
  query_timeout: 2000,
})

baseDatos.on('error', (error) => {
  console.error('Error en una conexión inactiva de PostgreSQL:', error.message)
})
