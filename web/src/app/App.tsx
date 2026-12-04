import { useState } from 'react'
import type { SubmitEvent } from 'react'
import { Catalogo } from '../modulos/catalogo/Catalogo'
import { EstadoServicios } from '../modulos/salud/EstadoServicios'

export function App() {
  const [cooperativaId, seleccionarCooperativa] = useState<number | null>(null)

  function mostrarCatalogo(evento: SubmitEvent<HTMLFormElement>) {
    evento.preventDefault()
    const datos = new FormData(evento.currentTarget)
    const id = Number(datos.get('cooperativaId'))

    if (Number.isSafeInteger(id) && id > 0) seleccionarCooperativa(id)
  }

  return (
    <main>
      <h1>Feria Andina</h1>
      <EstadoServicios />
      <form onSubmit={mostrarCatalogo}>
        <label>
          ID de cooperativa{' '}
          <input
            name="cooperativaId"
            type="number"
            min={1}
            max={Number.MAX_SAFE_INTEGER}
            required
          />
        </label>{' '}
        <button type="submit">Ver catálogo</button>
      </form>
      {cooperativaId !== null && <Catalogo cooperativaId={cooperativaId} />}
    </main>
  )
}
