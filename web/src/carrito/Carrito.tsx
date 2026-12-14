import { useState } from 'react'
import type { FormEvent } from 'react'
import { useAppDispatch, useAppSelector } from '../app/hooks'
import {
  cambiarCantidad,
  cantidadMaximaCarrito,
  quitarProducto,
  retirarCantidadesEnviadas,
} from './carritoSlice'
import {
  confirmarPedidoWeb,
  consultarPedidoWeb,
  enviarCarrito,
} from './pedidosApi'
import type { GrupoPedido, PedidoCarrito } from './pedidosApi'

const pesos = new Intl.NumberFormat('es-AR', {
  style: 'currency',
  currency: 'ARS',
})
function totalEnPesos(total: string): string {
  const [entero, centavos] = total.split('.')
  return pesos
    .formatToParts(BigInt(entero ?? '0'))
    .map(({ type, value }) =>
      type === 'fraction' ? (centavos ?? '00') : value,
    )
    .join('')
}
const etiquetas: Record<PedidoCarrito['estado'], string> = {
  pendiente_confirmacion: 'Pendiente de confirmación',
  confirmado: 'Confirmado',
  preparado: 'Preparado',
  entregado: 'Entregado',
  rechazado: 'Rechazado',
}

interface PedidoVisible extends PedidoCarrito {
  cooperativaNombre: string
}

