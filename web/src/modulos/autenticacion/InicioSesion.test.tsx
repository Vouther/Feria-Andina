// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import { InicioSesion } from './InicioSesion'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

function enviarCredenciales() {
  fireEvent.change(screen.getByLabelText('Correo electrónico'), {
    target: { value: 'persona@example.com' },
  })
  fireEvent.change(screen.getByLabelText('Contraseña'), {
    target: { value: 'credencial-ficticia' },
  })
  fireEvent.click(screen.getByRole('button', { name: 'Ingresar' }))
}

test.each(['comprador', 'cooperativa'])(
  'muestra el rol autenticado como %s',
  async (rol) => {
    const solicitar = vi
      .fn<typeof fetch>()
      .mockResolvedValue(Response.json({ rol }))
    vi.stubGlobal('fetch', solicitar)
    render(<InicioSesion />)
    enviarCredenciales()
    expect((await screen.findByRole('status')).textContent).toBe(
      'Sesión iniciada como ' + rol + '.',
    )
    expect(solicitar).toHaveBeenCalledWith('/api/auth/login', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        correo: 'persona@example.com',
        contrasena: 'credencial-ficticia',
      }),
    })
  },
)

test('permite reintentar cuando la API rechaza las credenciales', async () => {
  vi.stubGlobal(
    'fetch',
    vi
      .fn<typeof fetch>()
      .mockResolvedValue(
        Response.json({ error: 'Credenciales inválidas' }, { status: 401 }),
      ),
  )
  render(<InicioSesion />)
  enviarCredenciales()
  expect((await screen.findByRole('alert')).textContent).toBe(
    'Credenciales inválidas',
  )
  expect(screen.getByRole('button', { name: 'Ingresar' })).toBeDefined()
})

test.each([
  ['un error sin mensaje', () => Response.json({}, { status: 503 })],
  [
    'una respuesta con rol desconocido',
    () => Response.json({ rol: 'desconocido' }),
  ],
] as const)(
  'muestra un mensaje genérico ante %s',
  async (_escenario, responder) => {
    vi.stubGlobal('fetch', vi.fn<typeof fetch>().mockResolvedValue(responder()))
    render(<InicioSesion />)
    enviarCredenciales()
    expect((await screen.findByRole('alert')).textContent).toBe(
      'No se pudo iniciar sesión. Volvé a intentar.',
    )
    expect(screen.queryByRole('status')).toBeNull()
  },
)
