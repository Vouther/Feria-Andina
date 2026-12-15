# Modelo de datos y consultas del MVP

Diseño PostgreSQL para RF1 a RF5 según el [brief](brief-feria-andina.md), [OpenAPI](openapi.yaml) y el [contrato de pedidos](api-pedidos.md). Las consultas están parametrizadas. Cada sentencia numera sus propios parámetros y las operaciones protegidas obtienen la identidad y la cooperativa de la sesión.

## Tablas

| Tabla                      | Columnas principales                                                                                                                                                                        | Claves y restricciones                                                                                                                                                                                                                                               |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `cooperativas` · existente | `id bigint`, `nombre text`, `activa boolean`                                                                                                                                                | PK de identidad en `id`. Nombre obligatorio y no vacío. Activa por defecto.                                                                                                                                                                                          |
| `productos` · existente    | `id bigint`, `cooperativa_id bigint`, `nombre text`, `precio_lista_actual numeric(12,2)`, `stock integer`, `activo boolean`                                                                 | PK de identidad en `id` y FK a `cooperativas`. Agregar `UNIQUE (id, cooperativa_id)` para el detalle de pedidos. Precio no negativo. El stock es un entero no negativo o `NULL` si no está informado. Activo por defecto.                                            |
| `usuarios` · nueva         | `id bigint`, `correo text`, `contrasena_hash text`, `rol text`, `cooperativa_id bigint`                                                                                                     | PK de identidad en `id`. Correo normalizado único. Rol `comprador` o `cooperativa`. FK a `cooperativas`, obligatoria para el rol `cooperativa` y nula para `comprador`.                                                                                              |
| `sesiones` · nueva         | `token_hash bytea`, `usuario_id bigint`, `creada_en timestamptz`, `vence_en timestamptz`, `revocada_en timestamptz`                                                                         | PK en `token_hash` y FK a `usuarios`. Vence a las ocho horas. `revocada_en` es nulo mientras no se revoque.                                                                                                                                                          |
| `pedidos` · nueva          | `id bigint`, `usuario_id bigint`, `cooperativa_id bigint`, `creado_en timestamptz`, `estado text`, `entregado_en timestamptz`                                                               | PK de identidad en `id`, FKs a `usuarios` y `cooperativas`, y `UNIQUE (id, cooperativa_id)`. `creado_en` tiene valor inicial `CURRENT_TIMESTAMP`. Estado inicial `pendiente_confirmacion`. `entregado_en` es obligatorio en `entregado` y nulo en los demás estados. |
| `detalle_pedidos` · nueva  | `pedido_id bigint`, `producto_id bigint`, `cooperativa_id bigint`, `cantidad integer`, `precio_lista_unitario numeric(12,2)`, `descuento_aplicado numeric`, `precio_unitario_final numeric` | PK `(pedido_id, producto_id)`. FKs compuestas `(pedido_id, cooperativa_id)` a `pedidos` y `(producto_id, cooperativa_id)` a `productos`. Cantidad positiva y descuento entre 0 y 1. El precio final es el de lista multiplicado por `1 - descuento_aplicado`.        |

Las columnas son obligatorias salvo cuando se indica que admiten nulos. Las FKs del detalle usan borrado restringido y garantizan que el pedido y el producto pertenezcan a la misma cooperativa. Cada pedido tiene al menos una línea, creada en la misma transacción. Un comprador puede tener varios pedidos y una cooperativa puede tener varias cuentas administradoras, productos y pedidos.

La tabla de pedidos restringe los estados a `pendiente_confirmacion`, `confirmado`, `preparado`, `entregado` y `rechazado`. La API verifica quién puede realizar cada transición y valida el estado vigente dentro de la transacción.

El total se calcula en ARS desde los precios históricos y se redondea una vez por pedido. La API devuelve los IDs de pedido y los importes como cadenas.

## RF1 · Login y sesión

El servicio verifica la contraseña contra el hash de la cuenta. Al iniciar sesión genera un token aleatorio para la cookie y guarda solo su hash. Revoca la sesión anterior presentada y crea la nueva en la misma transacción. El servicio de sesiones consulta el rol y la cooperativa actuales de la cuenta.

La [migración de RF1](../api/sql/003_autenticacion.sql) crea `usuarios`, `sesiones` e `intentos_login`. Esta última usa `clave bytea` como PK, `cantidad integer` y `vence_en timestamptz`. Cuenta hasta cinco intentos por correo y treinta por dirección de conexión en una ventana de quince minutos.

