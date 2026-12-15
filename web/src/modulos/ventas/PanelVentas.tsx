import { useState } from 'react'
import type { FormEvent } from 'react'

interface Venta {
  mes: string
  productoId: string
  nombre: string
  unidadesVendidas: number
}

type EstadoPanel =
  | { tipo: 'inicial' | 'cargando' }
  | { tipo: 'listo'; ventas: Venta[] }
  | { tipo: 'error'; mensaje: string }

const formatoMes = /^(?!0000)[0-9]{4}-(0[1-9]|1[0-2])$/
const mesEnEspanol = new Intl.DateTimeFormat('es-AR', {
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
})
const unidadesEnEspanol = new Intl.NumberFormat('es-AR')

function esVenta(valor: unknown): valor is Venta {
  return (
    !!valor &&
    typeof valor === 'object' &&
    'mes' in valor &&
    typeof valor.mes === 'string' &&
    formatoMes.test(valor.mes) &&
    'productoId' in valor &&
    typeof valor.productoId === 'string' &&
    'nombre' in valor &&
    typeof valor.nombre === 'string' &&
    'unidadesVendidas' in valor &&
    typeof valor.unidadesVendidas === 'number' &&
    Number.isSafeInteger(valor.unidadesVendidas) &&
    valor.unidadesVendidas > 0
  )
}

export function PanelVentas() {
  const [panel, guardarPanel] = useState<EstadoPanel>({ tipo: 'inicial' })
  const cargando = panel.tipo === 'cargando'

  async function consultar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault()
    if (cargando) return
    const formulario = new FormData(evento.currentTarget)
    const desde = formulario.get('desde')
    const hasta = formulario.get('hasta')
    if (
      typeof desde !== 'string' ||
      typeof hasta !== 'string' ||
      !formatoMes.test(desde) ||
      !formatoMes.test(hasta) ||
      desde > hasta
    ) {
      guardarPanel({ tipo: 'error', mensaje: 'Ingresá un período válido.' })
      return
    }

    guardarPanel({ tipo: 'cargando' })
    try {
      const parametros = new URLSearchParams({ desde, hasta })
      const respuesta = await fetch('/api/ventas?' + parametros, {
        credentials: 'same-origin',
      })
      const cuerpo: unknown = await respuesta.json().catch(() => null)
      if (cuerpo && typeof cuerpo === 'object') {
        if (
          !respuesta.ok &&
          'error' in cuerpo &&
          typeof cuerpo.error === 'string'
        ) {
          guardarPanel({ tipo: 'error', mensaje: cuerpo.error })
          return
        }
        if (
          respuesta.ok &&
          'ventas' in cuerpo &&
          Array.isArray(cuerpo.ventas) &&
          cuerpo.ventas.every(esVenta)
        ) {
          guardarPanel({ tipo: 'listo', ventas: cuerpo.ventas })
          return
        }
      }
      throw new Error('Respuesta de ventas inválida')
    } catch {
      guardarPanel({
        tipo: 'error',
        mensaje: 'No se pudieron consultar las ventas. Volvé a intentar.',
      })
    }
  }

  return (
    <section
      id="ventas-cooperativa"
      aria-labelledby="titulo-ventas"
      className="fa-superficie p-3 p-sm-4 mt-4"
    >
      <h2 id="titulo-ventas" className="fa-titulo h4">
        Ventas
      </h2>
      <form
        className="row g-2 align-items-end"
        onSubmit={(evento) => void consultar(evento)}
      >
        <div className="col-12 col-sm-auto">
          <label className="form-label" htmlFor="ventas-desde">
            Mes desde
          </label>
          <input
            id="ventas-desde"
            name="desde"
            type="month"
            className="form-control"
            required
            placeholder="AAAA-MM"
            disabled={cargando}
          />
        </div>
        <div className="col-12 col-sm-auto">
          <label className="form-label" htmlFor="ventas-hasta">
            Mes hasta
          </label>
          <input
            id="ventas-hasta"
            name="hasta"
            type="month"
            className="form-control"
            required
            placeholder="AAAA-MM"
            disabled={cargando}
          />
        </div>
        <div className="col-auto">
          <button
            type="submit"
            className="btn btn-fa rounded-pill"
            disabled={cargando}
          >
            Consultar ventas
          </button>
        </div>
      </form>
      {cargando && (
        <p role="status" className="mt-3 mb-0">
          Consultando ventas…
        </p>
      )}
      {panel.tipo === 'error' && (
        <p role="alert" className="alert alert-danger mt-3 mb-0">
          {panel.mensaje}
        </p>
      )}
      {panel.tipo === 'listo' &&
        (panel.ventas.length === 0 ? (
          <p role="status" className="mt-3 mb-0">
            No hay ventas en este período.
          </p>
        ) : (
          <div className="table-responsive mt-3">
            <table className="table align-middle mb-0">
              <caption className="caption-top">
                Ventas por mes y producto
              </caption>
              <thead>
                <tr>
                  <th scope="col">Mes</th>
                  <th scope="col">Producto</th>
                  <th scope="col" className="text-end">
                    Unidades vendidas
                  </th>
                </tr>
              </thead>
              <tbody>
                {panel.ventas.map((venta) => (
                  <tr key={venta.mes + ':' + venta.productoId}>
                    <td>
                      {mesEnEspanol.format(
                        new Date(venta.mes + '-01T00:00:00Z'),
                      )}
                    </td>
                    <td>{venta.nombre}</td>
                    <td className="text-end">
                      {unidadesEnEspanol.format(venta.unidadesVendidas)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ))}
    </section>
  )
}
