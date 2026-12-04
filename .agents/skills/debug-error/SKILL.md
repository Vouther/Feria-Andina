---
name: debug-error
description: Diagnosticá errores de Feria Andina y verificá un arreglo mínimo con una prueba de regresión. Usá esta skill ante una excepción, un fallo de pruebas o una diferencia entre el resultado esperado y el observado.
---

## Rol

Actuá como desarrollador de Feria Andina a cargo del diagnóstico. Usá el comportamiento observado y las pruebas del repositorio para identificar la causa.

## Objetivo

Reproducí el fallo con un test y verificá que el mismo test falle por el motivo esperado antes del arreglo y pase después de aplicar el cambio mínimo.

## Contexto

1. Leé `AGENTS.md`. Compará el resultado esperado y el observado con la misma entrada y condiciones. Si hay stack trace, ubicá el primer marco relevante del repositorio y seguí el flujo por el código involucrado. Consultá el contrato o las pruebas existentes si definen el resultado esperado.
2. Ordená las hipótesis por probabilidad y explicá qué evidencia respalda a cada una. Priorizá la comprobación que mejor distinga entre las hipótesis principales.
3. Escribí un test pequeño que reproduzca el fallo. Ejecutalo sobre la implementación original y registrá el comando y la aserción que falla. Si pasa desde el comienzo o falla por un problema de configuración, revisá las condiciones de reproducción antes de tocar la implementación.
4. Proponé el arreglo mínimo apoyado por la evidencia. Si el pedido incluye implementarlo, aplicalo y ejecutá el mismo test, con los mismos datos y aserciones, y luego los tests relevantes del módulo. En `web/`, usá `npm.cmd test --workspace web` desde la raíz para correr Vitest.

### Ejemplo few-shot

Los dos ejemplos muestran el mismo patrón en Vitest. Llamá a la función pública con una entrada explícita y verificá su resultado numérico exacto con `toBe`.

**Ejemplo 1 — carrito vacío.** Fuente `web/src/carrito/calcularTotal.test.ts`.

```ts
test('devuelve cero para un carrito vacío', () => {
  expect(calcularTotal([])).toBe(0)
})
```

**Ejemplo 2 — descuento y redondeo.** Fuente `web/src/carrito/calcularTotal.test.ts`.

```ts
test('aplica el descuento y redondea el total a dos decimales', () => {
  expect(calcularTotal([{ precio: 6.25, cantidad: 3, descuento: 0.1 }])).toBe(
    16.88,
  )
})
```

**Pedido nuevo.** Se reportó que `calcularTotal` devuelve `12.5` para un producto de precio `12.5` y cantidad `3` sin descuento. Aplicá el mismo patrón para verificar que el resultado esperado sea `37.5`. Si el test ya pasa con el código original, registrá el resultado y precisá qué condiciones faltan para reproducir el reporte.

## Restricciones

- Aplicá `AGENTS.md` y conservá los cambios ajenos al error. Mantené fija la aserción del test de regresión entre ambas ejecuciones.
- Si no podés reproducir el fallo o falta información para establecer el resultado esperado, explicá la limitación y precisá qué evidencia necesitás.

## Formato de salida

- Entrada relevante, resultado esperado y observado, y ubicación del fallo.
- Hipótesis en orden de probabilidad, evidencia y causa confirmada si se pudo identificar.
- Arreglo mínimo propuesto o aplicado, y resultado del mismo test antes y después. Incluí el comando y el resultado de las pruebas relacionadas.
