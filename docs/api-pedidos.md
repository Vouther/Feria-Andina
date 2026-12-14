# Modelo de datos y contrato REST · Pedidos del MVP

El carrito genera **un pedido por cooperativa**, asociado al usuario que realiza la compra. Cada pedido tiene una sola línea por producto y usa cantidades enteras. Todos los importes se expresan en pesos argentinos (ARS).

Pagos y envíos quedan fuera del MVP de pedidos descrito en este documento.

Este diseño sigue el [brief de Feria Andina](brief-feria-andina.md). Cubre el armado y la confirmación del comprador (RF3), el avance del pedido por parte de la cooperativa (RF4) y los datos de entrega que necesita el panel de ventas (RF5). La confirmación de RF3 y los contratos de RF4 y RF5 están en [OpenAPI](openapi.yaml) y siguen pendientes de implementación.

## Modelo de datos

### Entidades

| Entidad           | Campos principales                                                                                                               | Clave primaria              | Claves foráneas y restricciones                                                                                                                                                                                                                                                        |
| ----------------- | -------------------------------------------------------------------------------------------------------------------------------- | --------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `cooperativas`    | `id`, `nombre`, `activa`                                                                                                         | `id`                        | Nombre obligatorio y no vacío.                                                                                                                                                                                                                                                         |
| `productos`       | `id`, `cooperativa_id`, `nombre`, `precio_lista_actual`, `activo`, `stock`                                                       | `id`                        | `cooperativa_id` referencia a `cooperativas.id`. Precio de lista no negativo. `stock` admite un entero no negativo o `null` cuando no está informado. Se restringe el borrado de productos incluidos en pedidos.                                                                       |
| `pedidos`         | `id`, `usuario_id`, `cooperativa_id`, `creado_en`, `estado`, `entregado_en`                                                      | `id`                        | `usuario_id` referencia a `usuarios.id` y `cooperativa_id` a `cooperativas.id`. Ambos son obligatorios. Cada pedido tiene al menos una línea y comienza en `pendiente_confirmacion`. `entregado_en` es un `timestamptz` obligatorio en estado `entregado` y nulo en los demás estados. |
| `detalle_pedidos` | `pedido_id`, `producto_id`, `cooperativa_id`, `cantidad`, `precio_lista_unitario`, `descuento_aplicado`, `precio_unitario_final` | `pedido_id` + `producto_id` | `pedido_id` + `cooperativa_id` referencia a `pedidos` y `producto_id` + `cooperativa_id` a `productos`. La cantidad es un entero mayor a cero. El descuento va de `0` a `1`, con `0` cuando no hay descuento.                                                                          |

Las claves foráneas compuestas del detalle garantizan que el pedido y el producto pertenezcan a la misma cooperativa. En PostgreSQL, cada par referenciado de `id` y `cooperativa_id` debe ser único en su tabla.

PostgreSQL genera `pedidos.id` como `bigint` de identidad. La API lo representa como cadena decimal de `"1"` a `"9223372036854775807"`, inclusive, sin ceros iniciales, signos ni espacios. `detalle_pedidos.pedido_id` referencia esa clave con el mismo tipo.

### Relaciones

- Un usuario puede tener cero o muchos pedidos. Cada pedido pertenece a un usuario.
- Una cooperativa puede tener cero o muchos productos y pedidos. Cada producto y cada pedido pertenecen a una sola cooperativa.
- Un pedido contiene una o más líneas. Cada línea pertenece a un pedido y referencia a un producto. Un producto puede aparecer en varios pedidos.

### Precios y redondeo

Cada línea conserva el precio de lista unitario, el descuento aplicado como proporción y el precio unitario final de la compra. Los importes se guardan como decimales exactos, con la precisión necesaria para conservar el resultado del descuento. Los cambios posteriores en el catálogo no modifican esos valores históricos.

