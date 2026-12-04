// @vitest-environment jsdom

import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, expect, test } from 'vitest'
import { TarjetaProducto } from './TarjetaProducto'
import type { Producto } from './producto'

const quinoa: Producto = {
  id: '21',
  nombre: 'Quinoa',
  precio: '1250.50',
  stock: 8,
}

afterEach(cleanup)

test('muestra el nombre como encabezado, el precio en pesos y el stock disponible', () => {
  render(<TarjetaProducto producto={quinoa} />)

  expect(screen.getByRole('heading', { name: 'Quinoa' })).toBeDefined()
  expect(screen.getByText(/^\$\s*1\.250,50$/)).toBeDefined()
  expect(screen.getByText('Stock disponible: 8')).toBeDefined()
})

test('muestra Sin stock cuando la cantidad es cero', () => {
  render(<TarjetaProducto producto={{ ...quinoa, stock: 0 }} />)

  expect(screen.getByText('Sin stock')).toBeDefined()
  expect(screen.queryByText(/Stock disponible/)).toBeNull()
})

test('muestra Stock no informado cuando no se conoce la cantidad', () => {
  render(<TarjetaProducto producto={{ ...quinoa, stock: null }} />)

  expect(screen.getByText('Stock no informado')).toBeDefined()
  expect(screen.queryByText('Sin stock')).toBeNull()
})
