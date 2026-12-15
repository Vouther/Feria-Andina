# Feria Andina

## Requisitos

- Node.js 24 LTS desde `24.11.1`, o una versión LTS posterior, con npm 11 o superior.
- Git y Docker Desktop con Docker Compose v2 para ejecutar PostgreSQL localmente.
- PowerShell en Windows para el flujo de credenciales y los comandos de esta guía.
- Acceso al registro de npm para la primera instalación y puertos locales libres `5433` (PostgreSQL), `3000` (API) y `5173` (web).

## Desarrollo local

### 1. Instalar dependencias

Desde la raíz del repositorio, ejecutá `npm.cmd ci`. El `package-lock.json` de la raíz instala los workspaces `api/` y `web/` en una sola operación.

```powershell
npm.cmd ci
```

### 2. Configurar las variables

⚠️ COMPLETAR · El repo no tiene un `.env.example`. Los comandos siguientes configuran la terminal directamente.

| Variable                   | Uso                                                                                                             |
| -------------------------- | --------------------------------------------------------------------------------------------------------------- |
| `FERIA_DB_PASSWORD`        | Contraseña de PostgreSQL local. Compose la monta como secreto y la API la usa para conectar a `127.0.0.1:5433`. |
| `COMPOSE_DISABLE_ENV_FILE` | Usá `1` para que Compose tome la configuración de la terminal.                                                  |
| `DATABASE_URL`             | Opcional. Tiene prioridad sobre la configuración local de la API y permite conectar a otra base.                |
| `HOST`, `PORT`             | Opcionales para la API. Por defecto usa `127.0.0.1:3000`. Vite reenvía `/api/` a ese puerto.                    |

Solo para una base local nueva, generá la credencial cifrada si todavía no existe. Para un volumen con datos, cargá la credencial correspondiente al rol existente.

```powershell
$archivo = Join-Path $env:LOCALAPPDATA 'FeriaAndina\postgres-password.dpapi'
if (-not (Test-Path -LiteralPath $archivo)) {
  [void][IO.Directory]::CreateDirectory((Split-Path -Parent $archivo))
  $bytes = New-Object byte[] 32
  $generador = [Security.Cryptography.RandomNumberGenerator]::Create()
  try {
    $generador.GetBytes($bytes)
    $segura = ConvertTo-SecureString ([Convert]::ToBase64String($bytes)) -AsPlainText -Force
    ConvertFrom-SecureString $segura | Set-Content -LiteralPath $archivo -Encoding ASCII -NoNewline
  } finally {
    [Array]::Clear($bytes, 0, $bytes.Length)
    $generador.Dispose()
  }
}
```

Cargá la credencial en la terminal que vaya a usar Docker Compose o la API:

```powershell
$archivo = Join-Path $env:LOCALAPPDATA 'FeriaAndina\postgres-password.dpapi'
$segura = Get-Content -LiteralPath $archivo -Raw | ConvertTo-SecureString
$env:FERIA_DB_PASSWORD = [Net.NetworkCredential]::new('', $segura).Password
$env:COMPOSE_DISABLE_ENV_FILE = '1'
```

### 3. Levantar PostgreSQL y aplicar el esquema

Con Docker Desktop iniciado, ejecutá desde la terminal donde cargaste la credencial:

```powershell
docker compose up -d --wait postgres
```

Para inicializar el catálogo, el inicio de sesión, los pedidos y el índice de ventas, ejecutá desde la misma terminal:

```powershell
Get-Content -Encoding UTF8 -Raw api/sql/001_catalogo.sql |
  docker compose exec -T postgres psql -v ON_ERROR_STOP=1 -U feria -d feria_andina
Get-Content -Encoding UTF8 -Raw api/sql/002_stock_productos.sql |
  docker compose exec -T postgres psql -v ON_ERROR_STOP=1 -U feria -d feria_andina
Get-Content -Encoding UTF8 -Raw api/sql/003_autenticacion.sql |
  docker compose exec -T postgres psql -v ON_ERROR_STOP=1 -U feria -d feria_andina
Get-Content -Encoding UTF8 -Raw api/sql/004_pedidos.sql |
  docker compose exec -T postgres psql -v ON_ERROR_STOP=1 -U feria -d feria_andina
Get-Content -Encoding UTF8 -Raw api/sql/005_ventas.sql |
  docker compose exec -T postgres psql -v ON_ERROR_STOP=1 -U feria -d feria_andina
```

