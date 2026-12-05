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
    <section aria-labelledby="titulo-productos">
      <div className={estilos.encabezado}>
        <h2 id="titulo-productos" className="fa-titulo mb-0">
          Productos de la cooperativa
        </h2>
        {estado === 'listo' && catalogo.productos.length > 0 && (
          <p className="mb-0">
            {catalogo.productos.length}{' '}
            {catalogo.productos.length === 1 ? 'producto' : 'productos'} en esta
            página
          </p>
        )}
      </div>
      {(estado === 'inicial' || estado === 'cargando') && (
        <p className="fa-superficie p-3" role="status">
          Cargando productos…
        </p>
      )}
      {estado === 'error' && (
        <p className="alert alert-danger" role="alert">
          No se pudo cargar el catálogo.
        </p>
      )}
      {estado === 'listo' &&
        (catalogo.productos.length === 0 ? (
          <p className="fa-superficie p-3" role="status">
            Esta cooperativa no tiene productos en el catálogo.
          </p>
        ) : (
          <ul className="row row-cols-1 row-cols-sm-2 row-cols-xl-3 g-3 g-xl-4 list-unstyled mb-0">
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