```sql
-- $1 correo normalizado.
SELECT id, contrasena_hash FROM usuarios WHERE correo = $1;

-- $1 hash del token anterior, si existe.
UPDATE sesiones SET revocada_en = CURRENT_TIMESTAMP
WHERE token_hash = $1 AND revocada_en IS NULL;

-- $1 hash del token nuevo, $2 usuario.
INSERT INTO sesiones (token_hash, usuario_id, creada_en, vence_en)
VALUES ($1, $2, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP + INTERVAL '8 hours');

-- $1 hash del token de la cookie.
SELECT u.id, u.rol, u.cooperativa_id
FROM sesiones AS s JOIN usuarios AS u ON u.id = s.usuario_id
WHERE s.token_hash = $1
  AND s.revocada_en IS NULL AND s.vence_en > CURRENT_TIMESTAMP;
```

## RF2 · Catálogo y gestión de productos

El catálogo de productos aplica el filtro de activos antes de paginar. Las escrituras de RF2 usan la cooperativa autenticada. En la modificación, el campo `stock` omitido conserva su valor y un `null` explícito lo deja sin informar.

```sql
SELECT id::text AS id, nombre, activa FROM cooperativas ORDER BY cooperativas.id;

-- $1 cooperativa consultada, $2 límite (20), $3 desplazamiento.
SELECT id::text AS id, nombre, precio_lista_actual::text AS precio, stock
FROM productos WHERE cooperativa_id = $1 AND activo
ORDER BY productos.id LIMIT $2 OFFSET $3;

-- $1 cooperativa autenticada, $2 nombre, $3 precio, $4 stock.
INSERT INTO productos (cooperativa_id, nombre, precio_lista_actual, stock)
VALUES ($1, $2, $3, $4)
RETURNING id::text AS id, nombre, precio_lista_actual::text AS precio, stock;

-- $1 producto, $2 cooperativa, $3 nombre, $4 precio,
-- $5 indica si se envió stock y $6 es el valor enviado.
UPDATE productos
SET nombre = COALESCE($3, nombre),
    precio_lista_actual = COALESCE($4, precio_lista_actual),
    stock = CASE WHEN $5::boolean THEN $6::integer ELSE stock END
WHERE id = $1 AND cooperativa_id = $2 AND activo
RETURNING id::text AS id, nombre, precio_lista_actual::text AS precio, stock;

-- $1 producto, $2 cooperativa. Una baja repetida de un producto propio da 204.
UPDATE productos SET activo = false
WHERE id = $1 AND cooperativa_id = $2
RETURNING id;
```

## RF3 · Crear, consultar y confirmar pedidos

### Creación por cooperativa

Después de validar el carrito completo, se abre una transacción por grupo. Se verifica la existencia de cada producto, su pertenencia y que tenga stock informado. El servicio obtiene el descuento y guarda los precios históricos al crear el detalle. Si falla un grupo, se revierte esa transacción. Las demás conservan sus resultados. La creación deja intacto el inventario.

```sql
-- $1 IDs de los productos del grupo.
SELECT id, cooperativa_id, precio_lista_actual, stock, activo
FROM productos WHERE id = ANY($1::bigint[]);

-- $1 comprador titular, $2 cooperativa del grupo.
INSERT INTO pedidos (usuario_id, cooperativa_id)
VALUES ($1, $2) RETURNING id, creado_en, estado;

-- $1 pedido, $2 producto, $3 cooperativa, $4 cantidad,
-- $5 precio de lista y $6 descuento obtenidos en el servidor.
INSERT INTO detalle_pedidos (
  pedido_id, producto_id, cooperativa_id, cantidad,
  precio_lista_unitario, descuento_aplicado, precio_unitario_final
)
VALUES ($1, $2, $3, $4, $5, $6, $5::numeric * (1 - $6::numeric));
```

### Consulta por ID

Se filtra por titular para el comprador y por cooperativa para la cuenta administradora. La consulta devuelve una fila por línea autorizada con el mismo total para todo el pedido. El servicio reúne las líneas en la respuesta definida en OpenAPI.

```sql
-- $1 pedido, $2 rol autenticado, $3 usuario, $4 cooperativa de la sesión.
SELECT p.id::text AS id, p.usuario_id::text AS usuario_id,
       p.cooperativa_id::text AS cooperativa_id, p.creado_en, p.estado,
       'ARS' AS moneda, d.producto_id::text AS producto_id, d.cantidad,
       d.precio_lista_unitario::text AS precio_lista_unitario,
       d.descuento_aplicado::text AS descuento_aplicado,
       d.precio_unitario_final::text AS precio_unitario_final,
       round(sum(d.cantidad * d.precio_unitario_final) OVER (), 2)::text AS total
FROM pedidos AS p
JOIN detalle_pedidos AS d
  ON d.pedido_id = p.id AND d.cooperativa_id = p.cooperativa_id
WHERE p.id = $1
  AND (($2 = 'comprador' AND p.usuario_id = $3)
    OR ($2 = 'cooperativa' AND p.cooperativa_id = $4))
ORDER BY d.producto_id;
```

### Confirmación y descuento de inventario

