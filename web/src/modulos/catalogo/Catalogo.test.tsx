// @vitest-environment jsdom

import { configureStore } from '@reduxjs/toolkit'
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react'
import { Provider } from 'react-redux'
import { afterEach, expect, test, vi } from 'vitest'
import { Catalogo } from './Catalogo'
import { GestionProductos } from './GestionProductos'
import { catalogoReducer } from './catalogoSlice'

const quinoa = { id: '21', nombre: 'Quinoa', precio: '1250.50', stock: 8 }

function montarCatalogo(cooperativaId: number) {
  const almacen = configureStore({ reducer: { catalogo: catalogoReducer } })
  const vista = (id: number) => (
    <Provider store={almacen}>
      <Catalogo cooperativaId={id} />
    </Provider>
  )
  const { rerender } = render(vista(cooperativaId))

  return (id: number) => rerender(vista(id))
}

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

test('evita enviar una modificación sin cambios', async () => {
  const solicitar = vi.fn<typeof fetch>()
  vi.stubGlobal('fetch', solicitar)
  const alGuardar = vi.fn()
  render(<GestionProductos productos={[quinoa]} alGuardar={alGuardar} />)
  fireEvent.change(screen.getByLabelText('Producto'), {
    target: { value: '21' },
  })
  fireEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }))

  expect((await screen.findByRole('status')).textContent).toBe(
    'No hay cambios para guardar.',
  )
  expect(solicitar).not.toHaveBeenCalled()
  expect(alGuardar).not.toHaveBeenCalled()
})

test('informa el 404 si el producto ya no está disponible para editar', async () => {
  const solicitar = vi
    .fn<typeof fetch>()
    .mockResolvedValue(
      Response.json({ error: 'Producto no encontrado' }, { status: 404 }),
    )
  vi.stubGlobal('fetch', solicitar)
  const alGuardar = vi.fn()
  render(<GestionProductos productos={[quinoa]} alGuardar={alGuardar} />)
  fireEvent.change(screen.getByLabelText('Producto'), {
    target: { value: '21' },
  })
  fireEvent.change(screen.getByLabelText('Stock'), { target: { value: '1' } })
  fireEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }))

  expect((await screen.findByRole('alert')).textContent).toBe(
    'Producto no encontrado',
  )
  expect(alGuardar).not.toHaveBeenCalled()
})

test('muestra la carga y luego los productos de la primera página', async () => {
  const solicitar = vi
    .fn<typeof fetch>()
    .mockResolvedValue(Response.json({ productos: [quinoa] }))
  vi.stubGlobal('fetch', solicitar)

  montarCatalogo(7)

  expect(screen.getByRole('status').textContent).toBe('Cargando productos…')
  expect(await screen.findByRole('heading', { name: 'Quinoa' })).toBeDefined()
  expect(solicitar.mock.calls[0]?.[0]).toBe(
    '/api/productos?cooperativaId=7&pagina=1',
  )
  expect(solicitar.mock.calls[0]?.[1]?.signal).toBeInstanceOf(AbortSignal)
  expect(
    screen.queryByRole('heading', { name: 'Gestionar productos' }),
  ).toBeNull()
})

