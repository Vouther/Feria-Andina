// @vitest-environment jsdom

import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import { PanelVentas } from './PanelVentas'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

function consultar(desde = '2026-02', hasta = '2026-03') {
  fireEvent.change(screen.getByLabelText('Mes desde'), {
    target: { value: desde },
  })
  fireEvent.change(screen.getByLabelText('Mes hasta'), {
    target: { value: hasta },
  })
  fireEvent.click(screen.getByRole('button', { name: 'Consultar ventas' }))
}

test('separa productos del mismo mes y meses del mismo producto', async () => {
  const solicitar = vi.fn<typeof fetch>().mockResolvedValue(
    Response.json({
      ventas: [
        {
          mes: '2026-02',
          productoId: '1',
          nombre: 'Quinoa',
          unidadesVendidas: 5,
        },
        {
          mes: '2026-02',
          productoId: '2',
          nombre: 'Maíz',
          unidadesVendidas: 2,
        },
        {
          mes: '2026-03',
          productoId: '1',
          nombre: 'Quinoa',
          unidadesVendidas: 1,
        },
      ],
    }),
  )
  vi.stubGlobal('fetch', solicitar)
  render(<PanelVentas />)
  consultar()
  const tabla = await screen.findByRole('table', {
    name: 'Ventas por mes y producto',
  })
  const filas = within(tabla).getAllByRole('row').slice(1)
  expect(
    filas.map((fila) =>
      within(fila)
        .getAllByRole('cell')
        .map((celda) => celda.textContent),
    ),
  ).toEqual([
    ['febrero de 2026', 'Quinoa', '5'],
    ['febrero de 2026', 'Maíz', '2'],
    ['marzo de 2026', 'Quinoa', '1'],
  ])
  expect(solicitar).toHaveBeenCalledWith(
    '/api/ventas?desde=2026-02&hasta=2026-03',
    {
      credentials: 'same-origin',
    },
  )
})

test('rechaza un período invertido antes de solicitar ventas', async () => {
  const solicitar = vi.fn<typeof fetch>()
  vi.stubGlobal('fetch', solicitar)
  render(<PanelVentas />)
  consultar('2026-03', '2026-02')
  expect((await screen.findByRole('alert')).textContent).toBe(
    'Ingresá un período válido.',
  )
  expect(solicitar).not.toHaveBeenCalled()
})

test('muestra el período sin ventas y permite reintentar una consulta fallida', async () => {
  vi.stubGlobal(
    'fetch',
    vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        Response.json({ error: 'Servicio no disponible' }, { status: 503 }),
      )
      .mockResolvedValueOnce(Response.json({ ventas: [] })),
  )
  render(<PanelVentas />)
  consultar()
  expect((await screen.findByRole('alert')).textContent).toBe(
    'Servicio no disponible',
  )
  consultar('2026-02', '2026-02')
  expect(
    await screen.findByText('No hay ventas en este período.'),
  ).toBeDefined()
  expect(screen.queryByRole('table')).toBeNull()
})

test('muestra un error si la respuesta contiene un total inválido', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn<typeof fetch>().mockResolvedValue(
      Response.json({
        ventas: [
          {
            mes: '2026-02',
            productoId: '1',
            nombre: 'Quinoa',
            unidadesVendidas: 0,
          },
        ],
      }),
    ),
  )
  render(<PanelVentas />)
  consultar()
  expect((await screen.findByRole('alert')).textContent).toBe(
    'No se pudieron consultar las ventas. Volvé a intentar.',
  )
  expect(screen.queryByRole('table')).toBeNull()
})