En una sola transacción se bloquea el pedido y se relee su estado. Ante un reintento sobre un pedido ya confirmado se devuelve el estado vigente. Si sigue pendiente, se bloquean sus productos en orden de ID y se verifica el stock de todas las líneas. Si falta stock informado o suficiente, se revierte la transacción con `409`. La misma cantidad que el stock disponible es válida. [Bloqueos de filas en PostgreSQL](https://www.postgresql.org/docs/18/explicit-locking.html)

```sql
-- $1 pedido, $2 comprador autenticado.
SELECT id, estado FROM pedidos
WHERE id = $1 AND usuario_id = $2
FOR NO KEY UPDATE;

-- $1 pedido pendiente bloqueado en esta transacción.
SELECT p.id, p.stock, d.cantidad
FROM detalle_pedidos AS d
JOIN productos AS p
  ON p.id = d.producto_id AND p.cooperativa_id = d.cooperativa_id
WHERE d.pedido_id = $1
ORDER BY p.id
FOR NO KEY UPDATE OF p;

-- $1 pedido. Ejecutar después de validar todas las líneas.
UPDATE productos AS p SET stock = p.stock - d.cantidad
FROM detalle_pedidos AS d
WHERE d.pedido_id = $1 AND p.id = d.producto_id
  AND p.cooperativa_id = d.cooperativa_id AND p.stock >= d.cantidad
RETURNING p.id;

-- $1 pedido, $2 comprador. Ejecutar tras comprobar todas las filas afectadas.
UPDATE pedidos SET estado = 'confirmado'
WHERE id = $1 AND usuario_id = $2 AND estado = 'pendiente_confirmacion'
RETURNING id::text AS id, estado;
```

## RF4 · Preparación y entrega

La cooperativa bloquea el pedido propio para decidir la transición. Si el destino es el estado vigente, se devuelve `200` sin repetir efectos. Las transiciones permitidas son `confirmado → preparado → entregado`. La primera entrega fija su fecha en la misma transacción.

```sql
-- $1 pedido, $2 cooperativa autenticada.
SELECT id, estado FROM pedidos
WHERE id = $1 AND cooperativa_id = $2
FOR NO KEY UPDATE;

-- $1 pedido, $2 cooperativa autenticada, $3 estado de destino.
UPDATE pedidos
SET estado = $3,
    entregado_en = CASE WHEN $3 = 'entregado' THEN CURRENT_TIMESTAMP
                        ELSE entregado_en END
WHERE id = $1 AND cooperativa_id = $2
  AND ((estado = 'confirmado' AND $3 = 'preparado')
    OR (estado = 'preparado' AND $3 = 'entregado'))
RETURNING id::text AS id, estado;
```

## RF5 · Unidades vendidas por producto y mes

`$1` es la cooperativa autenticada. `$2` y `$3` son los meses `desde` y `hasta` en formato `YYYY-MM`. PostgreSQL calcula los límites en `America/Argentina/Buenos_Aires`. Al excluir el inicio del mes siguiente a `hasta`, se incluye el último mes completo. Las entregas históricas de productos dados de baja siguen en el reporte. [Conversión de zonas horarias en PostgreSQL](https://www.postgresql.org/docs/18/functions-datetime.html)

```sql
SELECT to_char(p.entregado_en AT TIME ZONE 'America/Argentina/Buenos_Aires',
               'YYYY-MM') AS mes,
       d.producto_id::text AS producto_id, pr.nombre,
       sum(d.cantidad) AS unidades_vendidas
FROM pedidos AS p
JOIN detalle_pedidos AS d
  ON d.pedido_id = p.id AND d.cooperativa_id = p.cooperativa_id
JOIN productos AS pr
  ON pr.id = d.producto_id AND pr.cooperativa_id = d.cooperativa_id
WHERE p.cooperativa_id = $1 AND p.estado = 'entregado'
  AND p.entregado_en >= (($2 || '-01')::timestamp AT TIME ZONE 'America/Argentina/Buenos_Aires')
  AND p.entregado_en < ((($3 || '-01')::timestamp + interval '1 month') AT TIME ZONE 'America/Argentina/Buenos_Aires')
GROUP BY mes, d.producto_id, pr.nombre
ORDER BY mes, unidades_vendidas DESC, d.producto_id;
```

## Índices y decisiones pendientes

- Reutilizar el índice `productos (cooperativa_id, id)` para la paginación. Las claves primarias y únicas cubren el correo, el token y las líneas por pedido. La migración [005_ventas.sql](../api/sql/005_ventas.sql) crea el índice parcial de ventas en `pedidos (cooperativa_id, entregado_en)` con `WHERE estado = 'entregado'`.
- Definir el origen de los descuentos configurables. Los pedidos actuales registran descuento cero.
- Acordar cómo responder si un producto fue dado de baja mientras está en un carrito o en un pedido pendiente de confirmación.
- Definir cómo se expone el rechazo previo.
