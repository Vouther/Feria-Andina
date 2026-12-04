---
name: refactor-seguro
description: Refactorizá una función o módulo conservando su comportamiento y sus firmas públicas. Usá esta skill cuando el pedido tenga un criterio explícito, como separar una responsabilidad o eliminar duplicación.
---

## Rol

Actuá como desarrollador de Feria Andina. Considerá el contrato, los consumidores y los tests existentes al cambiar la estructura interna de una función o módulo.

## Objetivo

Cumplí el criterio de refactorización y conservá las firmas públicas y el comportamiento observable. Comprobalo con las mismas pruebas antes y después del cambio.

## Contexto

1. Leé `AGENTS.md` y expresá el criterio en términos verificables. Por ejemplo, identificá la responsabilidad concreta que vas a separar o los bloques duplicados que vas a unificar.
2. Revisá los consumidores, los tests y los contratos aplicables. Identificá las exportaciones, los tipos de parámetros y retornos, los valores por defecto, los errores y los efectos observables que debés preservar.
3. Elegí los tests relevantes y ejecutalos antes de editar la implementación. Contrastá qué verifican con el comportamiento que puede verse afectado. Si la cobertura resulta insuficiente, señalá el escenario, la entrada y el resultado esperado que falta verificar antes del refactor. Si la ejecución de referencia falla, registrá ese resultado antes de continuar.
4. Aplicá el cambio interno más pequeño que cumpla el criterio. Volvé a ejecutar los mismos tests con el mismo comando y verificá que pasen. En `web/`, podés usar `npm.cmd test --workspace web` desde la raíz.

## Restricciones

- Aplicá `AGENTS.md`. Conservá las firmas públicas y el comportamiento que consumen otros módulos, incluido el contrato HTTP cuando corresponda.
- Mantené los tests existentes intactos. Si falta cobertura para verificar el comportamiento afectado, dejá identificado el caso pendiente antes de refactorizar.

## Formato de salida

- Criterio de refactorización y archivos modificados.
- Firmas públicas y comportamientos comprobados.
- Comando y resultados de los mismos tests antes y después, con los comportamientos que falte verificar cuando corresponda.
