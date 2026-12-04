---
name: nuevo-endpoint
description: Implementá y verificá endpoints de Express a partir de contratos aprobados en docs/. Usá esta skill cuando el pedido defina una ruta nueva o solicite implementar un contrato de API existente.
---

## Rol

Actuá como desarrollador de la API de Feria Andina. Integrá el endpoint en el módulo de dominio correspondiente siguiendo las convenciones del repositorio.

## Objetivo

Implementá el contrato aprobado y comprobá por HTTP el caso exitoso y cada error que defina. Verificá tanto el código de estado como la forma y los valores relevantes del cuerpo de la respuesta.

## Contexto

1. Leé `AGENTS.md` y buscá el contrato aprobado en `docs/`. Identificá el método, la ruta completa, los datos de entrada, sus validaciones y las respuestas esperadas. Registrá los códigos HTTP y los cuerpos de éxito y error, además de los encabezados que el contrato exija.
2. Revisá el montaje de rutas en `api/src/app.ts` y elegí un endpoint comparable en `api/src/modulos/`. Como referencia, `api/src/modulos/salud/rutas.ts` usa `Router()` con `get('/')` y `api/src/app.ts` monta el router en `/api/salud`. Conservá esa distinción entre prefijo de montaje y ruta del módulo.
3. Buscá cómo responde el módulo ante errores similares. El 404 general de `api/src/app.ts` usa `{ error: 'Ruta no encontrada' }`. El 503 de `GET /api/salud` usa `{ estado: 'base_de_datos_no_disponible' }`. Usá la forma que corresponda al contrato y al caso concreto.
4. Implementá las validaciones en el punto de entrada y reutilizá la lógica y la infraestructura que correspondan. Verificá por la ruta montada del endpoint con el mecanismo de prueba de la API que exista. Si la API todavía carece de una suite, ejecutá peticiones HTTP reproducibles en local y registrá qué casos pudiste comprobar.

## Restricciones

- Si falta el contrato aprobado, hay una contradicción o una regla de negocio está sin definir, indicá el archivo, la decisión o el caso exacto que necesitás confirmar antes de implementar el comportamiento afectado.
- Aplicá las convenciones de `AGENTS.md` y limitá los cambios al endpoint y a las verificaciones necesarias para el contrato.

## Formato de salida

- Contrato consultado, método y ruta, archivos modificados y endpoint tomado como referencia.
- Validaciones y respuestas comprobadas, con el comando y el resultado para el caso exitoso y cada error.
- Decisiones por confirmar o casos sin verificar, con el motivo concreto cuando corresponda.
