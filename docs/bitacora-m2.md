# Bitácora M2 · Diseño de la API de pedidos

## Herramienta usada

Codex. El resultado de la actividad quedó registrado en el [diseño aprobado de la API de pedidos](api-pedidos.md).

## Cadena de prompts

### Paso 1 · Modelo de datos

- **Prompt:** Proponer el modelo PostgreSQL para cooperativas, productos, pedidos y sus líneas. Revisar `AGENTS.md` y la documentación del repo, describir campos, claves, restricciones y cardinalidades, y marcar los supuestos. Entregar una tabla y una lista de decisiones pendientes, con pagos, envíos, código y migraciones fuera del alcance.
- **Qué revisé:** La relación entre cooperativas y pedidos, la identificación del comprador, la conservación de precios y descuentos, y la unicidad de cada producto dentro del pedido.
- **Qué corregí y por qué:** Pasé de los supuestos a reglas de negocio explícitas. El carrito genera un pedido por cooperativa, asociado a un usuario, con una línea por producto, unidades enteras y montos en ARS. Cada línea guarda el precio de lista y el precio final históricos, además del descuento como proporción de `0` a `1`. Confirmé que el redondeo se aplica al total de cada pedido y que un fallo de una cooperativa conserva los pedidos ya creados. Guardé ese modelo en `docs/api-pedidos.md` como insumo para el contrato REST.

### Paso 2 · Contrato de endpoints

- **Prompt:** Diseñar, a partir del modelo aprobado, el contrato REST para crear un pedido, consultarlo por ID y cambiar su estado. Detallar métodos, rutas, entradas, respuestas exitosas y errores con ejemplos JSON. Respetar `AGENTS.md` y el formato de errores existente, señalar los estados y transiciones por decidir y dejar la implementación fuera del pedido.
- **Qué revisé:** Que `POST /api/pedidos` reflejara la creación por cooperativa y los fallos parciales, y que `GET /api/pedidos/:id` expusiera las líneas y los precios históricos. Revisé también quién podía consultar o cambiar el estado mediante `PATCH /api/pedidos/:id/estado`.
- **Qué corregí y por qué:** Se definieron `pendiente_confirmacion`, `confirmado` y `rechazado`. Confirmé que el pedido queda cerrado a cambios tras confirmarse y que el administrador puede consultar y gestionar los pedidos de su propia cooperativa. El comprador puede consultar sus pedidos. Con esas reglas se actualizó el contrato que después sirvió de referencia para la estructura en Express y las validaciones.

### Paso 3 · Estructura en Express

- **Prompt:** **Pendiente de completar.** El historial registra el pedido de incluir esta sección en la consolidación. Falta el prompt independiente que habría definido la estructura.
- **Qué revisé:** El patrón del endpoint de salud. `api/src/app.ts` monta un router con prefijo y el módulo declara rutas relativas. En el diseño de pedidos, el prefijo `/api/pedidos` y las rutas `POST /`, `GET /:id` y `PATCH /:id/estado` reproducen los endpoints del paso 2.
- **Qué corregí y por qué:** En la consolidación quedaron explícitas las responsabilidades de montaje, manejo HTTP, reglas de pedidos y acceso a PostgreSQL. Así se registró dónde aplicar las transacciones por cooperativa y las transiciones atómicas. **Pendiente de completar:** falta constancia de una corrección o aprobación independiente de este paso.

### Paso 4 · Validaciones y errores

- **Prompt:** **Pendiente de completar.** El contrato pidió errores con código HTTP y cuerpo. La consolidación pidió una sección específica de validaciones y errores. Falta un prompt independiente para este paso.
- **Qué revisé:** Que las validaciones del contrato respetaran el modelo y los permisos aprobados, y que los cuerpos de error conservaran la propiedad `error` del 404 general de Express. Contrasté el `201` cuando se crea algún pedido con los errores por grupo, y el `409` para una transición prohibida con el `422` para un estado fuera del catálogo.
- **Qué corregí y por qué:** La consolidación hizo explícito qué se valida antes de crear pedidos, qué se valida por cooperativa y cómo se aplican los permisos y las transiciones. Esa distinción permite informar un fallo parcial sin perder los pedidos exitosos. **Pendiente de completar:** falta constancia de una corrección o aprobación independiente de este paso.

### Paso 5 · Consolidación del diseño

- **Prompt:** Integrar las cuatro versiones en `docs/api-pedidos.md` bajo Modelo de datos, Contrato de endpoints, Estructura en Express y Validaciones y errores. Verificar rutas, campos, estados y códigos HTTP, conservar lo aprobado y señalar al final cualquier discrepancia pendiente.
- **Qué revisé:** La correspondencia entre rutas públicas y relativas, los campos del modelo y sus nombres en JSON, el estado inicial, las transiciones, las respuestas HTTP y los seis ejemplos JSON.
- **Qué corregí y por qué:** Reorganicé el documento y explicité la correspondencia entre los campos de la base y los de la API. Dejé al final las definiciones que faltan para implementar el contrato: el formato de los identificadores, el mecanismo para verificar la autenticación y el rol de administrador, y el origen del descuento vigente.

## Una decisión que tomó el equipo (y no la IA)

El equipo decidió que una compra con productos de varias cooperativas genere un pedido por cooperativa y que se conserven los pedidos exitosos si otro falla. La propuesta inicial había marcado la agrupación como un supuesto. La confirmación del equipo se reflejó en una transacción por cooperativa y en las listas `pedidos` y `fallidos` de la respuesta de creación.

## Qué skill usaría más y por qué

Usaría más [`nuevo-endpoint`](../.agents/skills/nuevo-endpoint/SKILL.md) al pasar del diseño a la implementación. Parte del contrato aprobado, toma una ruta existente como referencia y exige verificar por HTTP tanto el éxito como cada error acordado. Para pedidos, permite comprobar que las rutas montadas, los permisos y los fallos parciales se comporten como se documentaron.