export function Carrito({
  alConfirmar,
}: { alConfirmar?: (cooperativaId: string) => void } = {}) {
  const lineas = useAppSelector((estado) => estado.carrito)
  const dispatch = useAppDispatch()
  const [pedidos, guardarPedidos] = useState<PedidoVisible[]>([])
  const [enviando, guardarEnvio] = useState(false)
  const [confirmando, guardarConfirmacion] = useState<string | null>(null)
  const [consultando, guardarConsulta] = useState(false)
  const [mensaje, guardarMensaje] = useState('')
  const [errores, guardarErrores] = useState<string[]>([])
  const ocupado = enviando || consultando || confirmando !== null
  const cantidadesValidas = lineas.every(
    ({ cantidad }) =>
      Number.isInteger(cantidad) &&
      cantidad > 0 &&
      cantidad <= cantidadMaximaCarrito,
  )

  async function crear() {
    if (ocupado || !lineas.length || !cantidadesValidas) return
    guardarEnvio(true)
    guardarErrores([])
    guardarMensaje('')
    const grupos = new Map<string, GrupoPedido>()
    const nombres = new Map<string, string>()
    for (const {
      cooperativaId,
      cooperativaNombre,
      producto,
      cantidad,
    } of lineas) {
      const grupo = grupos.get(cooperativaId) ?? {
        cooperativaId,
        productos: [],
      }
      grupo.productos.push({ productoId: producto.id, cantidad })
      grupos.set(cooperativaId, grupo)
      nombres.set(cooperativaId, cooperativaNombre)
    }
    try {
      const resultado = await enviarCarrito([...grupos.values()])
      const creados = resultado.pedidos.map((pedido) => ({
        ...pedido,
        cooperativaNombre:
          nombres.get(pedido.cooperativaId) ?? pedido.cooperativaId,
      }))
      guardarPedidos((actuales) => [...actuales, ...creados])
      dispatch(
        retirarCantidadesEnviadas(
          creados.flatMap(
            ({ cooperativaId }) => grupos.get(cooperativaId)?.productos ?? [],
          ),
        ),
      )
      guardarErrores(
        resultado.fallidos.map(
          ({ cooperativaId, error }) =>
            (nombres.get(cooperativaId) ?? cooperativaId) + '. ' + error,
        ),
      )
      if (creados.length)
        guardarMensaje('Revisá los pedidos creados y confirmá cada uno.')
    } catch (error) {
      guardarErrores([
        error instanceof Error
          ? error.message
          : 'No se pudo enviar el carrito.',
      ])
    } finally {
      guardarEnvio(false)
    }
  }

  async function confirmar(id: string) {
    if (ocupado) return
    guardarConfirmacion(id)
    guardarErrores([])
    guardarMensaje('')
    try {
      const resultado = await confirmarPedidoWeb(id)
      guardarPedidos((actuales) =>
        actuales.map((pedido) =>
          pedido.id === id ? { ...pedido, estado: resultado.estado } : pedido,
        ),
      )
      guardarMensaje('Pedido actualizado. ' + etiquetas[resultado.estado] + '.')
      const cooperativaId = pedidos.find(
        (pedido) => pedido.id === id,
      )?.cooperativaId
      if (cooperativaId) alConfirmar?.(cooperativaId)
    } catch (error) {
      guardarErrores([
        error instanceof Error
          ? error.message
          : 'No se pudo confirmar el pedido.',
      ])
    } finally {
      guardarConfirmacion(null)
    }
  }

  async function consultar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault()
    if (ocupado) return
    const id = String(
      new FormData(evento.currentTarget).get('pedidoId') ?? '',
    ).trim()
    if (!id) return
    guardarConsulta(true)
    guardarErrores([])
    guardarMensaje('')
    try {
      const pedido = await consultarPedidoWeb(id)
      guardarPedidos((actuales) => {
        const anterior = actuales.find((actual) => actual.id === id)
        if (anterior)
          return actuales.map((actual) =>
            actual.id === id ? { ...actual, ...pedido } : actual,
          )
        return [
          ...actuales,
          {
            ...pedido,
            cooperativaNombre: 'Cooperativa ' + pedido.cooperativaId,
          },
        ]
      })
      guardarMensaje('Pedido encontrado.')
    } catch (error) {
      guardarErrores([
        error instanceof Error
          ? error.message
          : 'No se pudo consultar el pedido.',
      ])
    } finally {
      guardarConsulta(false)
    }
  }

  return (
    <section
      className="fa-superficie p-3 p-sm-4 mt-4"
      id="carrito"
      aria-labelledby="titulo-carrito"
    >
      <h2 className="fa-titulo h4" id="titulo-carrito">
        Mi carrito
      </h2>
      {lineas.length ? (
        <>
          <ul className="list-unstyled">
            {lineas.map(({ producto, cooperativaNombre, cantidad }) => (
              <li
                className="border-bottom py-2 d-flex flex-wrap align-items-center gap-2"
                key={producto.id}
              >
                <span className="me-auto">
                  {producto.nombre} · {cooperativaNombre}
                </span>
                <label htmlFor={'cantidad-' + producto.id}>
                  Cantidad de {producto.nombre}
                </label>
                <input
                  id={'cantidad-' + producto.id}
                  className="form-control w-auto"
                  type="number"
                  min={1}
                  max={cantidadMaximaCarrito}
                  value={cantidad || ''}
                  disabled={ocupado}
                  onChange={(evento) =>
                    dispatch(
                      cambiarCantidad({
                        productoId: producto.id,
                        cantidad: Number(evento.target.value),
                      }),
                    )
                  }
                />
                <button
                  className="btn btn-outline-secondary"
                  type="button"
                  disabled={ocupado}
                  aria-label={'Quitar ' + producto.nombre}
                  onClick={() => dispatch(quitarProducto(producto.id))}
                >
                  Quitar
                </button>
              </li>
            ))}
          </ul>
          <button
            className="btn btn-fa rounded-pill"
            type="button"
            disabled={ocupado || !cantidadesValidas}
            onClick={() => void crear()}
          >
            Crear pedidos
          </button>
        </>
      ) : (
        <p role="status">Tu carrito está vacío.</p>
      )}
      {pedidos.length > 0 && (
        <ul className="list-unstyled mb-0 mt-3">
          {pedidos.map((pedido) => (
            <li className="border-top py-3" key={pedido.id}>
              <h3 className="fa-titulo h5">
                Pedido {pedido.id} · {pedido.cooperativaNombre}
              </h3>
              <p>
                {etiquetas[pedido.estado]} · {totalEnPesos(pedido.total)}
              </p>
              {pedido.estado === 'pendiente_confirmacion' && (
                <button
                  className="btn btn-fa rounded-pill"
                  type="button"
                  disabled={ocupado}
                  aria-label={'Confirmar pedido ' + pedido.id}
                  onClick={() => void confirmar(pedido.id)}
                >
                  Confirmar pedido
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      <form
        className="row g-2 align-items-end mt-3"
        onSubmit={(evento) => void consultar(evento)}
      >
        <div className="col-12 col-sm-auto">
          <label className="form-label" htmlFor="carrito-pedido-id">
            Número de pedido
          </label>
          <input
            className="form-control"
            id="carrito-pedido-id"
            name="pedidoId"
            type="text"
            inputMode="numeric"
            pattern="[1-9][0-9]{0,18}"
            disabled={ocupado}
            required
          />
        </div>
        <div className="col-auto">
          <button
            type="submit"
            className="btn btn-outline-secondary"
            disabled={ocupado}
          >
            Consultar pedido
          </button>
        </div>
      </form>
      {ocupado && (
        <p role="status" className="mt-2">
          Procesando…
        </p>
      )}
      {mensaje && (
        <p role="status" className="mt-2">
          {mensaje}
        </p>
      )}
      {errores.length > 0 && (
        <ul role="alert" className="alert alert-danger mt-2 mb-0">
          {errores.map((error, indice) => (
            <li key={indice}>{error}</li>
          ))}
        </ul>
      )}
    </section>
  )
}