En una base recién inicializada, las tablas están vacías. ⚠️ COMPLETAR · El repo todavía no tiene un comando para cargar datos de ejemplo.

### 4. Levantar la API y la web

Desde la raíz, en la terminal con la credencial cargada, ejecutá:

```powershell
npm.cmd run dev:api
```

En otra terminal, también desde la raíz, ejecutá:

```powershell
npm.cmd run dev:web
```

Abrí <http://127.0.0.1:5173> para ver el catálogo. La ruta <http://127.0.0.1:3000/api/salud> devuelve `200` si la base responde y `503` si está inaccesible.

Para detener PostgreSQL conservando sus datos, ejecutá `docker compose stop postgres` desde la terminal donde cargaste la credencial.

### Puertos ocupados

Si ya está corriendo otra copia, liberá los puertos antes de seguir el flujo por defecto. Para verificar una copia en paralelo, usá otro proyecto de Compose y otro puerto publicado para PostgreSQL. Apuntá `DATABASE_URL` a esa base y usá `PORT` para cambiar el puerto de la API.

Para cambiar solo el puerto web, ejecutá `npm.cmd run dev --workspace web -- --port 15173`. Si también cambiaste el puerto de la API, ajustá el destino de `/api/` en una configuración alternativa de Vite. Con la ruta absoluta de esa configuración en `$configVite`, ejecutá:

```powershell
npm.cmd run dev --workspace web -- --config $configVite --configLoader native --port 15173
```

## Inicio de sesión

Creá la primera cuenta desde la raíz, con la conexión de PostgreSQL ya configurada. La consola pide la contraseña sin mostrarla. El script recibe la contraseña por entrada estándar y PostgreSQL guarda su hash.

```powershell
$contrasena = Read-Host 'Contraseña de la cuenta' -AsSecureString
$codificacionAnterior = $OutputEncoding
try {
  $OutputEncoding = [Text.UTF8Encoding]::new($false)
  [Net.NetworkCredential]::new('', $contrasena).Password |
    node api/src/modulos/autenticacion/crear-usuario.ts comprador@example.com comprador
} finally {
  $OutputEncoding = $codificacionAnterior
  $contrasena.Dispose()
}
```

Para aprovisionar una cuenta administradora, usá `cooperativa` como rol y agregá el ID de su cooperativa existente como último argumento. Abrí la web y elegí **Iniciar sesión**. La API permite cinco intentos por correo y treinta por dirección de conexión cada quince minutos. Una red detrás de un proxy comparte el límite de la dirección que ve Express.

La API acepta por defecto el origen local `http://127.0.0.1:5173`. Si cambiás el puerto de Vite, definí `FERIA_WEB_ORIGEN` en la terminal de API antes de iniciarla. En producción, serví web y API bajo el mismo origen HTTPS y configurá ese origen sin barra final. La API establece una cookie `HttpOnly` de ocho horas.

## Catálogo

Para publicar, editar o dar de baja productos, iniciá sesión con una cuenta de cooperativa y abrí **Gestionar productos** en su catálogo. Podés informar el stock o dejarlo vacío si no lo conocés. La baja retira el producto del catálogo y conserva su registro. Consultá [OpenAPI](docs/openapi.yaml) para los permisos, las validaciones y las respuestas de las tres operaciones.

En la página principal, elegí una cooperativa por nombre. El selector consulta `/api/cooperativas` y la ficha muestra su nombre, ID y estado. Para montar el componente desde otra pantalla, importá `Catalogo` de `web/src/modulos/catalogo/Catalogo.tsx` y usalo dentro del `Provider` del almacén existente:

```tsx
<Catalogo cooperativaId={7} />
```

El catálogo solicita la página 1 a `/api/productos` con el ID seleccionado. La respuesta contiene `{ productos }` y cada producto tiene `id`, `nombre`, `precio` como cadena decimal y `stock` como entero no negativo o `null`. Un `0` se muestra como **Sin stock** y `null` como **Stock no informado**. En una base que ya tiene las tablas del catálogo, aplicá `002_stock_productos.sql` para incorporar este campo.

Consultá la [documentación del catálogo](docs/catalogo.md) para ver el flujo de Redux y las pruebas, y la [guía de diseño](docs/diseno-feria-andina.md) para reutilizar los estilos. [OpenAPI](docs/openapi.yaml) documenta las operaciones del MVP y marca las que todavía están pendientes.

## Pedidos

