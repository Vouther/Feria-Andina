import type { Producto } from './producto'
import estilos from './TarjetaProducto.module.css'

const precioEnPesos = new Intl.NumberFormat('es-AR', {
  style: 'currency',
  currency: 'ARS',
})

/**
 * Muestra el precio y la disponibilidad de un producto.
 * @example <TarjetaProducto producto={{ id: '21', nombre: 'Quinoa', precio: '1250.50', stock: 8 }} />
 */
export function TarjetaProducto({ producto }: { producto: Producto }) {
  return (
    <article className={estilos.tarjeta}>
      <h3 className={estilos.nombre}>{producto.nombre}</h3>
      <p className={estilos.precio}>
        {precioEnPesos.format(Number(producto.precio))}
      </p>
      <p className={estilos.disponibilidad}>
        {producto.stock === null
          ? 'Stock no informado'
          : producto.stock === 0
            ? 'Sin stock'
            : `Stock disponible: ${producto.stock}`}
      </p>
    </article>
  )
}
