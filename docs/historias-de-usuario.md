# Historias de usuario del MVP de Feria Andina

Historias derivadas de los requerimientos RF1 a RF5 del [brief de Feria Andina](brief-feria-andina.md). Las estimaciones son relativas.

## RF1 · Inicio de sesión y roles · M

«Como persona usuaria de Feria Andina, quiero iniciar sesión con mi cuenta de cooperativa o de comprador, para acceder a las funciones que me corresponden».

Implementación en el [PR #2 · Inicio de sesión y roles](https://github.com/Vouther/Feria-Andina/pull/2).

### Criterios de aceptación

- Con credenciales válidas de cooperativa, se inicia sesión con el rol de cooperativa.
- Con credenciales válidas de comprador, se inicia sesión con el rol de comprador.
- Con credenciales inválidas, se rechaza el acceso.

## RF2 · Gestión de productos y stock · M

«Como cooperativa, quiero dar de alta, modificar y dar de baja productos con su stock, para mantener actualizado mi catálogo».

Implementación en el [PR #3 · Gestión de productos y stock](https://github.com/Vouther/Feria-Andina/pull/3).

### Criterios de aceptación

- Al dar de alta un producto con su stock, aparece en el catálogo de la cooperativa con la disponibilidad registrada.
- Al modificar un producto o su stock, el catálogo refleja el cambio. Al darlo de baja, deja de aparecer.
- Una cooperativa no puede modificar ni dar de baja productos de otra.

## RF3 · Armado y confirmación de pedidos · L

«Como comprador, quiero armar y confirmar un pedido con productos del catálogo, para encargar las cantidades que necesito según el stock disponible».

Implementación en el [PR #4 · Armado y confirmación de pedidos](https://github.com/Vouther/Feria-Andina/pull/4).

### Criterios de aceptación

- El comprador puede seleccionar productos e indicar la cantidad de cada uno al armar el pedido.
- Se puede confirmar un pedido cuando todas las cantidades son menores o iguales al stock disponible, incluso si alguna coincide exactamente con el stock.
- Si al confirmar alguna cantidad supera el stock disponible, el pedido no se confirma.

## RF4 · Estados del pedido · M

«Como cooperativa, quiero actualizar el estado de mis pedidos, para registrar cuáles recibí, preparé y entregué».

Implementación en el [PR #5 · Estados del pedido](https://github.com/Vouther/Feria-Andina/pull/5).

### Criterios de aceptación

- Un pedido recibido puede pasar a preparado, y uno preparado puede pasar a entregado.
- Si se intenta saltar una etapa o volver a un estado anterior, el pedido conserva su estado.
- Una cooperativa no puede cambiar el estado de un pedido de otra.

## RF5 · Panel de ventas · M

«Como cooperativa, quiero consultar mis ventas por producto y por mes, para saber qué productos se venden más y cómo varían las ventas a lo largo del tiempo».

Implementación en el [PR #6 · Panel de ventas](https://github.com/Vouther/Feria-Andina/pull/6).

### Criterios de aceptación

- Si hay ventas de dos productos en un mismo mes, el panel muestra el total de cada producto por separado.
- Si un mismo producto tiene ventas en dos meses, el panel muestra cada total en el mes correspondiente.
- Si otra cooperativa registra ventas en el mismo mes, esas ventas quedan fuera del panel de la cooperativa que consulta.
