import { useEffect, useState } from 'react'
import { Carrito } from '../carrito/Carrito'
import { agregarProducto } from '../carrito/carritoSlice'
import { InicioSesion } from '../modulos/autenticacion/InicioSesion'
import { Catalogo } from '../modulos/catalogo/Catalogo'
import { consultarCooperativas } from '../modulos/catalogo/cooperativa'
import type { Cooperativa } from '../modulos/catalogo/cooperativa'
import { GestionPedidos } from '../modulos/pedidos/GestionPedidos'
import { EstadoServicios } from '../modulos/salud/EstadoServicios'
import { PanelVentas } from '../modulos/ventas/PanelVentas'
import { useAppDispatch, useAppSelector } from './hooks'
import estilos from './App.module.css'

type EstadoCooperativas =
  | { estado: 'cargando' | 'error' }
  | { estado: 'listo'; cooperativas: Cooperativa[] }

export function App() {
  const dispatch = useAppDispatch()
  const productosCarrito = useAppSelector((estado) => estado.carrito.length)
  const [esComprador, guardarComprador] = useState(false)
  const [revisionCatalogo, revisarCatalogo] = useState(0)
  const [listado, guardarListado] = useState<EstadoCooperativas>({
    estado: 'cargando',
  })
  const [cooperativaId, seleccionarCooperativa] = useState<string | null>(null)
  const [cooperativaPropia, guardarCooperativaPropia] = useState<string | null>(
    null,
  )
  const [mostrarEstado, cambiarVisibilidadEstado] = useState(false)

  useEffect(() => {
    const solicitud = new AbortController()
    void consultarCooperativas(solicitud.signal)
      .then((cooperativas) => {
        if (!solicitud.signal.aborted)
          guardarListado({ estado: 'listo', cooperativas })
      })
      .catch(() => {
        if (!solicitud.signal.aborted) guardarListado({ estado: 'error' })
      })
    return () => solicitud.abort()
  }, [])

  const cooperativas = listado.estado === 'listo' ? listado.cooperativas : []
  const cooperativa =
    cooperativas.find((opcion) => opcion.id === cooperativaId) ??
    cooperativas[0]

  return (
    <>
      <a className="visually-hidden-focusable" href="#contenido">
        Saltar al contenido
      </a>
      <header id="inicio" className={estilos.cabecera}>
        <div className="container fa-contenedor d-flex align-items-center justify-content-between gap-3">
          <a className={estilos.marca} href="#inicio">
            <i
              className={`bi bi-flower1 ${estilos.simbolo}`}
              aria-hidden="true"
            />
            <span>Feria Andina</span>
          </a>
          <nav
            className="d-flex flex-wrap align-items-center gap-2 gap-sm-4"
            aria-label="Navegación principal"
          >
            <a className={estilos.activo} href="#productos">
              Catálogo
            </a>
            <a href="#cooperativa">Cooperativa</a>
            <a href="#sesion">Iniciar sesión</a>
            {esComprador && <a href="#carrito">Carrito ({productosCarrito})</a>}
            {cooperativaPropia && <a href="#pedidos-cooperativa">Pedidos</a>}
            {cooperativaPropia && <a href="#ventas-cooperativa">Ventas</a>}
          </nav>
        </div>
      </header>

      <main id="contenido" className="container fa-contenedor py-4 py-lg-5">
        <section aria-labelledby="titulo-mercado" className={estilos.portada}>
          <div className={estilos.presentacion}>
            <p className={estilos.rubro}>Mercado cooperativo</p>
            <h1 id="titulo-mercado" className="fa-titulo">
              Sabores de nuestra tierra
            </h1>
            <p>
              Elegí una cooperativa y descubrí sus productos, precios y
              disponibilidad.
            </p>
            <a className="btn btn-fa rounded-pill" href="#cooperativa">
              Explorar catálogo{' '}
              <i className="bi bi-arrow-down-short ms-1" aria-hidden="true" />
            </a>
          </div>
          <img
            className={estilos.foto}
            src="/imagenes/catalogo/mercado.jpg"
            alt=""
            width="1100"
            height="732"
            fetchPriority="high"
          />
        </section>

        <div className="row g-4 g-xl-5 mt-2 align-items-start">
          <aside
            id="cooperativa"
            className="col-12 col-lg-4 col-xl-3"
            aria-labelledby="titulo-cooperativa"
          >
            <div className={`fa-superficie p-3 p-sm-4 ${estilos.panel}`}>
              <h2 id="titulo-cooperativa" className="fa-titulo h4 mb-3">
                Cooperativa
              </h2>
              {listado.estado === 'cargando' && (
                <p role="status">Cargando cooperativas…</p>
              )}
              {listado.estado === 'error' && (
                <p role="alert">
                  No se pudieron cargar las cooperativas. Volvé a intentar
                  recargando la página.
                </p>
              )}
              {listado.estado === 'listo' && !cooperativa && (
                <p role="status">Todavía no hay cooperativas registradas.</p>
              )}
              {cooperativa && (
                <>
                  <label
                    className="form-label fw-medium"
                    htmlFor="cooperativaSeleccionada"
                  >
                    Elegí una cooperativa
                  </label>
                  <select
                    id="cooperativaSeleccionada"
                    className="form-select"
                    value={cooperativa.id}
                    onChange={(evento) =>
                      seleccionarCooperativa(evento.target.value)
                    }
                  >
                    {cooperativas.map((opcion) => (
                      <option key={opcion.id} value={opcion.id}>
                        {opcion.nombre}
                      </option>
                    ))}
                  </select>
                  <div className={estilos.ficha}>
                    <i className="bi bi-shop" aria-hidden="true" />
                    <p className="fw-semibold mb-2">{cooperativa.nombre}</p>
                    <dl className="mb-0">
                      <div>
                        <dt>ID</dt>
                        <dd>{cooperativa.id}</dd>
                      </div>
                      <div>
                        <dt>Estado</dt>
                        <dd>{cooperativa.activa ? 'Activa' : 'Inactiva'}</dd>
                      </div>
                    </dl>
                  </div>
                </>
              )}
            </div>
          </aside>
          <div className="col-12 col-lg-8 col-xl-9" id="productos">
            {cooperativa && (
              <Catalogo
                key={cooperativa.id}
                cooperativaId={Number(cooperativa.id)}
                puedeGestionar={cooperativa.id === cooperativaPropia}
                revisionExterna={revisionCatalogo}
                alAgregarProducto={
                  esComprador
                    ? (producto) =>
                        dispatch(
                          agregarProducto({
                            producto,
                            cooperativaId: cooperativa.id,
                            cooperativaNombre: cooperativa.nombre,
                          }),
                        )
                    : undefined
                }
              />
            )}
          </div>
        </div>
        <InicioSesion
          alAutenticar={(id, rol) => {
            guardarCooperativaPropia(id)
            guardarComprador(rol === 'comprador')
            if (id) seleccionarCooperativa(id)
          }}
        />
        {cooperativaPropia && <GestionPedidos />}
        {cooperativaPropia && <PanelVentas />}
        {esComprador && (
          <Carrito
            alConfirmar={(id) => {
              if (id === cooperativa?.id)
                revisarCatalogo((actual) => actual + 1)
            }}
          />
        )}
      </main>

      <footer className={estilos.pie}>
        <div className="container fa-contenedor d-flex flex-wrap align-items-start justify-content-between gap-3">
          <span className="fw-semibold">Feria Andina</span>
          <details
            onToggle={(evento) =>
              cambiarVisibilidadEstado(evento.currentTarget.open)
            }
          >
            <summary>Estado de los servicios</summary>
            {mostrarEstado && <EstadoServicios />}
          </details>
        </div>
      </footer>
    </>
  )
}
