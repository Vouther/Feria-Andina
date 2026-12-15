const estadosPedido = [
  'pendiente_confirmacion',
  'confirmado',
  'preparado',
  'entregado',
  'rechazado',
] as const
type EstadoPedido = (typeof estadosPedido)[number]

interface EstadoDePedido {
  id: string
  estado: EstadoPedido
}

export interface PedidoCarrito extends EstadoDePedido {
  cooperativaId: string
  total: string
}

interface GrupoFallido {
  cooperativaId: string
  error: string
}

export interface GrupoPedido {
  cooperativaId: string
  productos: { productoId: string; cantidad: number }[]
}

function esEstadoPedido(valor: unknown): valor is EstadoDePedido {
  return (
    !!valor &&
    typeof valor === 'object' &&
    'id' in valor &&
    typeof valor.id === 'string' &&
    'estado' in valor &&
    estadosPedido.some((estado) => estado === valor.estado)
  )
}

function esPedido(valor: unknown): valor is PedidoCarrito {
  return (
    esEstadoPedido(valor) &&
    'cooperativaId' in valor &&
    typeof valor.cooperativaId === 'string' &&
    'total' in valor &&
    typeof valor.total === 'string' &&
    /^[0-9]+\.[0-9]{2}$/.test(valor.total)
  )
}

function esGrupoFallido(valor: unknown): valor is GrupoFallido {
  return (
    !!valor &&
    typeof valor === 'object' &&
    'cooperativaId' in valor &&
    typeof valor.cooperativaId === 'string' &&
    'error' in valor &&
    typeof valor.error === 'string'
  )
}

function mensajeError(cuerpo: unknown): string {
  if (
    cuerpo &&
    typeof cuerpo === 'object' &&
    'error' in cuerpo &&
    typeof cuerpo.error === 'string'
  )
    return cuerpo.error
  return 'No se pudo procesar el pedido. Volvé a intentar.'
}

export async function enviarCarrito(
  cooperativas: GrupoPedido[],
): Promise<{ pedidos: PedidoCarrito[]; fallidos: GrupoFallido[] }> {
  const respuesta = await fetch('/api/pedidos', {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ cooperativas }),
  })
  const cuerpo: unknown = await respuesta.json().catch(() => null)
  if (
    cuerpo &&
    typeof cuerpo === 'object' &&
    'fallidos' in cuerpo &&
    Array.isArray(cuerpo.fallidos) &&
    cuerpo.fallidos.every(esGrupoFallido)
  ) {
    if (respuesta.status === 404)
      return { pedidos: [], fallidos: cuerpo.fallidos }
    if (
      respuesta.status === 201 &&
      'pedidos' in cuerpo &&
      Array.isArray(cuerpo.pedidos) &&
      cuerpo.pedidos.every(esPedido)
    )
      return { pedidos: cuerpo.pedidos, fallidos: cuerpo.fallidos }
  }
  throw new Error(mensajeError(cuerpo))
}

export async function confirmarPedidoWeb(id: string): Promise<EstadoDePedido> {
  const respuesta = await fetch(
    '/api/pedidos/' + encodeURIComponent(id) + '/confirmacion',
    {
      method: 'POST',
      credentials: 'same-origin',
    },
  )
  const cuerpo: unknown = await respuesta.json().catch(() => null)
  if (respuesta.ok && esEstadoPedido(cuerpo) && cuerpo.id === id) return cuerpo
  throw new Error(mensajeError(cuerpo))
}

export async function consultarPedidoWeb(id: string): Promise<PedidoCarrito> {
  const respuesta = await fetch('/api/pedidos/' + encodeURIComponent(id), {
    credentials: 'same-origin',
  })
  const cuerpo: unknown = await respuesta.json().catch(() => null)
  if (respuesta.ok && esPedido(cuerpo) && cuerpo.id === id) return cuerpo
  throw new Error(mensajeError(cuerpo))
}

export type DestinoPedido = 'preparado' | 'entregado'

export async function avanzarPedidoWeb(
  id: string,
  estado: DestinoPedido,
): Promise<EstadoDePedido> {
  const respuesta = await fetch(
    '/api/pedidos/' + encodeURIComponent(id) + '/estado',
    {
      method: 'PATCH',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ estado }),
    },
  )
  const cuerpo: unknown = await respuesta.json().catch(() => null)
  if (
    respuesta.ok &&
    esEstadoPedido(cuerpo) &&
    cuerpo.id === id &&
    cuerpo.estado === estado
  )
    return cuerpo
  throw new Error(mensajeError(cuerpo))
}
