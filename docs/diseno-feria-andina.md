# Guía de diseño · Feria Andina

El catálogo actual es la primera aplicación del diseño. La referencia visual propone un mercado de alimentos con verdes intensos, superficies redondeadas y fotos protagonistas. Feria Andina aplica esos recursos en una web adaptable, con tipografía editorial y una ficha de cooperativa junto a los productos.

## Base compartida

`web/src/main.tsx` carga el CSS de Bootstrap 5.3, Bootstrap Icons y después `web/src/app/tema.css`. Las interacciones las maneja React. Usá Bootstrap para grilla, espaciado y componentes base, y CSS Modules para detalles propios de cada vista. Consultá la [documentación de Bootstrap para Vite](https://getbootstrap.com/docs/5.3/getting-started/vite/).

| Token                            | Valor                        | Uso                                                                             |
| -------------------------------- | ---------------------------- | ------------------------------------------------------------------------------- |
| `--fa-bosque`                    | `#143d2d`                    | Cabecera, portada y texto sobre superficies claras de énfasis.                  |
| `--fa-acento`                    | `#247449`                    | Precios, enlaces y foco del selector.                                           |
| `--fa-hoja`                      | `#deefdc`                    | Paneles de información y etiquetas de disponibilidad.                           |
| `--fa-lima`                      | `#e4f393`                    | Acción principal sobre verde bosque.                                            |
| `--fa-fondo`                     | `#f5f7ef`                    | Fondo de la aplicación.                                                         |
| `--fa-superficie`                | `#fff`                       | Tarjetas y formularios.                                                         |
| `--fa-texto` / `--fa-secundario` | `#1e3529` / `#51685b`        | Texto principal y detalles secundarios.                                         |
| `--fa-borde` / `--fa-radio`      | `#dce6da` / `1.25rem`        | Bordes y radio de superficies.                                                  |
| `--fa-titulo`                    | Georgia y alternativas serif | Encabezados. Para controles y texto, usá la tipografía de sistema de Bootstrap. |

## Composición y componentes

| Patrón            | Cómo aplicarlo                                                                                                                                                                          |
| ----------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Marco de pantalla | Usá `container fa-contenedor` para alinear cabecera, contenido y pie con un ancho máximo de 1280 px.                                                                                    |
| Encabezados       | Usá `fa-titulo` y un único `h1` por pantalla. Las secciones llevan `h2` y los títulos de tarjetas `h3` en el catálogo.                                                                  |
| Acción principal  | Combiná `btn btn-fa rounded-pill`. Usá un enlace para navegar y un botón para ejecutar una acción.                                                                                      |
| Panel de contexto | Combiná `fa-superficie` con el espaciado de Bootstrap. En el catálogo, contiene el selector y los datos de la cooperativa.                                                              |
| Tarjetas          | Usá `card fa-superficie` y `card-body`. Para el catálogo, la grilla tiene una columna en móviles, dos desde `sm` y tres desde `xl`. El panel de cooperativa pasa al lateral desde `lg`. |
| Estados           | Usá `role="status"` para carga o ausencia de resultados y `role="alert"` para errores. Escribí el estado con texto, incluso al aplicar color.                                           |
| Imágenes e iconos | Usá Bootstrap Icons para acciones y señales conocidas. Ocultá los iconos decorativos a lectores de pantalla. Para productos con fotos, usá un recorte de proporción 3:2.                |

Conservá el foco visible, las etiquetas de formulario y la navegación por teclado al llevar estos patrones a otras pantallas. Revisá cada vista en móvil y escritorio, con texto largo y con datos vacíos o fallidos.

## Datos e imágenes del catálogo

- `GET /api/cooperativas` devuelve `{ cooperativas }` con `id`, `nombre` y `activa`. El selector muestra nombres y el catálogo parte de la primera cooperativa en orden de ID. La ficha se actualiza al cambiar la selección. En caso de indisponibilidad de la base, la API devuelve `503` con `{ error: string }`.
- `GET /api/productos?cooperativaId=…&pagina=1` sigue siendo la fuente de precios y disponibilidad. El precio se muestra en ARS y la etiqueta distingue stock disponible, agotado y sin informar.
- Las fotografías de demostración están en `web/public/imagenes/catalogo/`. Se crearon con el generador de imágenes integrado a partir de dos indicaciones, «fotografía editorial de un mercado cooperativo andino con granos, maíz y legumbres bajo luz natural» y «fotografía de un ingrediente de catálogo sobre fondo verde celadón, con luz suave, en formato 3:2». La asociación por nombre corresponde a los datos de demostración. Para el catálogo funcional, el producto debería referenciar su propia imagen. Los productos sin imagen conservan toda la información de la tarjeta.

## Verificación del diseño

La prueba de interfaz comprueba que al cambiar de cooperativa se actualizan la ficha y los productos. La comparación visual de escritorio y móvil quedó pendiente porque el navegador integrado no estaba disponible y el acceso a Opera no se autorizó.