Iniciá sesión como comprador y agregá productos al carrito desde el catálogo. Ajustá las cantidades, creá los pedidos agrupados por cooperativa y confirmá cada pedido. Crear un pedido deja el inventario intacto. Al confirmar, la API valida el stock de cada línea y descuenta las cantidades en una sola transacción. Si falta disponibilidad, el pedido sigue pendiente. Podés volver a consultarlo desde el carrito con su número.

Si falla la creación para una cooperativa, los pedidos de las otras se conservan y el carrito mantiene los productos del grupo fallido. Cada pedido guarda el precio del momento de la creación. El catálogo actual registra descuento cero.

Si administrás una cooperativa, abrí **Gestionar pedidos** y consultá un pedido propio por su número. El panel muestra la siguiente acción disponible en la secuencia **Recibido → Preparado → Entregado**. El avance conserva precios, cantidades e inventario. La primera entrega guarda su fecha y un reintento conserva esa fecha.

El [contrato de pedidos](docs/api-pedidos.md) describe la creación, consulta, confirmación y el avance operativo.

## Ventas

Iniciá sesión como administrador de cooperativa y abrí **Ventas**. Elegí los meses de inicio y fin y seleccioná **Consultar ventas**. El reporte muestra las unidades entregadas de la cooperativa por producto y mes. Incluye ambos meses según el horario de Buenos Aires.

La API atiende `GET /api/ventas?desde=2026-02&hasta=2026-03` y toma la cooperativa de la sesión autenticada. [Contrato OpenAPI](docs/openapi.yaml)

## Estructura

```text
api/sql/               Scripts de esquema del catálogo
api/src/
├── infraestructura/   Conexiones a servicios externos
├── modulos/            Rutas y lógica agrupadas por dominio
├── app.ts              Configuración de Express
└── servidor.ts         Arranque y cierre del servidor HTTP
web/src/
├── app/                Composición de React y configuración de Redux
├── modulos/            Componentes y datos agrupados por dominio
└── main.tsx            Punto de entrada de React
docs/                  Contratos, guías y bitácoras
```

Cada workspace declara sus dependencias. El `package-lock.json` de la raíz fija la instalación de ambos. Mantené las reglas de negocio en el módulo al que pertenecen y mové código a una carpeta compartida cuando tenga varios consumidores.

## Tests y verificaciones

Ejecutá estos comandos desde la raíz después de instalar las dependencias. Las suites automatizadas simulan la base de datos o las respuestas HTTP.

```powershell
npm.cmd test --workspace api
npm.cmd test --workspace web
```

- `npm.cmd run check` ejecuta ESLint y luego los tests de `api` y `web`. Devuelve error si falla algún paso.
- `npm.cmd run typecheck`, `npm.cmd run lint` y `npm.cmd run format:check` se pueden ejecutar por separado.
- `npm.cmd run build` genera `api/dist/` y `web/dist/`.
- `npm.cmd run format` aplica el formato del proyecto.

Para ejecutar la integración de RF1, configurá `FERIA_RF1_TEST_DATABASE_URL` en la terminal con la conexión a una base PostgreSQL dedicada, llamada `feria_pruebas` o con el prefijo `feria_pruebas_`. La cuenta debe poder crear esquemas. La prueba aplica las migraciones en un esquema único y lo elimina al terminar.

```powershell
node --test api/src/modulos/autenticacion/rutas.integracion.test.ts
```

Sin esa variable, la suite habitual omite la integración y ejecuta las pruebas de RF1 con dobles de PostgreSQL.

Para RF2, usá el mismo tipo de base de prueba con `FERIA_RF2_TEST_DATABASE_URL` y ejecutá `node --test api/src/modulos/productos/gestion.integracion.test.ts`. Esta suite también aplica las migraciones en su propio esquema y lo elimina al terminar.

Para RF3 a RF5, configurá `FERIA_RF3_TEST_DATABASE_URL` y ejecutá `node --test api/src/modulos/pedidos/rutas.integracion.test.ts`. La suite usa un esquema aislado y comprueba creación, consulta, confirmación, permisos de la cooperativa, avance operativo y agrupación de ventas por mes de entrega.

El formato del proyecto usa finales de línea LF. Si Git entrega archivos con CRLF en Windows, `npm.cmd run format:check -- --end-of-line auto` permite distinguir esas diferencias de otros problemas de formato.

Usá [Conventional Commits](https://www.conventionalcommits.org/es/v1.0.0/) para los mensajes de commit.
