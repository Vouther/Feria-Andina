# Bitácora M2 · Diseño de la API de pedidos

## Herramienta usada

Codex. El resultado de la actividad quedó registrado en el [diseño aprobado de la API de pedidos](api-pedidos.md).

## Cadena de prompts

### Paso 1 · Modelo de datos

- **Prompt:** Actuá como desarrollador backend de Feria Andina. Proponé el modelo de
datos para los pedidos del MVP.

Leé AGENTS.md y los documentos del repo que describan el negocio.
Usá PostgreSQL como referencia y considerá cooperativas, productos,
pedidos y el detalle de los productos incluidos en cada pedido.

Para cada entidad, indicá sus campos principales, clave primaria,
claves foráneas y restricciones relevantes. Explicá las relaciones
y sus cardinalidades.

Identificá las decisiones que requieren confirmación, especialmente
si un pedido puede incluir productos de distintas cooperativas y
si debe guardar el precio unitario al momento de la compra. Si una
regla está pendiente, marcá cualquier propuesta como supuesto.
Dejá pagos y envíos fuera del alcance.

Entregá una propuesta en Markdown con una tabla de entidades y
una lista de decisiones pendientes. No generes código ni migraciones.
- **Qué revisé:** La relación entre cooperativas y pedidos, la identificación del comprador, la conservación de precios y descuentos, y la unicidad de cada producto dentro del pedido.
- **Qué corregí y por qué:** Pasé de los supuestos a reglas de negocio explícitas. El carrito genera un pedido por cooperativa, asociado a un usuario, con una línea por producto, unidades enteras y montos en ARS. Cada línea guarda el precio de lista y el precio final históricos, además del descuento como proporción de `0` a `1`. Confirmé que el redondeo se aplica al total de cada pedido y que un fallo de una cooperativa conserva los pedidos ya creados. Guardé ese modelo en `docs/api-pedidos.md` como insumo para el contrato REST.

### Paso 2 · Contrato de endpoints

- **Prompt:** Actuá como desarrollador backend de Feria Andina. Diseñá el contrato
REST de pedidos a partir del modelo de datos aprobado.

Modelo aprobado en docs/api-pedidos.md

Definí los endpoints para crear un pedido, consultarlo por ID y
cambiar su estado. Para cada uno, indicá método, ruta, parámetros,
body cuando corresponda, código y cuerpo de la respuesta exitosa,
y errores esperados con su código HTTP y cuerpo.

Respetá AGENTS.md y el formato de errores de la API si ya existe.
Marcá los estados y las transiciones que todavía necesiten una
decisión del equipo. No implementes los endpoints.

Entregá una tabla Markdown y ejemplos JSON de los cuerpos y respuestas.
- **Qué revisé:** Que `POST /api/pedidos` reflejara la creación por cooperativa y los fallos parciales, y que `GET /api/pedidos/:id` expusiera las líneas y los precios históricos. Revisé también quién podía consultar o cambiar el estado mediante `PATCH /api/pedidos/:id/estado`.
- **Qué corregí y por qué:** Se definieron `pendiente_confirmacion`, `confirmado` y `rechazado`. Confirmé que el pedido queda cerrado a cambios tras confirmarse y que el administrador puede consultar y gestionar los pedidos de su propia cooperativa. El comprador puede consultar sus pedidos. Con esas reglas se actualizó el contrato que después sirvió de referencia para la estructura en Express y las validaciones.

### Paso 3 · Estructura en Express

- **Prompt:** Actuá como desarrollador backend de Feria Andina. Proponé dónde ubicar
el módulo de pedidos dentro de la API Express.

Modelo y contrato aprobados

Revisá AGENTS.md y la estructura actual de api/. Proponé la ubicación
de rutas, controladores, servicios y validaciones siguiendo las
convenciones del repo. Si todavía no existe una estructura de referencia,
proponé una organización mínima para el módulo.

Para cada endpoint, indicá cómo pasa la solicitud por esas piezas y
dónde se verifica cada regla de negocio. Conservá el contrato aprobado
y mantené el trabajo en el nivel de diseño.

Entregá un árbol de archivos propuesto y una tabla breve con la
responsabilidad de cada archivo.
- **Qué revisé:** El patrón del endpoint de salud. `api/src/app.ts` monta un router con prefijo y el módulo declara rutas relativas. En el diseño de pedidos, el prefijo `/api/pedidos` y las rutas `POST /`, `GET /:id` y `PATCH /:id/estado` reproducen los endpoints del paso 2.
- **Qué corregí y por qué:** En la consolidación quedaron explícitas las responsabilidades de montaje, manejo HTTP, reglas de pedidos y acceso a PostgreSQL. Así se registró dónde aplicar las transacciones por cooperativa y las transiciones atómicas. **Pendiente de completar:** falta constancia de una corrección o aprobación independiente de este paso.

### Paso 4 · Validaciones y errores

- **Prompt:** Actuá como desarrollador backend con enfoque de QA. Definí las
validaciones y los errores de cada endpoint de pedidos.

Modelo, contrato y estructura aprobados

Para cada endpoint, indicá qué se valida, dónde se valida, qué código
HTTP corresponde y qué cuerpo de error recibe el cliente.

Revisá, según corresponda, ID inválido, pedido inexistente, pedido
sin ítems, cantidad inválida, producto inexistente, stock insuficiente
y estado o transición inválidos. Incluí las reglas sobre cooperativas
si quedaron aprobadas en el modelo.

Si detectás un caso que el contrato no cubre o una contradicción,
proponé el ajuste por separado para que el equipo lo revise.

Entregá una matriz Markdown con endpoint, condición, capa,
código HTTP y ejemplo de respuesta. No implementes código ni tests.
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
