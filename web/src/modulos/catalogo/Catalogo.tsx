import { useEffect, useState } from 'react'
import { useAppDispatch, useAppSelector } from '../../app/hooks'
import { cargarProductos } from './catalogoSlice'
import { GestionProductos } from './GestionProductos'
import type { Producto } from './producto'
import { TarjetaProducto } from './TarjetaProducto'
import estilos from './Catalogo.module.css'

export function Catalogo({
  cooperativaId,
  puedeGestionar = false,
  alAgregarProducto,
  revisionExterna = 0,
}: {
  cooperativaId: number
  puedeGestionar?: boolean
  alAgregarProducto?: (producto: Producto) => void
  revisionExterna?: number
}) {
  const dispatch = useAppDispatch()
  const catalogo = useAppSelector((estado) => estado.catalogo)
  const [navegacion, navegar] = useState({ cooperativaId, pagina: 1 })
  const [revision, revisar] = useState(0)
  const pagina =
    navegacion.cooperativaId === cooperativaId ? navegacion.pagina : 1

  useEffect(() => {
    const solicitud = dispatch(cargarProductos({ cooperativaId, pagina }))
    return () => solicitud.abort()
  }, [cooperativaId, dispatch, pagina, revision, revisionExterna])

  const estado =
    catalogo.cooperativaId === cooperativaId && catalogo.pagina === pagina
      ? catalogo.estado
      : 'inicial'
  const productos = estado === 'listo' ? catalogo.productos : []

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
      {puedeGestionar && (
        <GestionProductos
          productos={productos}
          alGuardar={() => revisar((actual) => actual + 1)}
        />
      )}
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
                <TarjetaProducto
                  producto={producto}
                  alAgregar={alAgregarProducto}
                />
              </li>
            ))}
          </ul>
        ))}
      {estado === 'listo' && (pagina > 1 || productos.length === 20) && (
        <nav
          aria-label="Páginas del catálogo"
          className="d-flex align-items-center gap-2 mt-3"
        >
          <button
            type="button"
            className="btn btn-outline-secondary"
            disabled={pagina === 1}
            onClick={() => navegar({ cooperativaId, pagina: pagina - 1 })}
          >
            Anterior
          </button>
          <span>Página {pagina}</span>
          <button
            type="button"
            className="btn btn-outline-secondary"
            disabled={productos.length < 20}
            onClick={() => navegar({ cooperativaId, pagina: pagina + 1 })}
          >
            Siguiente
          </button>
        </nav>
      )}
    </section>
  )
}
