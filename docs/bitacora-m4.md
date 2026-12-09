# Bitácora M4 · Calidad antes del deploy

## Tests

- **Regla elegida:** `calcularTotal` acepta descuentos entre `0` y `1`, inclusive. Fuera de ese rango lanza `Error('Descuento inválido')`. El total se redondea a dos decimales después de sumar todas las líneas. [Pruebas del carrito](../web/src/carrito/calcularTotal.test.ts).
- **Casos borde de la IA (✅ validados / ❌ descartados):**

| Veredicto                              | Entrada                                                                 | Resultado esperado                                                                                                          |
| -------------------------------------- | ----------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| ✅ Validado                            | Precio `100`, cantidad `1`, descuento `-0.0001`                         | `Error('Descuento inválido')`. Antes del arreglo devolvía `100.01`.                                                         |
| ✅ Validado                            | Precio `100`, cantidad `1`, descuento `0`                               | `100`, sin descuento.                                                                                                       |
| ✅ Validado                            | Precio `100`, cantidad `1`, descuento `0.0001`                          | `99.99`.                                                                                                                    |
| ✅ Validado                            | Precio `100`, cantidad `1`, descuento `0.9999`                          | `0.01`.                                                                                                                     |
| ✅ Validado                            | Precio `100`, cantidad `1`, descuento `1`                               | `0`, descuento del 100 %.                                                                                                   |
| ✅ Validado                            | Precio `100`, cantidad `1`, descuento `1.0001`                          | `Error('Descuento inválido')`. Antes del arreglo devolvía `-0.01`.                                                          |
| ✅ Validado                            | Dos líneas de precio `1.01`, cantidad `1` y descuento `0.5` cada una    | `1.01`. Redondear las líneas por separado habría dado `1.02`.                                                               |
| ❌ Fuera del alcance del test unitario | Descuento enviado como cadena                                           | `calcularTotal` recibe un descuento numérico. La validación del formato corresponde al punto de entrada que recibe el dato. |
| ❌ Descartado                          | Esperar `409` en `POST /api/pedidos` porque la cantidad supera el stock | El contrato controla el stock insuficiente al confirmar mediante `PATCH /api/pedidos/:id/estado`.                           |

**Integración de pedidos.** No hay resultados de ejecución para estos tres casos. El módulo de pedidos y la base de prueba aislada siguen pendientes. [Contrato de pedidos](api-pedidos.md).

| Caso                                | Resultado del ejercicio                                                                                                                                                                      |
| ----------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `POST` válido, con stock suficiente | **Pendiente de verificar.** Se espera `201` y un pedido en `pendiente_confirmacion`.                                                                                                         |
| `POST` con entrada inválida         | **Pendiente de verificar.** Se espera `400` con `{"error":"Solicitud inválida"}`.                                                                                                            |
| Stock insuficiente                  | Se descartó esperar `409` en `POST`. **Pendiente de verificar** el `409` con `{"error":"Stock insuficiente"}` al confirmar por `PATCH`, con el pedido aún pendiente y el inventario intacto. |

- **Qué mostró la cobertura:** `calcularTotal.ts` tenía 100 % de líneas (`7/7`) y ramas (`3/3`) antes del cambio, aunque faltaba probar el rechazo de descuentos fuera de rango. Después del arreglo quedó en 100 % de líneas (`9/9`) y ramas (`7/7`). La suite web pasó de 10 a 17 tests aprobados. En la API, la medición inicial dio **84,62 % de líneas y 90,48 % de ramas** con 6 tests. La medición de cierre dio **90,68 % de líneas y 92,59 % de ramas** con 8 tests. La prueba de seguridad cubrió el `503` de productos que antes faltaba. El `503` de cooperativas sigue sin cobertura.

```powershell
npm.cmd test --workspace web -- --coverage.enabled --coverage.reporter=text --coverage.include=src/carrito/calcularTotal.ts
node --test --experimental-test-coverage 'api/src/**/*.test.ts'
```

## Refactors

| Smell                                                                  | Archivo                                           | Commit                                                              |
| ---------------------------------------------------------------------- | ------------------------------------------------- | ------------------------------------------------------------------- |
| Respuesta `400` duplicada en la validación de los parámetros           | [rutas.ts](../api/src/modulos/productos/rutas.ts) | `ab2eb32` · `refactor(api): unificar validaciones de productos`     |
| Cálculo del desplazamiento y consulta SQL mezclados con el manejo HTTP | [rutas.ts](../api/src/modulos/productos/rutas.ts) | `6614893` · `refactor(api): separar consulta paginada de productos` |

Verifiqué ambos hashes en el historial de Git. `node --test api/src/modulos/productos/rutas.test.ts` pasó **5 de 5** antes de editar y después de cada commit, con los mismos tests. Al terminar, `npm.cmd test --workspace api` pasó **6 de 6**. También comprobé la prioridad del error de validación y el `503` con una falla simulada de PostgreSQL.

## Seguridad

- **npm audit:** `npm.cmd audit --json` sobre el lockfile raíz reportó **0 vulnerabilidades** y ninguna actualización propuesta. El escaneo de archivos versionados y 15 commits encontró credenciales de PostgreSQL de desarrollo en `api/src/infraestructura/base-datos.ts` y `compose.yaml`, presentes desde `851169f78a79`. El commit llegó a `origin/main`. No se confirmaron credenciales de servicios externos.
- **Vulnerabilidad corregida (OWASP A09:2025, registro y alertas de seguridad):** `GET /api/productos` enviaba el objeto completo de error de PostgreSQL al log. Se reemplazó por un mensaje fijo y se conservó el `503` con el cuerpo público acordado. [Ruta corregida](../api/src/modulos/productos/rutas.ts).
- **Test que lo demuestra:** «devuelve 503 sin registrar los detalles del error de PostgreSQL», en [rutas.test.ts](../api/src/modulos/productos/rutas.test.ts). Antes del arreglo, la aserción HTTP pasó, pero la aserción del registro falló: recibió **2 argumentos** en vez de **1** porque se pasaba el objeto de error. Después del arreglo, la misma prueba pasó **1 de 1** y la suite de la API pasó **7 de 7**.
- **Corrección adicional (OWASP A02:2025, configuración insegura):** se rotó la contraseña local publicada, se retiraron los valores incrustados de la configuración vigente y se guardó la nueva credencial cifrada en el perfil de Windows. Compose la monta como secreto. PostgreSQL rechazó la anterior con `28P01` y aceptó la nueva. Se conservaron 2 cooperativas y 6 productos. [Configuración de conexión](../api/src/infraestructura/base-datos.ts) · [Compose](../compose.yaml).
- **Regresión de configuración:** «la conexión local acepta la contraseña externa sin usar una URI versionada», en [base-datos.test.ts](../api/src/infraestructura/base-datos.test.ts). Antes falló la aserción que exigía que la conexión local no usara una URI fija. Después pasó la misma prueba **1 de 1**. La suite de API pasó **8 de 8**, y con PostgreSQL real salud y catálogo respondieron `200`.

```powershell
node --test --test-name-pattern 'sin registrar' api/src/modulos/productos/rutas.test.ts
node --test api/src/infraestructura/base-datos.test.ts
npm.cmd test --workspace api
```
