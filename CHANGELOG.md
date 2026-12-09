# Changelog

Este archivo registra los cambios relevantes de Feria Andina. El formato sigue [Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/) y el proyecto usa [SemVer](https://semver.org/lang/es/).

## [Unreleased]

### Added

- Entorno local de desarrollo con los workspaces `api` y `web`, y PostgreSQL mediante Docker Compose.
- Catálogo por cooperativa con nombre, estado, precios en pesos argentinos y disponibilidad. La API expone `GET /api/cooperativas` y `GET /api/productos`.
- Cálculo del carrito con descuentos y redondeo del total a dos decimales.
- Pruebas del catálogo con Supertest y Testing Library, y medición de cobertura del carrito con Vitest.
- Especificación OpenAPI de `GET /api/productos` con parámetros, esquemas y ejemplos de respuesta.

### Changed

- Guía de instalación, configuración, ejecución y pruebas de la API y la web, verificada desde una copia limpia.
- Validación de parámetros y consulta paginada de productos separadas del manejo HTTP de la ruta.

### Fixed

- El carrito rechaza descuentos fuera del intervalo de `0` a `1`.

### Security

- Los registros de errores de productos omiten los detalles internos de PostgreSQL y la ruta conserva su respuesta `503`.
- La configuración local carga la contraseña de PostgreSQL desde el entorno y Compose la monta como secreto. Se retiró la contraseña incrustada y se invalidó la anterior en la base de desarrollo.
