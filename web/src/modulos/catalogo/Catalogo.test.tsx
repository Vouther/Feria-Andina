// @vitest-environment jsdom

import { configureStore } from '@reduxjs/toolkit'
import { act, cleanup, render, screen } from '@testing-library/react'
import { Provider } from 'react-redux'
import { afterEach, expect, test, vi } from 'vitest'
import { Catalogo } from './Catalogo'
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
