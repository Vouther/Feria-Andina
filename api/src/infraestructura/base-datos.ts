import pg from 'pg'

export const baseDatos = new pg.Pool({
  connectionString:
    process.env.DATABASE_URL ??
    'postgresql://feria:feria_local@127.0.0.1:5433/feria_andina',
  connectionTimeoutMillis: 2000,
  query_timeout: 2000,
})

baseDatos.on('error', (error) => {
  console.error('Error en una conexión inactiva de PostgreSQL:', error.message)
})
