import { createApi, fetchBaseQuery } from '@reduxjs/toolkit/query/react'

export const apiSalud = createApi({
  reducerPath: 'apiSalud',
  baseQuery: fetchBaseQuery({ baseUrl: '/api/' }),
  endpoints: (construir) => ({
    consultarSalud: construir.query<{ estado: 'disponible' }, void>({
      query: () => 'salud',
    }),
  }),
})
