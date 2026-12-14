import { useState } from 'react'
import type { FormEvent } from 'react'
import type { Producto } from './producto'

type EstadoGestion =
  | { tipo: 'inicial' | 'guardando' }
  | { tipo: 'listo' | 'error'; mensaje: string }

type DatosProducto = Partial<Pick<Producto, 'nombre' | 'precio' | 'stock'>>

async function escribirProducto(
  metodo: 'POST' | 'PATCH' | 'DELETE',
  id: string | undefined,
  datos?: DatosProducto,
) {
  const ruta = id
    ? '/api/productos/' + encodeURIComponent(id)
    : '/api/productos'
  const respuesta = await fetch(ruta, {
    method: metodo,
    credentials: 'same-origin',
    ...(datos && {
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(datos),
    }),
  })
  if (respuesta.ok) return
  const contenido: unknown = await respuesta.json().catch(() => null)
  if (
    contenido &&
    typeof contenido === 'object' &&
    'error' in contenido &&
    typeof contenido.error === 'string'
  )
    throw new Error(contenido.error)
  throw new Error('No se pudo guardar el cambio.')
}

export function GestionProductos({
  productos,
  alGuardar,
}: {
  productos: Producto[]
  alGuardar: () => void
}) {
  const [productoId, seleccionar] = useState('')
  const [confirmarBaja, pedirConfirmacion] = useState(false)
  const [estado, guardarEstado] = useState<EstadoGestion>({ tipo: 'inicial' })
  const producto = productos.find((actual) => actual.id === productoId)
  const ocupado = estado.tipo === 'guardando'

  async function ejecutar(
    metodo: 'POST' | 'PATCH' | 'DELETE',
    datos?: DatosProducto,
  ) {
    if (ocupado) return
    guardarEstado({ tipo: 'guardando' })
    try {
      await escribirProducto(metodo, producto?.id, datos)
      seleccionar('')
      pedirConfirmacion(false)
      guardarEstado({
        tipo: 'listo',
        mensaje:
          metodo === 'DELETE'
            ? 'Producto dado de baja.'
            : metodo === 'PATCH'
              ? 'Producto actualizado.'
              : 'Producto publicado.',
      })
      alGuardar()
      return true
    } catch (error) {
      guardarEstado({
        tipo: 'error',
        mensaje:
          error instanceof Error
            ? error.message
            : 'No se pudo guardar el cambio.',
      })
    }
  }

  function guardar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault()
    const formulario = evento.currentTarget
    const datos = new FormData(formulario)
    const nombre = String(datos.get('nombre') ?? '').trim()
    const precio = /^([0-9]{1,10})(?:[.,]([0-9]{1,2}))?$/.exec(
      String(datos.get('precio') ?? '').trim(),
    )
    const stock = String(datos.get('stock') ?? '').trim()
    if (!nombre || !precio) {
      guardarEstado({
        tipo: 'error',
        mensaje: 'Ingresá un nombre y un precio válido.',
      })
      return
    }
    const valores = {
      nombre,
      precio: precio[1] + '.' + (precio[2] ?? '').padEnd(2, '0'),
      stock: stock === '' ? null : Number(stock),
    }
    const cambios: DatosProducto = producto
      ? {
          ...(producto.nombre !== valores.nombre && { nombre: valores.nombre }),
          ...(producto.precio !== valores.precio && { precio: valores.precio }),
          ...(producto.stock !== valores.stock && { stock: valores.stock }),
        }
      : valores
    if (!Object.keys(cambios).length) {
      guardarEstado({ tipo: 'listo', mensaje: 'No hay cambios para guardar.' })
      return
    }
    void ejecutar(producto ? 'PATCH' : 'POST', cambios).then((guardado) => {
      if (guardado) formulario.reset()
    })
  }

  return (
    <section
      className="fa-superficie p-3 mb-3"
      aria-labelledby="titulo-gestion-productos"
    >
      <h3 id="titulo-gestion-productos" className="fa-titulo h5">
        Gestionar productos
      </h3>
      <label className="form-label" htmlFor="producto-gestion">
        Producto
      </label>
      <select
        className="form-select mb-3"
        id="producto-gestion"
        disabled={ocupado}
        value={producto?.id ?? ''}
        onChange={(evento) => {
          seleccionar(evento.target.value)
          pedirConfirmacion(false)
          guardarEstado({ tipo: 'inicial' })
        }}
      >
        <option value="">Nuevo producto</option>
        {productos.map((actual) => (
          <option key={actual.id} value={actual.id}>
            {actual.nombre}
          </option>
        ))}
      </select>
      <form key={producto?.id ?? 'nuevo'} onSubmit={guardar}>
        <fieldset disabled={ocupado} className="row g-3 align-items-end">
          <div className="col-12 col-sm-4">
            <label className="form-label" htmlFor="producto-nombre">
              Nombre
            </label>
            <input
              className="form-control"
              id="producto-nombre"
              name="nombre"
              defaultValue={producto?.nombre}
              required
            />
          </div>
          <div className="col-12 col-sm-4">
            <label className="form-label" htmlFor="producto-precio">
              Precio en ARS
            </label>
            <input
              className="form-control"
              id="producto-precio"
              name="precio"
              inputMode="decimal"
              defaultValue={producto?.precio}
              required
            />
          </div>
          <div className="col-12 col-sm-4">
            <label className="form-label" htmlFor="producto-stock">
              Stock
            </label>
            <input
              className="form-control"
              id="producto-stock"
              name="stock"
              type="number"
              min={0}
              max={2147483647}
              defaultValue={producto?.stock ?? ''}
              placeholder="Sin informar"
            />
          </div>
          <div className="col-12 d-flex flex-wrap gap-2">
            <button type="submit" className="btn btn-fa rounded-pill">
              {producto ? 'Guardar cambios' : 'Publicar producto'}
            </button>
            {producto && !confirmarBaja && (
              <button
                type="button"
                className="btn btn-outline-danger"
                onClick={() => pedirConfirmacion(true)}
              >
                Dar de baja
              </button>
            )}
            {producto && confirmarBaja && (
              <>
                <button
                  type="button"
                  className="btn btn-danger"
                  onClick={() => void ejecutar('DELETE')}
                >
                  Confirmar baja
                </button>
                <button
                  type="button"
                  className="btn btn-outline-secondary"
                  onClick={() => pedirConfirmacion(false)}
                >
                  Cancelar
                </button>
              </>
            )}
          </div>
        </fieldset>
      </form>
      {ocupado && (
        <p role="status" className="mt-2 mb-0">
          Guardando…
        </p>
      )}
      {estado.tipo === 'listo' && (
        <p role="status" className="mt-2 mb-0">
          {estado.mensaje}
        </p>
      )}
      {estado.tipo === 'error' && (
        <p role="alert" className="mt-2 mb-0 text-danger">
          {estado.mensaje}
        </p>
      )}
    </section>
  )
}
