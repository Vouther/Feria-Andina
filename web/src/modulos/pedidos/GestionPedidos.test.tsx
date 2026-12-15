// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import { GestionPedidos } from './GestionPedidos'

const recibido = {
  id: '42',
  estado: 'confirmado',
  cooperativaId: '7',
  total: '20.02',
}

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

function consultar(id = '42') {
  fireEvent.change(screen.getByLabelText('Número de pedido'), {
    target: { value: id },
  })
  fireEvent.click(screen.getByRole('button', { name: 'Consultar pedido' }))
}

test('consulta por número, muestra Recibido y permite preparar y entregar en orden', async () => {
  const solicitar = vi
    .fn<typeof fetch>()
    .mockResolvedValueOnce(Response.json(recibido))
    .mockResolvedValueOnce(Response.json({ id: '42', estado: 'preparado' }))
    .mockResolvedValueOnce(Response.json({ id: '42', estado: 'entregado' }))
  vi.stubGlobal('fetch', solicitar)
  render(<GestionPedidos />)
  consultar()
  expect(await screen.findByText('Estado: Recibido')).toBeDefined()
  expect(
    screen.queryByRole('button', { name: 'Marcar como entregado' }),
  ).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: 'Marcar como preparado' }))
  expect(await screen.findByText('Estado: Preparado')).toBeDefined()
  fireEvent.click(screen.getByRole('button', { name: 'Marcar como entregado' }))
  expect(await screen.findByText('Estado: Entregado')).toBeDefined()
  expect(screen.queryByRole('button', { name: /Marcar como/ })).toBeNull()
  expect(solicitar.mock.calls[0]?.[0]).toBe('/api/pedidos/42')
  for (const [indice, estado] of ['preparado', 'entregado'].entries()) {
    expect(solicitar.mock.calls[indice + 1]?.[0]).toBe('/api/pedidos/42/estado')
    expect(solicitar.mock.calls[indice + 1]?.[1]).toMatchObject({
      method: 'PATCH',
      credentials: 'same-origin',
      body: JSON.stringify({ estado }),
    })
  }
})

test('una consulta fuera de alcance retira las acciones del pedido anterior', async () => {
  const solicitar = vi
    .fn<typeof fetch>()
    .mockResolvedValueOnce(Response.json(recibido))
    .mockResolvedValueOnce(
      Response.json({ error: 'Pedido no encontrado' }, { status: 404 }),
    )
  vi.stubGlobal('fetch', solicitar)
  render(<GestionPedidos />)
  consultar()
  expect(
    await screen.findByRole('button', { name: 'Marcar como preparado' }),
  ).toBeDefined()
  consultar('81')
  expect((await screen.findByRole('alert')).textContent).toBe(
    'Pedido no encontrado',
  )
  expect(screen.queryByRole('heading', { name: 'Pedido 42' })).toBeNull()
  expect(screen.queryByRole('button', { name: /Marcar como/ })).toBeNull()
  expect(solicitar.mock.calls[1]?.[0]).toBe('/api/pedidos/81')
})

test('muestra el 409 del servidor y conserva el estado consultado', async () => {
  const solicitar = vi
    .fn<typeof fetch>()
    .mockResolvedValueOnce(Response.json(recibido))
    .mockResolvedValueOnce(
      Response.json(
        { error: 'Transición de estado no permitida' },
        { status: 409 },
      ),
    )
  vi.stubGlobal('fetch', solicitar)
  render(<GestionPedidos />)
  consultar()
  fireEvent.click(
    await screen.findByRole('button', { name: 'Marcar como preparado' }),
  )
  expect((await screen.findByRole('alert')).textContent).toBe(
    'Transición de estado no permitida',
  )
  expect(screen.getByText('Estado: Recibido')).toBeDefined()
})

test('un pedido fuera de alcance no muestra opciones de avance', async () => {
  vi.stubGlobal(
    'fetch',
    vi
      .fn<typeof fetch>()
      .mockResolvedValue(
        Response.json({ error: 'Pedido no encontrado' }, { status: 404 }),
      ),
  )
  render(<GestionPedidos />)
  consultar()
  expect((await screen.findByRole('alert')).textContent).toBe(
    'Pedido no encontrado',
  )
  expect(screen.queryByRole('button', { name: /Marcar como/ })).toBeNull()
})
