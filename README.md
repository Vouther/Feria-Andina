# Feria Andina

## Requisitos

- Node.js 24 LTS o una versión LTS posterior, con npm 11 o superior.
- Git y Docker Desktop con Docker Compose v2 para ejecutar PostgreSQL localmente.

## Desarrollo local

Desde la raíz del repositorio, con Docker Desktop iniciado, ejecutá en PowerShell:

```powershell
npm.cmd ci
$archivo = Join-Path $env:LOCALAPPDATA 'FeriaAndina\postgres-password.dpapi'
```

Solo para una base local nueva, generá la credencial cifrada si todavía no existe. Si ya tenés un volumen con datos, usá la credencial que corresponda al rol existente.

```powershell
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

Levantá PostgreSQL desde la terminal donde cargaste la credencial:

```powershell
docker compose up -d --wait postgres
```

Para inicializar el catálogo que usa `GET /api/productos`, ejecutá desde la misma terminal:

```powershell
Get-Content -Encoding UTF8 -Raw api/sql/001_catalogo.sql |
  docker compose exec -T postgres psql -v ON_ERROR_STOP=1 -U feria -d feria_andina
Get-Content -Encoding UTF8 -Raw api/sql/002_stock_productos.sql |
  docker compose exec -T postgres psql -v ON_ERROR_STOP=1 -U feria -d feria_andina
```

Abrí dos terminales en la raíz. En la primera cargá la credencial como se indica arriba y ejecutá `npm.cmd run dev:api`. En la segunda ejecutá `npm.cmd run dev:web`. Abrí <http://127.0.0.1:5173> para ver el catálogo. La ruta <http://127.0.0.1:3000/api/salud> devuelve HTTP 200 si la base responde y HTTP 503 si está inaccesible.

Vite reenvía `/api/` al puerto `3000` en desarrollo. La API usa PostgreSQL en `127.0.0.1:5433` y toma la contraseña de `FERIA_DB_PASSWORD`. La credencial se guarda cifrada con DPAPI en el perfil local de Windows. Compose la monta como secreto. Para usar otra instancia, exportá `DATABASE_URL` en la terminal de la API antes de arrancarla.

Para detener PostgreSQL conservando sus datos, ejecutá `docker compose stop postgres` desde la terminal donde cargaste la credencial.

## Catálogo

En la página principal, elegí una cooperativa por nombre. El selector consulta `/api/cooperativas` y la ficha muestra su nombre, ID y estado. Para montar el componente desde otra pantalla, importá `Catalogo` de `web/src/modulos/catalogo/Catalogo.tsx` y usalo dentro del `Provider` del almacén existente:

```tsx
<Catalogo cooperativaId={7} />
```

El catálogo solicita la página 1 a `/api/productos` con el ID seleccionado. La respuesta contiene `{ productos }` y cada producto tiene `id`, `nombre`, `precio` como cadena decimal y `stock` como entero no negativo o `null`. Un `0` se muestra como **Sin stock** y `null` como **Stock no informado**. En una base que ya tiene las tablas del catálogo, aplicá `002_stock_productos.sql` para incorporar este campo.

Consultá la [documentación del catálogo](docs/catalogo.md) para ver los parámetros, errores de la API, flujo de Redux y pruebas. La [guía de diseño de Feria Andina](docs/diseno-feria-andina.md) explica cómo reutilizar los estilos en otras pantallas.

## Estructura

```text
api/src/
├── infraestructura/   Conexiones a servicios externos
├── modulos/            Rutas y lógica agrupadas por dominio
├── app.ts              Configuración de Express
└── servidor.ts         Arranque y cierre del servidor HTTP
web/src/
├── app/                Composición de React y configuración de Redux
├── modulos/            Componentes y datos agrupados por dominio
└── main.tsx            Punto de entrada de React
```

Cada workspace declara sus dependencias. El `package-lock.json` de la raíz fija la instalación de ambos. Mantené las reglas de negocio en el módulo al que pertenecen y mové código a una carpeta compartida cuando tenga varios consumidores.

## Verificaciones

- `npm.cmd run check` verifica tipos, ESLint y formato.
- `npm.cmd test --workspace api` ejecuta las pruebas HTTP de la API.
- `npm.cmd test --workspace web` ejecuta las pruebas web, incluidas las de React Testing Library para el catálogo.
- `npm.cmd run build` genera `api/dist/` y `web/dist/`.
- `npm.cmd run format` aplica el formato del proyecto.

Usá [Conventional Commits](https://www.conventionalcommits.org/es/v1.0.0/) para los mensajes de commit.