El subtotal de una línea se calcula multiplicando la cantidad por el precio unitario final. El total se obtiene sumando esos subtotales y redondeando **una sola vez, a dos decimales, al final de cada pedido**. Por ejemplo, tres unidades de ARS 10,01 con un descuento de `0,5` dan un subtotal de ARS 15,015 y un total de ARS 15,02.

### Creación y fallos parciales

Cada pedido se guarda con sus líneas en una transacción independiente. Si falla la creación del pedido de una cooperativa, se revierte ese pedido y se conservan los que se crearon correctamente. El resultado del carrito informa los pedidos creados y las cooperativas para las que falló la operación.

Un producto con `stock: null` impide crear el pedido de su cooperativa. La creación de un pedido en `pendiente_confirmacion` deja el inventario intacto. Cuando el comprador confirma su pedido, se verifica que todos los productos tengan stock informado y suficiente. Se admite una cantidad igual al stock disponible. La verificación, el descuento de inventario y el cambio de estado se ejecutan en una misma transacción. Si algún producto no cumple la condición, el pedido sigue en `pendiente_confirmacion` y el inventario queda intacto.

### Estados y permisos

| Estado                   | Significado                                                              | Transición y quién puede realizarla                                                                                                                                 |
| ------------------------ | ------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pendiente_confirmacion` | Estado inicial, a la espera de la confirmación del comprador.            | A `confirmado` por el comprador titular. A `rechazado` por el administrador de la cooperativa mientras el pedido sigue pendiente, según la regla previa del diseño. |
| `confirmado`             | El comprador confirmó el pedido. La cooperativa lo ve como **Recibido**. | A `preparado` por el administrador de esa cooperativa.                                                                                                              |
| `preparado`              | La cooperativa terminó de preparar el pedido.                            | A `entregado` por el administrador de esa cooperativa.                                                                                                              |
| `entregado`              | La cooperativa registró la entrega.                                      | Estado final.                                                                                                                                                       |
| `rechazado`              | La cooperativa rechazó el pedido antes de la confirmación.               | Estado final.                                                                                                                                                       |

El comprador puede crear, consultar y confirmar sus propios pedidos. El administrador puede consultar los pedidos de su cooperativa y gestionar el avance operativo. A partir de la confirmación, se conservan las líneas, cantidades y precios. El estado solo avanza por la secuencia **Recibido → Preparado → Entregado**. Preparar y entregar dejan el inventario intacto.

El primer cambio a `entregado` registra `entregado_en` en la misma transacción. Si el administrador solicita otra vez el estado vigente `preparado` o `entregado`, la API devuelve `200` sin repetir efectos ni reemplazar la fecha de entrega.

### Datos para el panel de ventas

RF5 suma las cantidades de `detalle_pedidos` de los pedidos entregados de la cooperativa autenticada. Agrupa por producto y por mes de `entregado_en` en `America/Argentina/Buenos_Aires`. El período se consulta desde el inicio del primer mes hasta el inicio del mes siguiente al último, con el límite superior excluido. La fecha de creación del pedido no determina el mes de venta.

## Contrato de endpoints

Las operaciones requieren la sesión por cookie definida en [OpenAPI para RF1](openapi.yaml), pendiente de implementación. La API obtiene el `usuarioId`, el rol y la cooperativa del contexto autenticado en el servidor. Las escrituras requieren un encabezado `Origin` que coincida con el origen configurado de la web. Los identificadores se representan como cadenas. Los importes y descuentos se devuelven como cadenas decimales y `moneda` siempre es `ARS`.

La consulta, la confirmación y el avance del estado usan el mismo formato de ID de pedido. Antes de buscar el pedido en PostgreSQL, se valida la forma decimal y el rango exacto sin convertir el ID a `Number`. Si el ID es inválido se devuelve `400` con `{"error":"Identificador de pedido inválido"}`. Si es válido y el pedido no existe o queda fuera del alcance del usuario se devuelve `404` con `{"error":"Pedido no encontrado"}`.

| Operación                           | Método y ruta                        | Parámetros y body                                                                                                                                                                                                                                                                                              | Respuesta exitosa                                                                                                                                                                 |
| ----------------------------------- | ------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Crear pedidos desde el carrito      | `POST /api/pedidos`                  | Sin parámetros. Body JSON con `cooperativas`, una lista no vacía de grupos. Cada grupo tiene `cooperativaId` y una lista no vacía de `productos`. Cada producto tiene `productoId` y `cantidad`, un entero mayor a cero. Cada cooperativa aparece una sola vez y cada producto aparece una sola vez por grupo. | `201` si se creó por lo menos un pedido. Devuelve `pedidos` con los pedidos creados y `fallidos` con los grupos que fallaron. Si todos se crearon, `fallidos` es una lista vacía. |
| Consultar un pedido                 | `GET /api/pedidos/:id`               | `id` en la ruta. Sin body ni parámetros de consulta.                                                                                                                                                                                                                                                           | `200` con el pedido completo, sus líneas, precios históricos y total.                                                                                                             |
| Avanzar el estado operativo         | `PATCH /api/pedidos/:id/estado`      | `id` en la ruta. Body JSON con `estado` igual a `preparado` o `entregado`. Sin parámetros de consulta.                                                                                                                                                                                                         | `200` con `id` y `estado`.                                                                                                                                                        |
| Consultar ventas por producto y mes | `GET /api/ventas`                    | `desde` y `hasta` obligatorios en consulta con formato `YYYY-MM`, ambos inclusivos. Sin body.                                                                                                                                                                                                                  | `200` con `{ ventas: [...] }`. Cada fila contiene `mes`, `productoId`, `nombre` y `unidadesVendidas`. Devuelve `{ ventas: [] }` si no hay ventas en el período.                   |
| Confirmar un pedido                 | `POST /api/pedidos/:id/confirmacion` | `id` en la ruta. Sin body ni parámetros de consulta. Solo el comprador titular puede confirmar.                                                                                                                                                                                                                | `200` con `id` y `estado`. Después de confirmar por primera vez devuelve `confirmado`.                                                                                            |

Un reintento de confirmación devuelve `200` y el estado vigente si el pedido ya está `confirmado`, `preparado` o `entregado`, sin volver a descontar inventario. Esto también aplica a solicitudes concurrentes. La exposición HTTP del rechazo previo sigue pendiente. El `PATCH` de RF4 admite los destinos operativos que documenta OpenAPI.

Al crear los pedidos, la API valida que cada producto exista, pertenezca a la cooperativa indicada y tenga stock informado. Calcula los precios y descuentos con sus propios datos. Los elementos de `pedidos` tienen la misma forma que la respuesta de consulta. Cada elemento de `fallidos` contiene `cooperativaId`, `codigoHttp` y `error`.

Una vez procesados los grupos, `POST` devuelve `201` si se creó por lo menos un pedido y `404` si ninguno se creó. El HTTP de la respuesta describe el resultado del carrito. El `codigoHttp` incluido en `fallidos` indica el motivo de cada grupo.

La representación JSON usa `usuarioId`, `cooperativaId` y `creadoEn` para `usuario_id`, `cooperativa_id` y `creado_en`. Cada elemento de `lineas` expone `productoId`, `cantidad`, `precioListaUnitario`, `descuentoAplicado` y `precioUnitarioFinal`. La cabecera identifica el pedido y la cooperativa de esas líneas. `total` se calcula con las líneas y `moneda` se informa como valor fijo.

### Ejemplos JSON

#### Creación desde el carrito

Body de `POST /api/pedidos`.

```json
{
  "cooperativas": [
    {
      "cooperativaId": "coop-1",
      "productos": [{ "productoId": "prod-1", "cantidad": 3 }]
    },
    {
      "cooperativaId": "coop-2",
      "productos": [{ "productoId": "prod-2", "cantidad": 1 }]
    }
  ]
}
```

Respuesta `201` con un pedido creado y un grupo que falló.

```json
{
  "pedidos": [
    {
      "id": "42",
      "usuarioId": "usr-1",
      "cooperativaId": "coop-1",
      "creadoEn": "2026-12-04T19:30:00Z",
      "estado": "pendiente_confirmacion",
      "moneda": "ARS",
      "total": "15.02",
      "lineas": [
        {
          "productoId": "prod-1",
          "cantidad": 3,
          "precioListaUnitario": "10.01",
          "descuentoAplicado": "0.5",
          "precioUnitarioFinal": "5.005"
        }
      ]
    }
  ],
  "fallidos": [
    {
      "cooperativaId": "coop-2",
      "codigoHttp": 422,
      "error": "El producto no pertenece a la cooperativa"
    }
  ]
}
```

Respuesta `404` si ninguno de los grupos generó un pedido.

```json
{
  "error": "No se pudo crear ningún pedido",
  "fallidos": [
    {
      "cooperativaId": "coop-1",
      "codigoHttp": 404,
      "error": "El producto no existe. Revisá los ítems del pedido."
    },
    {
      "cooperativaId": "coop-2",
      "codigoHttp": 422,
      "error": "El producto no tiene stock informado. Revisá los ítems del pedido."
    }
  ]
}
```

#### Consulta por ID

Respuesta `200` de `GET /api/pedidos/42`.

```json
{
  "id": "42",
  "usuarioId": "usr-1",
  "cooperativaId": "coop-1",
  "creadoEn": "2026-12-04T19:30:00Z",
  "estado": "pendiente_confirmacion",
  "moneda": "ARS",
  "total": "15.02",
  "lineas": [
    {
      "productoId": "prod-1",
      "cantidad": 3,
      "precioListaUnitario": "10.01",
      "descuentoAplicado": "0.5",
      "precioUnitarioFinal": "5.005"
    }
  ]
}
```

#### Avance del estado operativo

Body de `PATCH /api/pedidos/42/estado`.

```json
{
  "estado": "preparado"
}
```

Respuesta `200`.

```json
{
  "id": "42",
  "estado": "preparado"
}
```

Respuesta `409` si se solicita `entregado` cuando el pedido todavía está en `confirmado`.

```json
{
  "error": "Transición de estado no permitida"
}
```

#### Confirmación del comprador

Respuesta `200` de `POST /api/pedidos/42/confirmacion`, solicitado sin cuerpo.

```json
{
  "id": "42",
  "estado": "confirmado"
}
```

Respuesta `409` si el pedido pendiente no se puede confirmar por falta de disponibilidad.

```json
{
  "error": "Stock insuficiente"
}
```

#### Ventas por producto y mes

Respuesta `200` de `GET /api/ventas?desde=2026-11&hasta=2026-11`.

```json
{
  "ventas": [
    {
      "mes": "2026-11",
      "productoId": "21",
      "nombre": "Quinoa",
      "unidadesVendidas": 8
    }
  ]
}
```

## Estructura en Express

El diseño sigue el patrón de `GET /api/salud`. `api/src/app.ts` monta el router del módulo con un prefijo y el router declara las rutas relativas. Para pedidos, el montaje previsto es `/api/pedidos`, antes del 404 general.

| Ubicación prevista                      | Responsabilidad                                                                                                                                                                                                                                                                                                       |
| --------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `api/src/app.ts`                        | Montar el router de pedidos bajo `/api/pedidos` y el de ventas bajo `/api` antes del manejador 404.                                                                                                                                                                                                                   |
| `api/src/modulos/pedidos/rutas.ts`      | Declarar `POST /`, `GET /:id`, `POST /:id/confirmacion` y `PATCH /:id/estado` mediante `Router()`. Aplicar autenticación, lectura de JSON donde corresponda, validación de entrada y control de acceso. Convertir el resultado al código HTTP y al cuerpo definidos en el contrato.                                   |
| `api/src/modulos/pedidos/`              | Crear cada pedido con sus líneas en una transacción independiente. Al confirmar, verificar el titular, el estado y el stock, y descontar inventario en la misma transacción. Al avanzar un pedido, verificar la cooperativa y el estado vigente, y registrar la entrega en la misma transacción que cambia el estado. |
| `api/src/modulos/ventas/rutas.ts`       | Declarar `GET /ventas` en un router bajo `/api`. Validar el período, obtener la cooperativa del contexto autenticado y ejecutar la consulta parametrizada de unidades entregadas por producto y mes.                                                                                                                  |
| `api/src/infraestructura/base-datos.ts` | Reutilizar la conexión a PostgreSQL del proyecto para consultas y transacciones.                                                                                                                                                                                                                                      |

## Validaciones y errores

### Orden de validación

1. Identificar al usuario autenticado. Validar el parámetro `id` o la estructura JSON requerida según la ruta. Una entrada mal formada devuelve `400`. Una cooperativa repetida en el carrito completo devuelve `422` antes de crear pedidos.
2. En `POST`, validar por grupo la existencia y pertenencia de los productos, las cantidades, las líneas repetidas y que el stock esté informado. Registrar cada fallo según la tabla de validaciones por grupo. Al terminar, devolver `201` si algún pedido se creó o `404` si ninguno se creó.
3. En la consulta y el avance de un pedido, aplicar el alcance de consulta del comprador y del administrador. Un pedido inexistente o fuera de ese alcance devuelve `404`. Si el usuario puede verlo pero carece de permiso para cambiarlo, `PATCH` devuelve `403`.
4. En el `PATCH` de RF4, un destino distinto de `preparado` o `entregado` devuelve `422`. Si el destino es el estado vigente, devuelve `200`. Si es un destino admitido pero la transición salta una etapa o retrocede, devuelve `409`.
5. En la confirmación de RF3, verificar que el comprador sea titular. Dentro de la transacción, comprobar el estado y el stock de un pedido pendiente para evitar descuentos duplicados o concurrentes. Si falta stock o algún producto tiene stock sin informar, devolver `409` y conservar el pedido y todo el inventario. Un pedido rechazado devuelve `409`; si ya fue confirmado devuelve `200` con su estado vigente.
6. En la consulta de ventas, verificar que el usuario administre la cooperativa autenticada y que reciba dos meses válidos en orden. Consultar solo los pedidos entregados dentro del período de esa cooperativa.

### Errores esperados

Los errores de pedidos usan la propiedad `error`, siguiendo el formato del 404 general definido en `api/src/app.ts`.

| Aplica a                     | HTTP  | Cuándo                                                                                                                                   | Cuerpo JSON                                                                                                                                                         |
| ---------------------------- | ----- | ---------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Todos                        | `401` | Falta una credencial válida.                                                                                                             | `{"error":"Autenticación requerida"}`                                                                                                                               |
| `POST`                       | `400` | El JSON es inválido o no tiene la estructura requerida.                                                                                  | `{"error":"Solicitud inválida"}`                                                                                                                                    |
| `POST`                       | `422` | La solicitud repite una cooperativa. Se rechaza antes de crear pedidos.                                                                  | `{"error":"Cooperativa repetida en la solicitud"}`                                                                                                                  |
| `POST`                       | `404` | Se procesaron los grupos y ninguno generó un pedido.                                                                                     | `{"error":"No se pudo crear ningún pedido","fallidos":[{"cooperativaId":"coop-1","codigoHttp":404,"error":"El producto no existe. Revisá los ítems del pedido."}]}` |
| Consulta y avance del pedido | `400` | El identificador no cumple el formato aceptado.                                                                                          | `{"error":"Identificador de pedido inválido"}`                                                                                                                      |
| Consulta y avance del pedido | `404` | El pedido no existe o queda fuera del alcance de consulta del usuario.                                                                   | `{"error":"Pedido no encontrado"}`                                                                                                                                  |
| `PATCH`                      | `400` | El JSON es inválido, falta `estado` o su valor no es una cadena.                                                                         | `{"error":"Solicitud inválida"}`                                                                                                                                    |
| `PATCH`                      | `403` | El usuario puede consultar el pedido, pero carece de permiso para cambiar su estado.                                                     | `{"error":"No tenés permiso para cambiar el estado del pedido"}`                                                                                                    |
| `PATCH`                      | `422` | El estado solicitado no es un destino admitido por el avance operativo.                                                                  | `{"error":"Estado inválido"}`                                                                                                                                       |
| `PATCH`                      | `409` | La transición desde el estado actual está prohibida.                                                                                     | `{"error":"Transición de estado no permitida"}`                                                                                                                     |
| Confirmación de RF3          | `409` | El stock de algún producto es insuficiente al confirmar.                                                                                 | `{"error":"Stock insuficiente"}`                                                                                                                                    |
| Confirmación de RF3          | `409` | Algún producto tiene stock sin informar al confirmar.                                                                                    | `{"error":"Stock no informado"}`                                                                                                                                    |
| `GET /api/ventas`            | `400` | Falta un mes, el formato es inválido o `desde` es posterior a `hasta`.                                                                   | `{"error":"Período inválido"}`                                                                                                                                      |
| `GET /api/ventas`            | `403` | El usuario carece de permiso para consultar las ventas.                                                                                  | `{"error":"No tenés permiso para consultar las ventas"}`                                                                                                            |
| Todos                        | `503` | Una falla temporal impide resolver la operación. En `POST`, aplica cuando no se puede obtener el resultado del procesamiento por grupos. | `{"error":"Servicio no disponible"}`                                                                                                                                |

La confirmación también usa `400` con `{"error":"Identificador de pedido inválido"}` y `404` con `{"error":"Pedido no encontrado"}` si el pedido está fuera del alcance o no existe. Si el usuario puede consultar el pedido pero no confirmarlo, devuelve `403` con `{"error":"No tenés permiso para confirmar el pedido"}`. Un pedido rechazado devuelve `409` con `{"error":"Transición de estado no permitida"}`.

Las operaciones de escritura devuelven `403` con `{"error":"Origen no permitido"}` si falta el encabezado `Origin` o si el origen no coincide con el configurado para la web.

### Validaciones por grupo en la creación

| Condición                                                         | `codigoHttp` en `fallidos` | `error`                                                            |
| ----------------------------------------------------------------- | -------------------------- | ------------------------------------------------------------------ |
| El `productoId` tiene formato válido, pero el producto no existe. | `404`                      | El producto no existe. Revisá los ítems del pedido.                |
| Un producto pertenece a otra cooperativa.                         | `422`                      | El producto no pertenece a la cooperativa                          |
| La cantidad no es un entero mayor a cero.                         | `422`                      | Cantidad inválida                                                  |
| Se repite un producto dentro del grupo.                           | `422`                      | Producto repetido en el pedido                                     |
| Un producto tiene `stock: null`.                                  | `422`                      | El producto no tiene stock informado. Revisá los ítems del pedido. |
| El grupo falló por una causa temporal.                            | `503`                      | Servicio no disponible                                             |

### Pendientes de revisión

- Falta precisar qué formatos de identificadores de productos y cooperativas acepta el cuerpo de creación de pedidos.
- Falta implementar el login y la validación de sesión de RF1. Las operaciones de pedidos y ventas usarán el rol y la cooperativa resueltos en el servidor.
- Falta definir cómo exponer el rechazo previo a la confirmación. El `PATCH` operativo de RF4 cubre preparación y entrega.
- El modelo conserva el descuento aplicado, pero aún falta definir de qué dato o regla del catálogo obtiene la API el descuento vigente en el momento de la compra.
