import { configureStore } from '@reduxjs/toolkit'
import { catalogoReducer } from '../modulos/catalogo/catalogoSlice'
import { apiSalud } from '../modulos/salud/api'

export const almacen = configureStore({
  reducer: {
    catalogo: catalogoReducer,
    [apiSalud.reducerPath]: apiSalud.reducer,
  },
  middleware: (obtenerMiddleware) =>
    obtenerMiddleware().concat(apiSalud.middleware),
})

export type EstadoRaiz = ReturnType<typeof almacen.getState>
export type AppDispatch = typeof almacen.dispatch
