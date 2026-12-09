# Comparativa M1 · calcularTotal

## Herramientas usadas
- Herramienta A: Codex
- Herramienta B: Antigravity

## Comparación
| Criterio | Herramienta A | Herramienta B |
|---|---|---|
| Tiempo hasta una versión aceptable | 1 min 59 seg| 48 seg|
| Correcciones necesarias | Sin Correcciones | Sin Correcciones |
| Tests (¿pasan? ¿cubren casos borde?) | Se cubre los tres casos, sin sugerencias de mas casos | Se cubre los tres casos, sin sugerencias de mas casos |
| Fidelidad a AGENTS.md | Correcto | Correcto |

## Qué acepté, qué corregí y por qué
Se aceptaron permisos de lectura como de escritura, como por ejemplo acceder al AGENTS.md o para la creación de nuevos archivos en la ruta especifica. No se realizaron correcciones manteniendo el promt original para el cual se obtuvieron las siguientes salidas:

Codex:
<img width="694" height="465" alt="image" src="https://github.com/user-attachments/assets/16b7fa5f-6b80-42ef-b43e-9b989639776c" />

Antigrabity:
<img width="1004" height="685" alt="image" src="https://github.com/user-attachments/assets/3d66164f-8067-4e45-8bda-f0868f0d6859" />


## Un caso borde que el prompt no contemplaba

Casos de borde faltan cubrir
*Descuento fuera del rango [0, 1] (< 0 o > 1): Hoy no lanza error; un descuento: 1.5 generaría un subtotal negativo y descuento: -0.2 aplicaría un recargo.
*Precio negativo (item.precio < 0): No se valida; un precio negativo restaría del total.
*Valores no finitos (NaN, Infinity, -Infinity): En JavaScript NaN < 0 es false, así que cantidad: NaN no lanza error. Peor aún: al final NaN || 0 hace que devuelva 0 silenciosamente en lugar de fallar.
*Cantidades límite (cantidad: 0, cantidades decimales como 1.5): cantidad: 0 suma 0, pero no tiene test; y si el dominio solo admite enteros (!Number.isInteger(item.cantidad)), hoy no se rechazan fracciones.
*Descuentos extremos (descuento: 0 y descuento: 1) y acumulación de varios ítems con coma flotante (ej. 0.1 + 0.2): La lógica los soporta, pero no tienen tests dedicados en calcularTotal.test.ts.

## Para qué tarea usaría cada herramienta

Codex : Uso en el desarrollo FrontEnd debido a las múltiples herramientas que integra como así también la generación de contenido, centrado en diseño.
Antigravity: Uso en el desarrollo BackEnd debido a que, en la prueba, la herramienta agrego comentarios para el entendimiento de la funcion como así también el uso de objetos dandole un mejor entendimiento.
