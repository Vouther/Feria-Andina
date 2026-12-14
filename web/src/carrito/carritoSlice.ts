import { createSlice } from '@reduxjs/toolkit'
import type { PayloadAction } from '@reduxjs/toolkit'
import type { Producto } from '../modulos/catalogo/producto'

export interface LineaCarrito {
  producto: Producto
  cooperativaId: string
  cooperativaNombre: string
  cantidad: number
}

export const cantidadMaximaCarrito = 2147483647
const lineasIniciales: LineaCarrito[] = []

const carrito = createSlice({
  name: 'carrito',
  initialState: lineasIniciales,
  reducers: {
    agregarProducto(
      lineas,
      { payload }: PayloadAction<Omit<LineaCarrito, 'cantidad'>>,
    ) {
      const existente = lineas.find(
        (linea) => linea.producto.id === payload.producto.id,
      )
      if (existente) {
        existente.cantidad = Math.min(
          existente.cantidad + 1,
          cantidadMaximaCarrito,
        )
        existente.producto = payload.producto
      } else {
        lineas.push({ ...payload, cantidad: 1 })
      }
    },
    cambiarCantidad(
      lineas,
      { payload }: PayloadAction<{ productoId: string; cantidad: number }>,
    ) {
      const linea = lineas.find(
        (actual) => actual.producto.id === payload.productoId,
      )
      if (linea) linea.cantidad = payload.cantidad
    },
    quitarProducto(lineas, { payload }: PayloadAction<string>) {
      return lineas.filter((linea) => linea.producto.id !== payload)
    },
    retirarCantidadesEnviadas(
      lineas,
      { payload }: PayloadAction<{ productoId: string; cantidad: number }[]>,
    ) {
      const enviadas = new Map(
        payload.map(({ productoId, cantidad }) => [productoId, cantidad]),
      )
      return lineas.flatMap((linea) => {
        const enviada = enviadas.get(linea.producto.id)
        if (enviada === undefined) return [linea]
        const cantidad = linea.cantidad - enviada
        return cantidad > 0 ? [{ ...linea, cantidad }] : []
      })
    },
  },
})

export const {
  agregarProducto,
  cambiarCantidad,
  quitarProducto,
  retirarCantidadesEnviadas,
} = carrito.actions
export const carritoReducer = carrito.reducer
