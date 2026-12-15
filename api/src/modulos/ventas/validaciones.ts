export function esMes(valor: unknown): valor is string {
  return (
    typeof valor === 'string' &&
    /^(?!0000)[0-9]{4}-(0[1-9]|1[0-2])$/.test(valor)
  )
}
