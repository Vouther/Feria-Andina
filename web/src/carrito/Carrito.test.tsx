// @vitest-environment jsdom

import { configureStore } from '@reduxjs/toolkit'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { Provider } from 'react-redux'
import { afterEach, expect, test, vi } from 'vitest'
import { Carrito } from './Carrito'
import {
  agregarProducto,
  carritoReducer,
  retirarCantidadesEnviadas,
} from './carritoSlice'

const quinoa = {
  cooperativaId: '7',
  cooperativaNombre: 'Quebrada',
  producto: { id: '21', nombre: 'Quinoa', precio: '10.01', stock: 2 },
}

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

test('conserva el grupo fallido y permite reintentar una confirmación rechazada por stock', async () => {
  const almacen = configureStore({ reducer: { carrito: carritoReducer } })
  almacen.dispatch(agregarProducto(quinoa))
  almacen.dispatch(
    agregarProducto({
      cooperativaId: '8',
      cooperativaNombre: 'Valle',
      producto: { id: '22', nombre: 'Maíz', precio: '5.00', stock: 1 },
    }),
  )
  const solicitar = vi
    .fn<typeof fetch>()
    .mockResolvedValueOnce(
      Response.json(
        {
          pedidos: [
            {
              id: '42',
              cooperativaId: '7',
              estado: 'pendiente_confirmacion',
              total: '20.02',
            },
          ],
          fallidos: [
            {
              cooperativaId: '8',
              codigoHttp: 404,
              error: 'Producto no disponible',
            },
          ],
        },
        { status: 201 },
      ),
    )
    .mockResolvedValueOnce(
      Response.json({ error: 'Stock insuficiente' }, { status: 409 }),
    )
    .mockResolvedValueOnce(Response.json({ id: '42', estado: 'confirmado' }))
  vi.stubGlobal('fetch', solicitar)
  render(
    <Provider store={almacen}>
      <Carrito />
    </Provider>,
  )
  fireEvent.change(screen.getByLabelText('Cantidad de Quinoa'), {
    target: { value: '2' },
  })
  fireEvent.click(screen.getByRole('button', { name: 'Crear pedidos' }))
  const confirmar = await screen.findByRole('button', {
    name: 'Confirmar pedido 42',
  })
  expect(solicitar.mock.calls[0]?.[0]).toBe('/api/pedidos')
  expect(solicitar.mock.calls[0]?.[1]?.body).toBe(
    JSON.stringify({
      cooperativas: [
        { cooperativaId: '7', productos: [{ productoId: '21', cantidad: 2 }] },
        { cooperativaId: '8', productos: [{ productoId: '22', cantidad: 1 }] },
      ],
    }),
  )
  expect(screen.queryByLabelText('Cantidad de Quinoa')).toBeNull()
  expect(screen.getByLabelText('Cantidad de Maíz')).toBeDefined()
  expect((await screen.findByRole('alert')).textContent).toContain('Valle')

  fireEvent.click(confirmar)
  expect((await screen.findByRole('alert')).textContent).toContain(
    'Stock insuficiente',
  )
  fireEvent.click(screen.getByRole('button', { name: 'Confirmar pedido 42' }))
  expect(
    await screen.findByText('Pedido actualizado. Confirmado.'),
  ).toBeDefined()
  expect(
    screen.queryByRole('button', { name: 'Confirmar pedido 42' }),
  ).toBeNull()
  expect(solicitar.mock.calls[1]?.[0]).toBe('/api/pedidos/42/confirmacion')
})

test('preserva las unidades agregadas después de enviar el carrito', () => {
  const primero = carritoReducer([], agregarProducto(quinoa))
  const despues = carritoReducer(primero, agregarProducto(quinoa))
  const resultado = carritoReducer(
    despues,
    retirarCantidadesEnviadas([{ productoId: '21', cantidad: 1 }]),
  )
  expect(resultado).toEqual([{ ...quinoa, cantidad: 1 }])
})

test('recupera un pedido pendiente por su número', async () => {
  const almacen = configureStore({ reducer: { carrito: carritoReducer } })
  const solicitar = vi.fn<typeof fetch>().mockResolvedValue(
    Response.json({
      id: '42',
      estado: 'pendiente_confirmacion',
      cooperativaId: '7',
      total: '20.02',
    }),
  )
  vi.stubGlobal('fetch', solicitar)
  render(
    <Provider store={almacen}>
      <Carrito />
    </Provider>,
  )
  fireEvent.change(screen.getByLabelText('Número de pedido'), {
    target: { value: '42' },
  })
  fireEvent.click(screen.getByRole('button', { name: 'Consultar pedido' }))
  expect(
    await screen.findByRole('button', { name: 'Confirmar pedido 42' }),
  ).toBeDefined()
  expect(solicitar).toHaveBeenCalledWith('/api/pedidos/42', {
    credentials: 'same-origin',
  })
})

test('si no se crea ningún pedido, conserva el carrito y muestra el error del grupo', async () => {
  const almacen = configureStore({ reducer: { carrito: carritoReducer } })
  almacen.dispatch(agregarProducto(quinoa))
  vi.stubGlobal(
    'fetch',
    vi.fn<typeof fetch>().mockResolvedValue(
      Response.json(
        {
          error: 'No se pudo crear ningún pedido',
          fallidos: [
            {
              cooperativaId: '7',
              codigoHttp: 404,
              error: 'El producto no existe.',
            },
          ],
        },
        { status: 404 },
      ),
    ),
  )
  render(
    <Provider store={almacen}>
      <Carrito />
    </Provider>,
  )
  fireEvent.click(screen.getByRole('button', { name: 'Crear pedidos' }))

  expect((await screen.findByRole('alert')).textContent).toContain(
    'Quebrada. El producto no existe.',
  )
  expect(screen.getByLabelText('Cantidad de Quinoa')).toHaveProperty(
    'value',
    '1',
  )
  expect(screen.queryByRole('button', { name: /Confirmar pedido/ })).toBeNull()
})

test('muestra un error de recuperación si la consulta falla sin JSON', async () => {
  const almacen = configureStore({ reducer: { carrito: carritoReducer } })
  vi.stubGlobal(
    'fetch',
    vi
      .fn<typeof fetch>()
      .mockResolvedValue(new Response('Falla temporal', { status: 503 })),
  )
  render(
    <Provider store={almacen}>
      <Carrito />
    </Provider>,
  )
  fireEvent.change(screen.getByLabelText('Número de pedido'), {
    target: { value: '42' },
  })
  fireEvent.click(screen.getByRole('button', { name: 'Consultar pedido' }))

  expect((await screen.findByRole('alert')).textContent).toBe(
    'No se pudo procesar el pedido. Volvé a intentar.',
  )
  expect(
    screen.getByRole('button', { name: 'Consultar pedido' }),
  ).toHaveProperty('disabled', false)
})
