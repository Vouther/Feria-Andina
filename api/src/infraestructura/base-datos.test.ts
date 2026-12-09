import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { test } from 'node:test'

test('la conexión local acepta la contraseña externa sin usar una URI versionada', () => {
  const entorno: NodeJS.ProcessEnv = {
    ...process.env,
    FERIA_DB_PASSWORD: 'credencial-ficticia-qa',
  }
  delete entorno.DATABASE_URL

  const comprobacion = spawnSync(
    process.execPath,
    [
      '--input-type=module',
      '--eval',
      `import assert from 'node:assert/strict'
       import { baseDatos } from ${JSON.stringify(new URL('./base-datos.ts', import.meta.url).href)}
       assert.ok(!baseDatos.options.connectionString, 'La conexión local no debe usar una URI fija')
       assert.ok(baseDatos.options.password === process.env.FERIA_DB_PASSWORD, 'La conexión local debe usar la contraseña del entorno')
       await baseDatos.end()`,
    ],
    { env: entorno, encoding: 'utf8', timeout: 5000 },
  )

  assert.equal(comprobacion.status, 0, comprobacion.stderr)
})
