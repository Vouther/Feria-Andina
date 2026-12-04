import { apiSalud } from './api'

export function EstadoServicios() {
  const { data, error, isFetching, refetch } = apiSalud.useConsultarSaludQuery()
  let mensaje = 'No se pudo consultar la API.'

  if (isFetching) {
    mensaje = 'Comprobando la conexión…'
  } else if (error && 'status' in error && error.status === 503) {
    mensaje = 'La API responde, pero PostgreSQL no está disponible.'
  } else if (!error && data?.estado === 'disponible') {
    mensaje = 'La API y PostgreSQL están disponibles.'
  }

  return (
    <>
      <p role="status">{mensaje}</p>
      <button
        type="button"
        disabled={isFetching}
        onClick={() => void refetch()}
      >
        Comprobar conexión
      </button>
    </>
  )
}
