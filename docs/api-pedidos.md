# Modelo de datos y contrato REST · Pedidos del MVP

El carrito genera **un pedido por cooperativa**, asociado al usuario que realiza la compra. Cada pedido tiene una sola línea por producto y usa cantidades enteras. Todos los importes se expresan en pesos argentinos (ARS).

Pagos y envíos quedan fuera del MVP de pedidos descrito en este documento.

## Modelo de datos

### Entidades

| Entidad           | Campos principales                                                                                                               | Clave primaria              | Claves foráneas y restricciones                                                                                                                                                                                  |
| ----------------- | -------------------------------------------------------------------------------------------------------------------------------- | --------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `cooperativas`    | `id`, `nombre`, `activa`                                                                                                         | `id`                        | Nombre obligatorio y no vacío.                                                                                                                                                                                   |
| `productos`       | `id`, `cooperativa_id`, `nombre`, `precio_lista_actual`, `activo`, `stock`                                                       | `id`                        | `cooperativa_id` referencia a `cooperativas.id`. Precio de lista no negativo. `stock` admite un entero no negativo o `null` cuando no está informado. Se restringe el borrado de productos incluidos en pedidos. |
| `pedidos`         | `id`, `usuario_id`, `cooperativa_id`, `creado_en`, `estado`                                                                      | `id`                        | `usuario_id` referencia a `usuarios.id` y `cooperativa_id` a `cooperativas.id`. Ambos son obligatorios. Cada pedido se guarda con al menos una línea y con estado inicial `pendiente_confirmacion`.              |
| `detalle_pedidos` | `pedido_id`, `producto_id`, `cooperativa_id`, `cantidad`, `precio_lista_unitario`, `descuento_aplicado`, `precio_unitario_final` | `pedido_id` + `producto_id` | `pedido_id` + `cooperativa_id` referencia a `pedidos` y `producto_id` + `cooperativa_id` a `productos`. La cantidad es un entero mayor a cero. El descuento va de `0` a `1`, con `0` cuando no hay descuento.    |

Las claves foráneas compuestas del detalle garantizan que el pedido y el producto pertenezcan a la misma cooperativa. En PostgreSQL, cada par referenciado de `id` y `cooperativa_id` debe ser único en su tabla.

### Relaciones

- Un usuario puede tener cero o muchos pedidos. Cada pedido pertenece a un usuario.
- Una cooperativa puede tener cero o muchos productos y pedidos. Cada producto y cada pedido pertenecen a una sola cooperativa.
- Un pedido contiene una o más líneas. Cada línea pertenece a un pedido y referencia a un producto. Un producto puede aparecer en varios pedidos.

### Precios y redondeo

Cada línea conserva el precio de lista unitario, el descuento aplicado como proporción y el precio unitario final de la compra. Los importes se guardan como decimales exactos, con la precisión necesaria para conservar el resultado del descuento. Los cambios posteriores en el catálogo no modifican esos valores históricos.

El subtotal de una línea se calcula multiplicando la cantidad por el precio unitario final. El total se obtiene sumando esos subtotales y redondeando **una sola vez, a dos decimales, al final de cada pedido**. Por ejemplo, tres unidades de ARS 10,01 con un descuento de `0,5` dan un subtotal de ARS 15,015 y un total de ARS 15,02.

### Creación y fallos parciales

Cada pedido se guarda con sus líneas en una transacción independiente. Si falla la creación del pedido de una cooperativa, se revierte ese pedido y se conservan los que se crearon correctamente. El resultado del carrito informa los pedidos creados y las cooperativas para las que falló la operación.

Un producto con `stock: null` impide crear el pedido de su cooperativa. La creación de un pedido en `pendiente_confirmacion` deja el inventario intacto. Al confirmar, se verifica que todos los productos tengan stock informado y suficiente. La verificación, el descuento de inventario y el cambio de estado se ejecutan en una misma transacción. Si algún producto no cumple la condición, el pedido sigue en `pendiente_confirmacion` y el inventario queda intacto.

### Estados y permisos

