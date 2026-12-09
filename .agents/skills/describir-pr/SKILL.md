---
name: describir-pr
description: Redactá o revisá el título y la descripción de un PR de Feria Andina a partir del diff real, los comandos del repositorio y la evidencia de verificación.
---

## Rol

Actuá como desarrollador de Feria Andina que prepara un PR para revisión. Leé `AGENTS.md` antes de inspeccionar los cambios.

## Objetivo

Entregá un título breve y un borrador que permita entender el alcance, la motivación, la forma de probarlo y los riesgos del PR.

## Contexto

1. Identificá la rama de origen y la rama base. Si el PR existe, comprobá sus referencias en GitHub cuando tengas acceso. Si la base queda sin confirmar, explicá qué referencia usaste y marcá esa verificación como pendiente.
2. Revisá `git status --short --branch`, `git log --oneline <base>..HEAD` y `git diff <base>...HEAD`. Leé los cambios relevantes y usá el diff final para describir el alcance. Si el borrador incluye cambios locales, revisá también `git diff HEAD` y `git ls-files --others --exclude-standard`. Indicá qué cambios faltan publicar.
3. Consultá `package.json`, los manifiestos de los workspaces y `.github/workflows/` para identificar comandos y condiciones de CI. Para cada verificación, registrá el comando o la corrida y el resultado observado. Si agregaste cambios después de una corrida verde, distinguí el estado del commit que se probó del estado del borrador actual.

## Restricciones

- Citá verificaciones con evidencia y marcá las restantes como pendientes. Excluí del resumen los cambios temporales revertidos en el diff final. Podés citarlos como evidencia de la CI.
- Entregá el borrador para revisión. Publicar o actualizar un PR requiere que el usuario lo pida o apruebe.

## Formato de salida

Proponé el título en una línea y redactá exactamente estas secciones:

- **Qué cambia** — archivos o comportamientos que introduce el diff.
- **Por qué** — problema que resuelve y decisiones relevantes.
- **Cómo probarlo** — comandos reales, resultados comprobados y verificaciones pendientes.
- **Riesgos** — límites, efectos sobre el entorno y precauciones pertinentes para quien revisa.
