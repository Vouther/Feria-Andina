import { createAsyncThunk, createSlice } from '@reduxjs/toolkit'
import { esProducto } from './producto'
import type { Producto } from './producto'

interface EstadoCatalogo {
  estado: 'inicial' | 'cargando' | 'listo' | 'error'
  productos: Producto[]
  cooperativaId: number | null
  pagina: number
  solicitudId: string | null
}

const estadoInicial: EstadoCatalogo = {
  estado: 'inicial',
  productos: [],
  cooperativaId: null,
  pagina: 1,
  solicitudId: null,
}

export const cargarProductos = createAsyncThunk<
  Producto[],
  { cooperativaId: number; pagina: number }
>('catalogo/cargarProductos', async ({ cooperativaId, pagina }, { signal }) => {
  const parametros = new URLSearchParams({
    cooperativaId: String(cooperativaId),
    pagina: String(pagina),
  })
  const respuesta = await fetch(`/api/productos?${parametros}`, { signal })

  if (!respuesta.ok) {
    throw new Error(`No se pudo cargar el catálogo (HTTP ${respuesta.status})`)
  }

  const datos: unknown = await respuesta.json()
  if (
    typeof datos !== 'object' ||
    datos === null ||
    !('productos' in datos) ||
    !Array.isArray(datos.productos) ||
    !datos.productos.every(esProducto)
  ) {
    throw new Error('La respuesta del catálogo no tiene el formato esperado')
  }

  return datos.productos
})

const catalogo = createSlice({
  name: 'catalogo',
  initialState: estadoInicial,
  reducers: {},
  extraReducers: (construir) => {
    construir
      .addCase(cargarProductos.pending, (estado, { meta }) => {
        estado.estado = 'cargando'
        estado.productos = []
        estado.cooperativaId = meta.arg.cooperativaId
        estado.pagina = meta.arg.pagina
        estado.solicitudId = meta.requestId
      })
      .addCase(cargarProductos.fulfilled, (estado, { meta, payload }) => {
        if (estado.solicitudId !== meta.requestId) return

        estado.estado = 'listo'
        estado.productos = payload
        estado.solicitudId = null
      })
      .addCase(cargarProductos.rejected, (estado, { meta }) => {
        if (estado.solicitudId !== meta.requestId) return

        estado.estado = meta.aborted ? 'inicial' : 'error'
        estado.solicitudId = null
      })
  },
})

export const catalogoReducer = catalogo.reducer
