import { useEffect } from 'react'
import { useAppDispatch, useAppSelector } from '../../app/hooks'
import { cargarProductos } from './catalogoSlice'
import { TarjetaProducto } from './TarjetaProducto'
import estilos from './Catalogo.module.css'

export function Catalogo({ cooperativaId }: { cooperativaId: number }) {
  const dispatch = useAppDispatch()
  const catalogo = useAppSelector((estado) => estado.catalogo)

  useEffect(() => {
    const solicitud = dispatch(cargarProductos(cooperativaId))
    return () => solicitud.abort()
  }, [cooperativaId, dispatch])

  const estado =
    catalogo.cooperativaId === cooperativaId ? catalogo.estado : 'inicial'

  return (
    <section className={estilos.catalogo}>
      <h2>Catálogo</h2>
      {(estado === 'inicial' || estado === 'cargando') && (
        <p role="status">Cargando productos…</p>
      )}
      {estado === 'error' && <p role="alert">No se pudo cargar el catálogo.</p>}
      {estado === 'listo' &&
        (catalogo.productos.length === 0 ? (
          <p role="status">
            Esta cooperativa no tiene productos en el catálogo.
          </p>
        ) : (
          <ul className={estilos.productos}>
            {catalogo.productos.map((producto) => (
              <li key={producto.id}>
                <TarjetaProducto producto={producto} />
              </li>
            ))}
          </ul>
        ))}
    </section>
  )
}
