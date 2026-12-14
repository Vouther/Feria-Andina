import type { Producto } from './producto'
import estilos from './TarjetaProducto.module.css'

const precioEnPesos = new Intl.NumberFormat('es-AR', {
  style: 'currency',
  currency: 'ARS',
})

const fotosDemostracion = new Map([
  ['Quinoa andina', 'quinoa.jpg'],
  ['Amaranto inflado', 'amaranto.jpg'],
  ['Maíz morado', 'maiz.jpg'],
  ['Miel de altura', 'miel.jpg'],
  ['Porotos pallares', 'pallares.jpg'],
  ['Harina de algarroba', 'algarroba.jpg'],
])

/**
 * Muestra el precio y la disponibilidad de un producto.
 * @example <TarjetaProducto producto={{ id: '21', nombre: 'Quinoa', precio: '1250.50', stock: 8 }} />
 */
export function TarjetaProducto({
  producto,
  alAgregar,
}: {
  producto: Producto
  alAgregar?: (producto: Producto) => void
}) {
  const foto = fotosDemostracion.get(producto.nombre)
  const disponibilidad =
    producto.stock === null
      ? 'Stock no informado'
      : producto.stock === 0
        ? 'Sin stock'
        : `Stock disponible: ${producto.stock}`

  return (
    <article className={`card fa-superficie h-100 ${estilos.tarjeta}`}>
      {foto && (
        <img
          className={estilos.foto}
          src={`/imagenes/catalogo/${foto}`}
          alt=""
          width="600"
          height="400"
          loading="lazy"
        />
      )}
      <div className="card-body d-flex flex-column align-items-start gap-2">
        <h3 className={estilos.nombre}>{producto.nombre}</h3>
        <p className={estilos.precio}>
          {precioEnPesos.format(Number(producto.precio))}
        </p>
        <p
          className={`mt-auto mb-0 ${estilos.disponibilidad} ${producto.stock !== null && producto.stock > 0 ? estilos.disponible : ''}`}
        >
          {disponibilidad}
        </p>
        {alAgregar && (
          <button
            type="button"
            className="btn btn-fa rounded-pill"
            aria-label={'Agregar ' + producto.nombre + ' al carrito'}
            disabled={producto.stock === null || producto.stock === 0}
            onClick={() => alAgregar(producto)}
          >
            Agregar al carrito
          </button>
        )}
      </div>
    </article>
  )
}