| Estado                   | Significado                                                                                                | Destinos permitidos       |
| ------------------------ | ---------------------------------------------------------------------------------------------------------- | ------------------------- |
| `pendiente_confirmacion` | Se creó el pedido y espera la decisión de la cooperativa. Es el estado inicial.                            | `confirmado`, `rechazado` |
| `confirmado`             | La cooperativa aceptó el pedido. Su estado, líneas, cantidades y precios quedan cerrados a modificaciones. | Ninguno                   |
| `rechazado`              | La cooperativa decidió no aceptar el pedido.                                                               | Ninguno                   |

El comprador puede crear pedidos a su nombre y consultar sus propios pedidos. El administrador de una cooperativa puede consultar y cambiar el estado de los pedidos de su propia cooperativa. Si ese administrador solicita el estado vigente, la API devuelve `200` con ese estado y conserva el pedido y el inventario intactos.

## Contrato de endpoints

Las tres operaciones requieren autenticación. La API obtiene el `usuarioId` del contexto autenticado al crear los pedidos. El mecanismo de autenticación queda fuera de este contrato. Los identificadores se representan como cadenas. Los importes y descuentos se devuelven como cadenas decimales y `moneda` siempre es `ARS`.

| Operación                      | Método y ruta                   | Parámetros y body                                                                                                                                                                                                                                                                                              | Respuesta exitosa                                                                                                                                                                 |
| ------------------------------ | ------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Crear pedidos desde el carrito | `POST /api/pedidos`             | Sin parámetros. Body JSON con `cooperativas`, una lista no vacía de grupos. Cada grupo tiene `cooperativaId` y una lista no vacía de `productos`. Cada producto tiene `productoId` y `cantidad`, un entero mayor a cero. Cada cooperativa aparece una sola vez y cada producto aparece una sola vez por grupo. | `201` si se creó por lo menos un pedido. Devuelve `pedidos` con los pedidos creados y `fallidos` con los grupos que fallaron. Si todos se crearon, `fallidos` es una lista vacía. |
| Consultar un pedido            | `GET /api/pedidos/:id`          | `id` en la ruta. Sin body ni parámetros de consulta.                                                                                                                                                                                                                                                           | `200` con el pedido completo, sus líneas, precios históricos y total.                                                                                                             |
| Cambiar el estado              | `PATCH /api/pedidos/:id/estado` | `id` en la ruta. Body JSON con `estado`, el estado de destino. Sin parámetros de consulta.                                                                                                                                                                                                                     | `200` con `id` y `estado`.                                                                                                                                                        |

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
      "id": "ped-1",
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

Respuesta `200` de `GET /api/pedidos/ped-1`.

