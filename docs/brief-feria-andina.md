# El brief de Feria Andina

El brief de Feria Andina: el cliente, los usuarios, los requerimientos funcionales y no funcionales, el alcance del MVP y los criterios de éxito.

## El pedido del cliente

**Lucía · product owner**

Lucía vuelve de la reunión con Rosa Vilte, de la cooperativa «Manos de la Quebrada»: «Necesitamos dejar de perder pedidos. En la última feria anotamos 40 en un cuaderno y por WhatsApp llegaron otros tantos. No sabemos qué tenemos en stock ni qué se vendió más en el mes».

Cardón Software tiene que entregar un MVP que lo resuelva. Ese MVP lo construye tu equipo.

## Para quién

### 🧶 La cooperativa

Publica su catálogo, controla el stock, recibe pedidos y ve qué se vende.

### 🛒 El comprador

Mira los productos de una cooperativa, arma un pedido y lo confirma.

## Requerimientos funcionales (el MVP)

| #   | Requerimiento                                                                 | Lo empezaste en                  |
| --- | ----------------------------------------------------------------------------- | -------------------------------- |
| RF1 | Dos roles, cooperativa y comprador, con login simple                          | M1–M2 (diseño de la API)         |
| RF2 | ABM de productos con stock                                                    | M3 (catálogo y `GET /productos`) |
| RF3 | El comprador arma un pedido y lo confirma; no se puede pedir más que el stock | M4 (`POST /pedidos`, 409)        |
| RF4 | La cooperativa cambia el estado del pedido: recibido → preparado → entregado  | M4 (control de acceso)           |
| RF5 | Panel con ventas por producto y por mes                                       | Nuevo en este módulo             |

## Requerimientos no funcionales

| Tipo           | Qué se espera                                                                                   |
| -------------- | ----------------------------------------------------------------------------------------------- |
| Seguridad      | Cada cooperativa ve y modifica solo lo suyo. Consultas parametrizadas. Sin secretos en el repo. |
| Calidad        | Tests de las reglas de negocio (con casos borde) y de integración de los endpoints principales. |
| Automatización | Pipeline de CI que corre lint y tests en cada PR y bloquea el merge si fallan.                  |
| Usabilidad     | Se usa bien en celular: muchas cooperativas trabajan desde el teléfono en la feria.             |
| Mantenibilidad | README que alguien nuevo puede seguir, OpenAPI actualizado y TypeScript sin `any`.              |

## Criterios de éxito

- ✔️ Se puede hacer el recorrido completo en vivo: publicar, pedir, cambiar estado, ver ventas.
- ✔️ El pipeline está en verde en main.
- ✔️ El README funciona en una carpeta limpia.
- ✔️ La bitácora muestra cómo se usó la IA y qué impacto tuvo.