test('publica, modifica y da de baja un producto, actualizando el catálogo', async () => {
  const actualizado = { ...quinoa, stock: 0 }
  const solicitar = vi
    .fn<typeof fetch>()
    .mockResolvedValueOnce(Response.json({ productos: [] }))
    .mockResolvedValueOnce(Response.json(quinoa, { status: 201 }))
    .mockResolvedValueOnce(Response.json({ productos: [quinoa] }))
    .mockResolvedValueOnce(Response.json(actualizado))
    .mockResolvedValueOnce(Response.json({ productos: [actualizado] }))
    .mockResolvedValueOnce(new Response(null, { status: 204 }))
    .mockResolvedValueOnce(Response.json({ productos: [] }))
  vi.stubGlobal('fetch', solicitar)
  const almacen = configureStore({ reducer: { catalogo: catalogoReducer } })
  render(
    <Provider store={almacen}>
      <Catalogo cooperativaId={7} puedeGestionar />
    </Provider>,
  )
  await screen.findByText('Esta cooperativa no tiene productos en el catálogo.')

  fireEvent.change(screen.getByLabelText('Nombre'), {
    target: { value: 'Quinoa' },
  })
  fireEvent.change(screen.getByLabelText('Precio en ARS'), {
    target: { value: '1250,5' },
  })
  fireEvent.change(screen.getByLabelText('Stock'), { target: { value: '8' } })
  fireEvent.click(screen.getByRole('button', { name: 'Publicar producto' }))
  await screen.findByRole('heading', { name: 'Quinoa' })
  expect(solicitar.mock.calls[1]?.slice(0, 1)).toEqual(['/api/productos'])
  expect(solicitar.mock.calls[1]?.[1]).toMatchObject({
    method: 'POST',
    body: JSON.stringify({
      nombre: quinoa.nombre,
      precio: quinoa.precio,
      stock: quinoa.stock,
    }),
  })

  fireEvent.change(screen.getByLabelText('Producto'), {
    target: { value: '21' },
  })
  fireEvent.change(screen.getByLabelText('Stock'), { target: { value: '0' } })
  fireEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }))
  await screen.findByText('Sin stock')
  expect(solicitar.mock.calls[3]?.[0]).toBe('/api/productos/21')
  expect(solicitar.mock.calls[3]?.[1]).toMatchObject({
    method: 'PATCH',
    body: JSON.stringify({ stock: 0 }),
  })

  fireEvent.change(screen.getByLabelText('Producto'), {
    target: { value: '21' },
  })
  fireEvent.click(screen.getByRole('button', { name: 'Dar de baja' }))
  fireEvent.click(screen.getByRole('button', { name: 'Confirmar baja' }))
  await screen.findByText('Esta cooperativa no tiene productos en el catálogo.')
  expect(solicitar.mock.calls[5]?.[0]).toBe('/api/productos/21')
  expect(solicitar.mock.calls[5]?.[1]).toMatchObject({ method: 'DELETE' })
  expect(screen.queryByRole('heading', { name: 'Quinoa' })).toBeNull()
  await waitFor(() => expect(solicitar).toHaveBeenCalledTimes(7))
})

test('muestra un error si la API responde con un código HTTP fallido', async () => {
  vi.stubGlobal(
    'fetch',
    vi
      .fn<typeof fetch>()
      .mockResolvedValue(
        Response.json(
          { error: 'No se pudieron consultar los productos' },
          { status: 503 },
        ),
      ),
  )

  montarCatalogo(7)

  expect((await screen.findByRole('alert')).textContent).toBe(
    'No se pudo cargar el catálogo.',
  )
})

test('mantiene los productos de la cooperativa seleccionada si llega una respuesta anterior', async () => {
  let responderPrimera: ((respuesta: Response) => void) | undefined
  const primera = new Promise<Response>((resolver) => {
    responderPrimera = resolver
  })
  const solicitar = vi
    .fn<typeof fetch>()
    .mockReturnValueOnce(primera)
    .mockResolvedValueOnce(
      Response.json({
        productos: [{ ...quinoa, id: '22', nombre: 'Amaranto' }],
      }),
    )
  vi.stubGlobal('fetch', solicitar)

  const seleccionar = montarCatalogo(7)
  seleccionar(8)

  expect(await screen.findByRole('heading', { name: 'Amaranto' })).toBeDefined()
  expect(solicitar.mock.calls[0]?.[1]?.signal?.aborted).toBe(true)
  expect(solicitar.mock.calls[1]?.[0]).toBe(
    '/api/productos?cooperativaId=8&pagina=1',
  )

  await act(async () => {
    responderPrimera?.(Response.json({ productos: [quinoa] }))
    await primera
  })

  expect(screen.getByRole('heading', { name: 'Amaranto' })).toBeDefined()
  expect(screen.queryByRole('heading', { name: 'Quinoa' })).toBeNull()
})
