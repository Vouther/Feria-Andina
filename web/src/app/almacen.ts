import { configureStore } from '@reduxjs/toolkit'
import { carritoReducer } from '../carrito/carritoSlice'
import { catalogoReducer } from '../modulos/catalogo/catalogoSlice'
import { apiSalud } from '../modulos/salud/api'

export const almacen = configureStore({
  reducer: {
    carrito: carritoReducer,
    catalogo: catalogoReducer,
    [apiSalud.reducerPath]: apiSalud.reducer,
  },
  middleware: (obtenerMiddleware) =>
    obtenerMiddleware().concat(apiSalud.middleware),
})

export type EstadoRaiz = ReturnType<typeof almacen.getState>
export type AppDispatch = typeof almacen.dispatch