```json
{
  "id": "ped-1",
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

#### Cambio de estado

Body de `PATCH /api/pedidos/ped-1/estado`.

```json
{
  "estado": "confirmado"
}
```

Respuesta `200`.

```json
{
  "id": "ped-1",
  "estado": "confirmado"
}
```

Respuesta `409` si después se intenta rechazar el pedido confirmado.

```json
{
  "error": "Transición de estado no permitida"
}
```

Respuesta `409` si un pedido pendiente no se puede confirmar por falta de disponibilidad.

```json
{
  "error": "Stock insuficiente"
}
```

## Estructura en Express

El diseño sigue el patrón de `GET /api/salud`. `api/src/app.ts` monta el router del módulo con un prefijo y el router declara las rutas relativas. Para pedidos, el montaje previsto es `/api/pedidos`, antes del 404 general.

| Ubicación prevista                      | Responsabilidad                                                                                                                                                                                                                                           |
| --------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `api/src/app.ts`                        | Montar el router de pedidos bajo `/api/pedidos` antes del manejador 404.                                                                                                                                                                                  |
| `api/src/modulos/pedidos/rutas.ts`      | Declarar `POST /`, `GET /:id` y `PATCH /:id/estado` mediante `Router()`. Aplicar autenticación, lectura de JSON donde corresponda, validación de entrada y control de acceso. Convertir el resultado al código HTTP y al cuerpo definidos en el contrato. |
| `api/src/modulos/pedidos/`              | Concentrar las reglas del dominio. Crear cada pedido con sus líneas en una transacción independiente. Al confirmar, verificar el estado vigente y el stock de las líneas, descontar el inventario y cambiar el estado en una misma transacción.           |
| `api/src/infraestructura/base-datos.ts` | Reutilizar la conexión a PostgreSQL del proyecto para consultas y transacciones.                                                                                                                                                                          |

## Validaciones y errores

### Orden de validación

1. Identificar al usuario autenticado. Validar el parámetro `id` o la estructura JSON requerida según la ruta. Una entrada mal formada devuelve `400`. Una cooperativa repetida en el carrito completo devuelve `422` antes de crear pedidos.
2. En `POST`, validar por grupo la existencia y pertenencia de los productos, las cantidades, las líneas repetidas y que el stock esté informado. Registrar cada fallo según la tabla de validaciones por grupo. Al terminar, devolver `201` si algún pedido se creó o `404` si ninguno se creó.
3. En `GET` y `PATCH`, aplicar el alcance de consulta del comprador y del administrador. Un pedido inexistente o fuera de ese alcance devuelve `404`. En `PATCH`, si el usuario puede verlo pero no administrarlo, devolver `403`.
4. En `PATCH`, un estado ajeno al catálogo devuelve `422`. Una solicitud al estado vigente devuelve `200` y conserva el inventario intacto. Una transición prohibida devuelve `409`. Para una transición válida a `confirmado`, devolver `409` si algún producto tiene stock insuficiente o sin informar.

### Errores esperados

Los errores de pedidos usan la propiedad `error`, siguiendo el formato del 404 general definido en `api/src/app.ts`.

| Aplica a       | HTTP  | Cuándo                                                                                                                                   | Cuerpo JSON                                                                                                                                                         |
| -------------- | ----- | ---------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Todos          | `401` | Falta una credencial válida.                                                                                                             | `{"error":"Autenticación requerida"}`                                                                                                                               |
| `POST`         | `400` | El JSON es inválido o no tiene la estructura requerida.                                                                                  | `{"error":"Solicitud inválida"}`                                                                                                                                    |
| `POST`         | `422` | La solicitud repite una cooperativa. Se rechaza antes de crear pedidos.                                                                  | `{"error":"Cooperativa repetida en la solicitud"}`                                                                                                                  |
| `POST`         | `404` | Se procesaron los grupos y ninguno generó un pedido.                                                                                     | `{"error":"No se pudo crear ningún pedido","fallidos":[{"cooperativaId":"coop-1","codigoHttp":404,"error":"El producto no existe. Revisá los ítems del pedido."}]}` |
| `GET`, `PATCH` | `400` | El identificador no cumple el formato aceptado.                                                                                          | `{"error":"Identificador de pedido inválido"}`                                                                                                                      |
| `GET`, `PATCH` | `404` | El pedido no existe o queda fuera del alcance de consulta del usuario.                                                                   | `{"error":"Pedido no encontrado"}`                                                                                                                                  |
| `PATCH`        | `400` | El JSON es inválido, falta `estado` o su valor no es una cadena.                                                                         | `{"error":"Solicitud inválida"}`                                                                                                                                    |
| `PATCH`        | `403` | El usuario puede consultar el pedido, pero carece de permiso para cambiar su estado.                                                     | `{"error":"No tenés permiso para cambiar el estado del pedido"}`                                                                                                    |
| `PATCH`        | `422` | El estado solicitado queda fuera del catálogo.                                                                                           | `{"error":"Estado inválido"}`                                                                                                                                       |
| `PATCH`        | `409` | La transición desde el estado actual está prohibida.                                                                                     | `{"error":"Transición de estado no permitida"}`                                                                                                                     |
| `PATCH`        | `409` | El stock de algún producto es insuficiente al confirmar.                                                                                 | `{"error":"Stock insuficiente"}`                                                                                                                                    |
| `PATCH`        | `409` | Algún producto tiene stock sin informar al confirmar.                                                                                    | `{"error":"Stock no informado"}`                                                                                                                                    |
| Todos          | `503` | Una falla temporal impide resolver la operación. En `POST`, aplica cuando no se puede obtener el resultado del procesamiento por grupos. | `{"error":"Servicio no disponible"}`                                                                                                                                |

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

- Los IDs se exponen como cadenas y el contrato contempla `400` para un ID inválido. Falta definir el formato que validará la API para los identificadores de pedidos, productos y cooperativas.
- Falta definir el mecanismo que identifica al usuario autenticado y cómo la API verifica su rol de administrador y la cooperativa que puede gestionar.
- El modelo conserva el descuento aplicado, pero aún falta definir de qué dato o regla del catálogo obtiene la API el descuento vigente en el momento de la compra.
