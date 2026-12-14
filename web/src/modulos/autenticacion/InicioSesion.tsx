import { useState } from 'react'
import type { FormEvent } from 'react'

type EstadoInicio =
  | { estado: 'inicial' | 'enviando' }
  | { estado: 'autenticado'; rol: 'comprador' | 'cooperativa' }
  | { estado: 'error'; mensaje: string }

export function InicioSesion({
  alAutenticar,
}: {
  alAutenticar?: (
    cooperativaId: string | null,
    rol: 'comprador' | 'cooperativa',
  ) => void
} = {}) {
  const [inicio, actualizarInicio] = useState<EstadoInicio>({
    estado: 'inicial',
  })

  async function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault()
    if (inicio.estado === 'enviando') return
    const formulario = evento.currentTarget
    const { correo, contrasena } = Object.fromEntries(new FormData(formulario))
    actualizarInicio({ estado: 'enviando' })

    try {
      const respuesta = await fetch('/api/auth/login', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ correo, contrasena }),
      })
      const datos: unknown = await respuesta.json()
      if (!respuesta.ok) {
        if (
          datos &&
          typeof datos === 'object' &&
          'error' in datos &&
          typeof datos.error === 'string'
        ) {
          actualizarInicio({ estado: 'error', mensaje: datos.error })
          return
        }
        throw new Error('Respuesta de error inválida')
      }
      if (
        !datos ||
        typeof datos !== 'object' ||
        !('rol' in datos) ||
        (datos.rol !== 'comprador' && datos.rol !== 'cooperativa')
      ) {
        throw new Error('Respuesta de inicio de sesión inválida')
      }
      formulario.reset()
      actualizarInicio({ estado: 'autenticado', rol: datos.rol })
      const cooperativaId =
        datos.rol === 'cooperativa' &&
        'cooperativaId' in datos &&
        typeof datos.cooperativaId === 'string'
          ? datos.cooperativaId
          : null
      alAutenticar?.(cooperativaId, datos.rol)
    } catch {
      actualizarInicio({
        estado: 'error',
        mensaje: 'No se pudo iniciar sesión. Volvé a intentar.',
      })
    }
  }

  return (
    <section
      id="sesion"
      aria-labelledby="titulo-sesion"
      className="fa-superficie p-3 p-sm-4 mt-4"
    >
      <h2 id="titulo-sesion" className="fa-titulo h4">
        Iniciar sesión
      </h2>
      {inicio.estado === 'autenticado' ? (
        <p role="status">
          Sesión iniciada como{' '}
          {inicio.rol === 'cooperativa' ? 'cooperativa' : 'comprador'}.
        </p>
      ) : (
        <form
          onSubmit={(evento) => void enviar(evento)}
          className="row g-3 align-items-end"
        >
          <div className="col-12 col-md-4">
            <label className="form-label" htmlFor="correo-sesion">
              Correo electrónico
            </label>
            <input
              className="form-control"
              id="correo-sesion"
              name="correo"
              type="email"
              autoComplete="username"
              maxLength={254}
              required
            />
          </div>
          <div className="col-12 col-md-4">
            <label className="form-label" htmlFor="contrasena-sesion">
              Contraseña
            </label>
            <input
              className="form-control"
              id="contrasena-sesion"
              name="contrasena"
              type="password"
              autoComplete="current-password"
              required
            />
          </div>
          <div className="col-auto">
            <button
              className="btn btn-fa rounded-pill"
              disabled={inicio.estado === 'enviando'}
              type="submit"
            >
              {inicio.estado === 'enviando' ? 'Ingresando…' : 'Ingresar'}
            </button>
          </div>
          {inicio.estado === 'error' && (
            <p className="text-danger mb-0" role="alert">
              {inicio.mensaje}
            </p>
          )}
        </form>
      )}
    </section>
  )
}
