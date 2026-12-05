export interface Cooperativa {
  id: string
  nombre: string
  activa: boolean
}

function esCooperativa(valor: unknown): valor is Cooperativa {
  return (
    typeof valor === 'object' &&
    valor !== null &&
    'id' in valor &&
    typeof valor.id === 'string' &&
    /^\d+$/.test(valor.id) &&
    Number.isSafeInteger(Number(valor.id)) &&
    Number(valor.id) > 0 &&
    'nombre' in valor &&
    typeof valor.nombre === 'string' &&
    'activa' in valor &&
    typeof valor.activa === 'boolean'
  )
}

export async function consultarCooperativas(
  signal: AbortSignal,
): Promise<Cooperativa[]> {
  const respuesta = await fetch('/api/cooperativas', { signal })
  if (!respuesta.ok) throw new Error('No se pudieron cargar las cooperativas')

  const datos: unknown = await respuesta.json()
  if (
    typeof datos !== 'object' ||
    datos === null ||
    !('cooperativas' in datos) ||
    !Array.isArray(datos.cooperativas) ||
    !datos.cooperativas.every(esCooperativa)
  ) {
    throw new Error('La respuesta de cooperativas no tiene el formato esperado')
  }

  return datos.cooperativas
}
