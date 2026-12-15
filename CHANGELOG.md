# Changelog

Este archivo registra los cambios relevantes de Feria Andina. El formato sigue [Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/) y el proyecto usa [SemVer](https://semver.org/lang/es/).

## [Unreleased]

### Added

- Entorno local de desarrollo con los workspaces `api` y `web`, y PostgreSQL mediante Docker Compose.
- Catálogo por cooperativa con nombre, estado, precios en pesos argentinos y disponibilidad. La API expone `GET /api/cooperativas` y `GET /api/productos`.
- Cálculo del carrito con descuentos y redondeo del total a dos decimales.
- Pruebas del catálogo con Supertest y Testing Library, y medición de cobertura del carrito con Vitest.
- Especificación OpenAPI de `GET /api/productos` con parámetros, esquemas y ejemplos de respuesta.
- Inicio de sesión con correo y contraseña para compradores y administradores de cooperativa, con formulario web, `POST /api/auth/login` y aprovisionamiento local de cuentas (RF1).
- Pruebas de los límites de credenciales e intentos, del formulario y del inicio de sesión contra una base PostgreSQL de prueba.
- Alta, edición y baja lógica de productos desde el catálogo de la cooperativa autenticada, con edición de stock y pruebas de integración (RF2).
- Carrito por cooperativa, creación de pedidos pendientes, consulta por identificador y confirmación por el comprador titular (RF3).
- Pruebas de integración de pedidos con PostgreSQL, incluidos los reintentos y la confirmación concurrente con stock limitado.
- Panel de pedidos y avance operativo de Recibido a Preparado y Entregado para la cooperativa titular. El avance conserva el inventario y registra una sola vez la fecha de entrega (RF4).
- Panel de ventas y `GET /api/ventas` para consultar las unidades entregadas por producto y mes de la cooperativa autenticada, con selección de período y pruebas con PostgreSQL (RF5).

### Changed

- Guía de instalación, configuración, ejecución y pruebas de la API y la web, verificada desde una copia limpia.
- Validación de parámetros y consulta paginada de productos separadas del manejo HTTP de la ruta.
- Documentación del MVP con historias de usuario, modelo de datos y contratos OpenAPI para RF1 a RF5. Los contratos de las operaciones pendientes identifican su estado de implementación.
- El catálogo excluye los productos dados de baja antes de paginar.
- El stock se descuenta al confirmar el pedido, después de validar todas sus líneas en una misma transacción.

### Fixed

- El carrito rechaza descuentos fuera del intervalo de `0` a `1`.

### Security

- Los registros de errores de productos omiten los detalles internos de PostgreSQL y la ruta conserva su respuesta `503`.
- La configuración local carga la contraseña de PostgreSQL desde el entorno y Compose la monta como secreto. Se retiró la contraseña incrustada y se invalidó la anterior en la base de desarrollo.
- El login verifica el origen de las escrituras, limita los intentos y guarda hashes de contraseñas y de identificadores de sesión. La sesión se entrega por cookie `HttpOnly`, vence a las ocho horas y se revoca al reemplazarla.
