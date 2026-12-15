// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { Provider } from 'react-redux'
import { afterEach, expect, test, vi } from 'vitest'
import { almacen } from './almacen'
import { App } from './App'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

test('un comprador puede agregar un producto desde el catálogo a su carrito', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn<typeof fetch>().mockImplementation(async (url) => {
      if (url === '/api/auth/login')
        return Response.json({
          usuarioId: '41',
          rol: 'comprador',
          cooperativaId: null,
        })
      if (url === '/api/cooperativas')
        return Response.json({
          cooperativas: [{ id: '7', nombre: 'Quebrada', activa: true }],
        })
      return Response.json({
        productos: [{ id: '21', nombre: 'Quinoa', precio: '10.01', stock: 2 }],
      })
    }),
  )
  render(
    <Provider store={almacen}>
      <App />
    </Provider>,
  )
  await screen.findByRole('heading', { name: 'Quinoa' })
  expect(
    screen.queryByRole('button', { name: 'Agregar Quinoa al carrito' }),
  ).toBeNull()
  fireEvent.change(screen.getByLabelText('Correo electrónico'), {
    target: { value: 'comprador@example.com' },
  })
  fireEvent.change(screen.getByLabelText('Contraseña'), {
    target: { value: 'contraseña ficticia' },
  })
  fireEvent.click(screen.getByRole('button', { name: 'Ingresar' }))
  fireEvent.click(
    await screen.findByRole('button', { name: 'Agregar Quinoa al carrito' }),
  )
  expect(screen.getByLabelText('Cantidad de Quinoa')).toHaveProperty(
    'value',
    '1',
  )
  expect(
    screen.getByRole('link', { name: 'Carrito (1)' }).getAttribute('href'),
  ).toBe('#carrito')
  expect(
    screen.queryByRole('heading', { name: 'Gestionar pedidos' }),
  ).toBeNull()
})

test('muestra la gestión solo en el catálogo de la cooperativa autenticada', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn<typeof fetch>().mockImplementation(async (url) => {
      if (url === '/api/auth/login')
        return Response.json({
          usuarioId: '41',
          rol: 'cooperativa',
          cooperativaId: '2',
        })
      if (url === '/api/cooperativas')
        return Response.json({
          cooperativas: [
            { id: '1', nombre: 'Quebrada del Sol', activa: true },
            { id: '2', nombre: 'Valle Alto', activa: true },
          ],
        })
      return Response.json({ productos: [] })
    }),
  )
  render(
    <Provider store={almacen}>
      <App />
    </Provider>,
  )
  const selector = await screen.findByRole('combobox', {
    name: 'Elegí una cooperativa',
  })
  expect(
    screen.queryByRole('heading', { name: 'Gestionar productos' }),
  ).toBeNull()
  fireEvent.change(screen.getByLabelText('Correo electrónico'), {
    target: { value: 'cooperativa@example.com' },
  })
  fireEvent.change(screen.getByLabelText('Contraseña'), {
    target: { value: 'contraseña ficticia' },
  })
  fireEvent.click(screen.getByRole('button', { name: 'Ingresar' }))
  await screen.findByRole('heading', { name: 'Gestionar productos' })
  expect(
    screen.getByRole('heading', { name: 'Gestionar pedidos' }),
  ).toBeDefined()
  expect(selector).toHaveProperty('value', '2')
  fireEvent.change(selector, { target: { value: '1' } })
  expect(
    screen.queryByRole('heading', { name: 'Gestionar productos' }),
  ).toBeNull()
})

test('muestra los datos de la cooperativa y cambia sus productos al seleccionarla', async () => {
  const solicitar = vi.fn<typeof fetch>()
  solicitar.mockImplementation(async (url) => {
    if (url === '/api/cooperativas') {
      return Response.json({
        cooperativas: [
          { id: '1', nombre: 'Quebrada del Sol', activa: true },
          { id: '2', nombre: 'Valle Alto', activa: false },
        ],
      })
    }

    if (url === '/api/productos?cooperativaId=1&pagina=1') {
      return Response.json({
        productos: [
          { id: '21', nombre: 'Quinoa andina', precio: '1250.50', stock: 8 },
        ],
      })
    }

    if (url === '/api/productos?cooperativaId=2&pagina=1') {
      return Response.json({
        productos: [
          { id: '22', nombre: 'Miel de altura', precio: '3800.00', stock: 12 },
        ],
      })
    }

    throw new Error(`Solicitud inesperada: ${String(url)}`)
  })
  vi.stubGlobal('fetch', solicitar)

  render(
    <Provider store={almacen}>
      <App />
    </Provider>,
  )

  expect(
    await screen.findByRole('heading', { name: 'Quinoa andina' }),
  ).toBeDefined()
  expect(screen.getByText('Activa')).toBeDefined()

  fireEvent.change(
    screen.getByRole('combobox', { name: 'Elegí una cooperativa' }),
    { target: { value: '2' } },
  )

  expect(
    await screen.findByRole('heading', { name: 'Miel de altura' }),
  ).toBeDefined()
  expect(screen.getByText('Valle Alto', { selector: 'p' })).toBeDefined()
  expect(screen.getByText('Inactiva')).toBeDefined()
  expect(screen.queryByRole('heading', { name: 'Quinoa andina' })).toBeNull()
})
