# Ficha de tienda, versiones mínimas y monetización

Documento de trabajo para App Store (iPad) y Google Play (tablets Android). No contiene datos personales del titular; antes de publicar hay que rellenar el nombre legal y el correo de contacto en las consolas.

## Versiones mínimas de sistema

| Plataforma | Mínimo | Motivo |
|---|---|---|
| iPad | iPadOS 16.0 | Requisito de Stage Manager y de las APIs de PencilKit/UIKit que usa la app; cubre iPad (5.ª generación, 2017) y todos los modelos posteriores, incluidos iPad Air, Pro y mini 5+. |
| Android | Android 10 (API 29) | Android 10+ reúne almacenamiento por ámbito, modo oscuro del sistema, navegación por gestos y soporte multiventana estándar; deja fuera tablets sin actualizar y mantiene el APK compatible con tablets de 3 GB de RAM. Revisar la cuota de mercado exacta en Google Play Console (Estadísticas → Dispositivos) antes de publicar y ajustar el texto si cambia. |

Texto para la ficha: «Requiere iPadOS 16 o posterior» / «Requiere Android 10 o posterior».

## Clasificación por edad propuesta

- **App Store: 4+** en la declaración base (sin datos personales, sin anuncios, sin compras, sin chat ni contenido generado por usuarios compartido). Si se revisa el navegador flotante integrado, Apple puede subir la clasificación; en ese caso declarar «Acceso a internet sin restricciones» y usar **12+**.
- **Google Play: Todos / PEGI 3** con el cuestionario de contenido marcando «Navegador web integrado» y «Compartir ubicación: no». Sin anuncios y sin compras integradas en la versión actual.
- La app no está diseñada específicamente para niños y no recoge datos personales de menores (ver [PRIVACY.md](PRIVACY.md)).

## Privacidad declarada en tienda

- App Store · Privacidad de la app: **«Datos no recopilados»**.
- Google Play · Seguridad de los datos: **«No se recopilan datos»**; datos compartidos: no.
- Permisos declarados: cámara (solo al insertar fotos), micrófono (solo al grabar audio), internet (sincronización opcional, IA con clave propia, navegador opcional). Todos son opcionales salvo internet.
- Sin SDK de anuncios, analítica ni reporte de fallos de terceros. Si en el futuro se añade analítica o reporte de fallos, será **opt-in** y se actualizará esta declaración.

## Monetización transparente

- **Versión gratuita útil de verdad**: todas las funciones del MVP (cuadernos, páginas, lienzo infinito, bolígrafo, marcador, borradores, lazo, mover/escalar/rotar, texto, imágenes, formas, pegatinas, plantillas, anotar PDF, zoom, reordenar páginas, modo claro/oscuro, tutorial, export PDF/PNG/`.bestnotes`, copia local y sincronización opcional) son gratis.
- **Sin anuncios** y sin patrones oscuros (sin cuentas obligatorias, sin muros de pago, sin suscripciones ocultas).
- Si más adelante se añade una versión de pago: **precio único visible** antes de comprar, pago gestionado por la tienda y botón **«Restaurar compras»** visible en Ajustes; nunca se bloquea el acceso a las notas ya creadas.
- En la versión actual no hay compras integradas ni suscripciones que restaurar.

## Textos de ficha (ES / EN)

**Nombre:** BestNotes · Cuadernos y lienzo infinito / BestNotes · Notebooks and infinite canvas

**Subtítulo (App Store, 30 car.):** Cuadernos, PDF y lienzo infinito / Notebooks, PDF and infinite canvas

**Descripción corta (Google Play, 80 car.):** Notas a mano con dedo o lápiz, PDF, plantillas y lienzo infinito. Sin cuenta.

**Descripción larga (resumen):**
- Escribe con el dedo o con lápiz (Apple Pencil, S Pen o stylus genérico). El lápiz añade presión, inclinación y rechazo de palma; el dedo funciona igual de bien.
- Cuadernos con páginas y plantillas (blanco, cuadrícula, rayas, puntos, Cornell) o **lienzo infinito** para colocar ideas libremente.
- Anota PDF como fondo, inserta texto, imágenes, formas y pegatinas.
- Bolígrafo, marcador, borrador por trazo y por píxel, lazo para mover, escalar y rotar.
- Todo se guarda solo en el dispositivo (SQLite). Exporta PDF, PNG y copia abierta `.bestnotes`.
- Sin cuenta obligatoria, sin anuncios, sin analítica. La nube es opcional.
- Accesibilidad: VoiceOver y TalkBack, alto contraste, textos grandes, español e inglés.

**Palabras clave:** notas a mano, cuaderno, PDF, lápiz, stylus, pizarra infinita, handwriting notes, notebook, infinite canvas.

**Capturas a preparar:** biblioteca, cuaderno con plantilla rayada, anotación de PDF, lienzo infinito con zoom, lazo con selección, panel de páginas, modo oscuro, modo alto contraste.

## Estado de publicación

- [x] Documentos legales y ficha preparados en `docs/`.
- [ ] Publicar la URL de privacidad (por ejemplo, en GitHub Pages o la web del proyecto) y ponerla en ambas tiendas.
- [ ] Rellenar nombre legal y correo de contacto en App Store Connect y Play Console.
- [ ] Firmar y subir el build a TestFlight / pista interna.
- [ ] Revisar cuota de mercado de Android en Play Console y confirmar versión mínima.
