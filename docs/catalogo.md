# Catálogo · Implementación

El catálogo muestra los productos de una cooperativa, su precio en pesos argentinos y su disponibilidad. En la pantalla principal, el selector lista las cooperativas por nombre. Al elegir una, se actualizan la ficha con nombre, ID y estado, y el listado de productos. La pantalla consulta la primera página. La API también acepta páginas posteriores.

## API y datos

Express monta los routers del catálogo bajo `/api`. En desarrollo, Vite reenvía ese prefijo a la API del puerto `3000`.

### `GET /api/cooperativas`

Devuelve `200` con `{ cooperativas }`. Cada elemento contiene `id` como cadena, `nombre` como cadena y `activa` como booleano. El listado se ordena por ID ascendente e incluye los registros activos e inactivos. Si no hay registros, devuelve `200` con `{"cooperativas":[]}`.

### `GET /api/productos`

| Parámetro       | Requisito                                                                          |
| --------------- | ---------------------------------------------------------------------------------- |
| `cooperativaId` | Obligatorio. Entero positivo seguro de JavaScript, enviado como dígitos decimales. |
| `pagina`        | Opcional. Mismo formato. Empieza en `1` y el valor por defecto es `1`.             |

Los parámetros inválidos o repetidos se rechazan antes de consultar PostgreSQL. La consulta filtra por `cooperativa_id`, ordena por ID ascendente y devuelve hasta 20 productos por página. El filtro, el límite y el desplazamiento se pasan como parámetros SQL.

Ejemplo de respuesta `200` para `GET /api/productos?cooperativaId=1&pagina=1`.

```json
{
  "productos": [
    { "id": "1", "nombre": "Quinoa andina", "precio": "1250.50", "stock": 18 },
    { "id": "2", "nombre": "Amaranto inflado", "precio": "980.00", "stock": 0 },
    { "id": "3", "nombre": "Maíz morado", "precio": "1450.00", "stock": null }
  ]
}
```

`precio` es una cadena decimal en ARS que proviene de `precio_lista_actual`. `stock` es un entero no negativo o `null` si no está informado. Si la cooperativa no tiene productos, el ID no coincide con ninguna cooperativa o la página queda fuera del listado, la respuesta es `200` con `{"productos":[]}`.

### Errores HTTP

| Endpoint            | Condición                          | HTTP  | Cuerpo JSON                                             |
| ------------------- | ---------------------------------- | ----- | ------------------------------------------------------- |
| `/api/productos`    | `cooperativaId` ausente o inválido | `400` | `{"error":"cooperativaId debe ser un entero positivo"}` |
| `/api/productos`    | `pagina` inválida                  | `400` | `{"error":"pagina debe ser un entero positivo"}`        |
| `/api/productos`    | Falla la consulta a PostgreSQL     | `503` | `{"error":"No se pudieron consultar los productos"}`    |
| `/api/cooperativas` | Falla la consulta a PostgreSQL     | `503` | `{"error":"No se pudieron consultar las cooperativas"}` |

## Frontend

1. [`App.tsx`](../web/src/app/App.tsx) carga las cooperativas con [`consultarCooperativas`](../web/src/modulos/catalogo/cooperativa.ts). El listado y la selección quedan en el estado local de React. La primera cooperativa se selecciona por defecto cuando hay resultados.
2. [`Catalogo.tsx`](../web/src/modulos/catalogo/Catalogo.tsx) recibe un `cooperativaId` numérico y dispara `cargarProductos` con `useAppDispatch`. Lee `estado.catalogo` con `useAppSelector`. Cancela la solicitud anterior cuando cambia la cooperativa o se desmonta el componente.
3. [`catalogoSlice.ts`](../web/src/modulos/catalogo/catalogoSlice.ts) implementa el thunk con Redux Toolkit y maneja los estados `inicial`, `cargando`, `listo` y `error`. Un error HTTP o una respuesta con formato inválido rechaza la carga. El ID de solicitud evita que una respuesta anterior sobrescriba la selección actual. El reducer está registrado en [`almacen.ts`](../web/src/app/almacen.ts).
4. [`TarjetaProducto.tsx`](../web/src/modulos/catalogo/TarjetaProducto.tsx) recibe un `Producto`. Muestra el nombre como encabezado, formatea el precio con `Intl.NumberFormat` en `es-AR` y distingue **Stock disponible**, **Sin stock** para `0` y **Stock no informado** para `null`.

Para reutilizar el listado, montá `<Catalogo cooperativaId={1} />` dentro del `Provider` del almacén existente. Los estilos y el tratamiento de fotografías están en la [guía de diseño](diseno-feria-andina.md).

## Ejecución y pruebas

Seguí el [inicio local del README](../README.md#desarrollo-local) para levantar PostgreSQL y aplicar los scripts `001_catalogo.sql` y `002_stock_productos.sql`. Después ejecutá `npm.cmd run dev:api` y `npm.cmd run dev:web` en terminales separadas. Si la base está vacía, el selector muestra el estado sin cooperativas hasta que se carguen datos.

Para consultar la API directamente desde PowerShell:

```powershell
curl.exe -i http://127.0.0.1:3000/api/cooperativas
curl.exe -i 'http://127.0.0.1:3000/api/productos?cooperativaId=1&pagina=1'
```

| Comando desde la raíz          | Cobertura del catálogo                                                                                                                                                                                         |
| ------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm.cmd test --workspace api` | Supertest verifica la respuesta válida, la paginación, los errores `400` y que una entrada inválida se rechace antes de consultar la base. Los tests simulan las consultas de PostgreSQL.                      |
| `npm.cmd test --workspace web` | Testing Library verifica la selección de cooperativa, la carga, los errores y el descarte de respuestas anteriores. Las pruebas de la tarjeta consultan por rol de encabezado y por texto para precio y stock. |
| `npm.cmd run check`            | Verifica tipos de ambos workspaces, ESLint y formato.                                                                                                                                                          |
