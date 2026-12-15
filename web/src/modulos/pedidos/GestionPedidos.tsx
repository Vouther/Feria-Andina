import { useState } from 'react'
import type { FormEvent } from 'react'
import { avanzarPedidoWeb, consultarPedidoWeb } from '../../carrito/pedidosApi'
import type { DestinoPedido, PedidoCarrito } from '../../carrito/pedidosApi'

const etiquetas: Record<PedidoCarrito['estado'], string> = {
  pendiente_confirmacion: 'Pendiente de confirmación',
  confirmado: 'Recibido',
  preparado: 'Preparado',
  entregado: 'Entregado',
  rechazado: 'Rechazado',
}

export function GestionPedidos() {
  const [pedido, guardarPedido] = useState<PedidoCarrito>()
  const [pendiente, marcarPendiente] = useState<'consulta' | 'avance' | null>(
    null,
  )
  const [error, guardarError] = useState('')

  async function consultar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault()
    if (pendiente) return
    const id = new FormData(evento.currentTarget).get('pedidoId')
    if (typeof id !== 'string' || !id) return

    marcarPendiente('consulta')
    guardarError('')
    guardarPedido(undefined)
    try {
      guardarPedido(await consultarPedidoWeb(id))
    } catch (causa) {
      guardarError(
        causa instanceof Error
          ? causa.message
          : 'No se pudo consultar el pedido.',
      )
    } finally {
      marcarPendiente(null)
    }
  }

  async function avanzar(destino: DestinoPedido) {
    if (!pedido || pendiente) return
    marcarPendiente('avance')
    guardarError('')
    try {
      const resultado = await avanzarPedidoWeb(pedido.id, destino)
      guardarPedido({ ...pedido, estado: resultado.estado })
    } catch (causa) {
      guardarError(
        causa instanceof Error
          ? causa.message
          : 'No se pudo cambiar el estado.',
      )
    } finally {
      marcarPendiente(null)
    }
  }

  const destino =
    pedido?.estado === 'confirmado'
      ? 'preparado'
      : pedido?.estado === 'preparado'
        ? 'entregado'
        : null

  return (
    <section
      id="pedidos-cooperativa"
      aria-labelledby="titulo-gestion-pedidos"
      className="fa-superficie p-3 p-sm-4 mt-4"
    >
      <h2 id="titulo-gestion-pedidos" className="fa-titulo h4">
        Gestionar pedidos
      </h2>
      <form
        className="row g-2 align-items-end"
        onSubmit={(evento) => void consultar(evento)}
      >
        <div className="col-12 col-sm-auto">
          <label className="form-label" htmlFor="gestion-pedido-id">
            Número de pedido
          </label>
          <input
            id="gestion-pedido-id"
            className="form-control"
            type="text"
            name="pedidoId"
            inputMode="numeric"
            pattern="[1-9][0-9]{0,18}"
            required
            disabled={pendiente !== null}
          />
        </div>
        <div className="col-auto">
          <button
            type="submit"
            className="btn btn-fa rounded-pill"
            disabled={pendiente !== null}
          >
            Consultar pedido
          </button>
        </div>
      </form>
      {pendiente && (
        <p role="status" className="mt-3 mb-0">
          {pendiente === 'consulta' ? 'Consultando…' : 'Guardando…'}
        </p>
      )}
      {error && (
        <p role="alert" className="alert alert-danger mt-3 mb-0">
          {error}
        </p>
      )}
      {pedido && (
        <div className="mt-3">
          <h3 className="fa-titulo h5">Pedido {pedido.id}</h3>
          <p role="status">Estado: {etiquetas[pedido.estado]}</p>
          {destino && (
            <button
              type="button"
              className="btn btn-fa rounded-pill"
              disabled={pendiente !== null}
              onClick={() => void avanzar(destino)}
            >
              Marcar como {destino}
            </button>
          )}
        </div>
      )}
    </section>
  )
}
