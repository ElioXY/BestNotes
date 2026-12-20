# BestNotes nativo (Android + iOS)

Apps nativas reales para Android e iOS. La interfaz usa Jetpack Compose y SwiftUI; no usa HTML/CSS. La app web/Capacitor anterior sigue en `src/`, `android/` e `ios/` como referencia.

## Estructura

- `shared/`: módulo Kotlin Multiplatform con modelo de datos, códecs JSON compatibles, plantillas, biblioteca, fusión de sincronización por última escritura, tareas de estudio, matemática de tinta, lazo, regla, carpetas y reconocimiento de formas. Lo usan Android **e iOS** (`Shared.framework`).
- `androidApp/`: app Android nativa con Jetpack Compose y Canvas nativo.
- `iosApp/`: app iOS nativa con SwiftUI, PencilKit y WebKit. Enlaza `Shared.framework` en Xcode y usa la lógica Kotlin compartida para IDs, fusión de biblioteca y formas automáticas.

## Funciones implementadas

### Motor de tinta e entrada (plan en `PLAN.md`)
- Suavizado Catmull-Rom centrípeto → Bézier cúbicas que pasa por todos los puntos guardados; el mismo motor (KMP) se usa en Android y en iOS para los trazos vectoriales.
- Dedos y lápiz por igual: con dedo la presión se deduce de la velocidad; con lápiz se guardan presión, inclinación y marca de tiempo (campos opcionales compatibles con los datos anteriores).
- Rechazo de palma heurístico (contacto muy grande o segundo puntero mientras se escribe) sin bloquear el trazo normal con dedo. En iOS PencilKit aporta predicción, toques coalescidos y rechazo nativo; en Android se usa el historial de `MotionEvent` y `requestUnbufferedDispatch` con stylus.
- Borrador por trazo y **borrador por píxel vectorial** (divide el trazo sin convertirlo en bitmap).
- Lazo: mover, **girar 90° y ampliar/reducir** la selección. En Android el historial de deshacer/rehacer guarda la página completa (trazos, textos, imágenes, pegatinas y grabaciones).
- Guardado atómico en Android y debounce de 500 ms en iOS, con volcado al salir de la app.
- Tests del motor en `shared/src/commonTest/.../InkEngineTest.kt` (suavizado, dedo/lápiz simulado, palma, borrador, selección, persistencia).

### Biblioteca y carpetas
- Plantillas de estudio, cuadernos, favoritos, búsqueda por título, renombrar, duplicar y eliminar. Cuadrícula adaptativa de tarjetas pequeñas (3 columnas en móvil, 6–8 en iPad/tablet).
- **Pizarra:** plantilla «Pizarra» (primera en «Empieza con una plantilla») que crea un cuaderno abierto directamente en el lienzo infinito, con distintivo «Pizarra» en su tarjeta. El botón de la barra superior del cuaderno cambia entre páginas y pizarra.
- **Carpetas:** crear con el botón destacado «Nueva carpeta», renombrar (iOS) o eliminar y mover cuadernos a una carpeta. Filtros «Todos», «Sin carpeta» y por carpeta. Las carpetas se sincronizan y se guardan en copias de seguridad.
- Importar PDF como cuaderno con una página por hoja.
- Ajustes: tema, IA, sincronización, papel, copias de seguridad y dispositivo.

### Cuaderno
- **Android:** pluma, bolígrafo y pincel con presión, subrayador, borrador de trazos, lazo con selección y movimiento, texto, cinta, puntero láser, regla con ajuste, zoom 75–300 % con los botones o con pinza de dos dedos y paneo con dos dedos, deshacer/rehacer.
- **iOS:** motor PencilKit nativo (Apple Pencil, presión, inclinación, goma, lazo y regla) y zoom nativo con pinza de dos dedos. Las herramientas están en una barra fija sobre la página (Bolígrafo, Marcador, Borrador, Lazo, Regla y colores), sin selector flotante; las acciones de la página (IA, Estudio, Buscar, Páginas, Compartir, Imagen, Cámara, Sticker y Grabar) se abren desde un solo botón «Más» en la barra inferior.
- **Vista dividida:** abre dos cuadernos a la vez, en paralelo, con lienzo y herramientas propias en cada panel. Se abre desde Herramientas de estudio → «Dos notas a la vez».
- **Formas automáticas:** con la opción activada (Ajustes → Escritura y papel), un trazo de bolígrafo se convierte en línea, cuadrado, rectángulo, triángulo, rombo, paralelogramo, trapecio, pentágono, hexágono, heptágono, octágono, círculo, elipse, estrella, destello o corazón. Android reconoce al levantar el lápiz; iOS espera una pausa breve y sustituye el trazo. Ambos usan el mismo reconocedor Kotlin compartido.
- **Tinta entre plataformas:** los trazos de PencilKit se guardan también como vectores en `page.strokes` y se ven en Android. Los trazos de Android se dibujan en iOS en la capa de papel y se exportan a PDF. La tinta de PencilKit conserva su edición nativa en iOS.
- Papel liso, rayas, estrecho, cuadrícula, puntos, milimétrico, música y Cornell; colores blanco, marfil, amarillo, verde y oscuro; vertical y horizontal.
- Insertar imágenes desde galería y cámara, stickers, grabación de audio y reproducción.
- Búsqueda dentro del cuaderno, gestión de páginas (añadir, duplicar, eliminar) y cambio de papel.
- Exportar a PDF real (con fondo PDF, trazos, textos e imágenes), exportar Markdown y copiar referencia.

### PDF
- Importar, renderizar como fondo de página (PdfRenderer en Android, PDFKit en iOS) y exportar el cuaderno a PDF.

### IA (clave propia)
- Proveedores: OpenAI, Anthropic, Gemini, OpenRouter y compatible con OpenAI (Ollama, LM Studio…).
- Resumir, corregir, traducir, preguntar e insertar la respuesta como texto en la página.

### Sincronización
- Cliente nativo del protocolo del servidor Rust incluido en `server/`: registro, inicio de sesión, pull, push y blobs PDF.
- Clave derivada con PBKDF2-SHA256 (120 000 iteraciones), fusión por última escritura y lápidas de borrado.
- En iOS la fusión se hace con `SharedBridge.mergeLibraries` del framework Kotlin.
- Sincronización automática configurable y copias de seguridad `.bestnotes`.

### Navegador, YouTube y estudio
- **Ventana flotante nativa:** navegador web y vídeos de YouTube se abren dentro de BestNotes en un panel que se puede arrastrar y redimensionar, con barra de direcciones, botón Ir y botón de cerrar. Acepta direcciones web, búsquedas y enlaces de YouTube (que se convierten en vídeo incrustado). Se abre desde el menú «Más» de iOS (botones Navegador y YouTube), desde la barra de herramientas de Android (Navegador y YouTube) o desde Herramientas de estudio → «Navegador y YouTube». En Android usa WebView; en iOS usa WKWebView. El contenido web se muestra con WebKit/WebView; el contenedor y el resto de la app son nativos.
- **Barra superior personalizable:** en el menú «Más» (iOS) y en el botón de ajustes de la barra superior (Android) se eligen hasta 5 accesos y su orden: Renombrar cuaderno, Añadir página, Compartir, Lienzo infinito/Modo páginas, Buscar, IA, Estudio, Páginas, Imagen, Cámara, Sticker, Grabar, Navegador y YouTube. Se guarda en el dispositivo. En iOS los mismos accesos se aplican también a la cabecera compacta de la vista dividida.
- **Menú del botón + (iOS y Android):** el botón flotante + de la biblioteca abre Crear cuaderno, Pizarras (lienzo infinito), Documento de texto, Importar documentos (PDF o texto) y Crear carpeta. Lo creado se coloca en la carpeta seleccionada.
- **Documentos de texto (iOS y Android):** cuadernos con un editor de texto a pantalla completa, guardado automático, recuento de palabras, distintivo «Texto» en la tarjeta y exportación a PDF y Markdown; el modelo compartido usa una página de tipo `text` con el cuerpo en `typed`.
- **Zoom de página (iOS y Android):** pinza de dos dedos con el papel y la tinta sincronizados, más controles −, porcentaje (toca para volver al 100 %) y + (75–300 %).
- **Barra inferior fija y centrada (iOS):** las acciones de la página (IA, Estudio, Buscar, Páginas, Imagen, Cámara, Sticker y Grabar) están en una barra fija y centrada con tarjeta redonda, y el botón «Más» abre Navegador y YouTube. El botón «Compartir» está en la barra superior junto al lápiz y al «+». Los botones de escritura usan píldoras azul claro con pulsación animada.
- **Asistente de IA flotante:** la hoja (iOS) y el diálogo (Android) de IA tienen el botón «Abrir en flotante», que pasa la conversación a una ventana arrastrable sobre la página. La ventana sigue abierta mientras escribes y permite Resumir, Corregir, Traducir a inglés, Preguntar, Limpiar e Insertar en la página.
- **Pomodoro personalizable y flotante:** tiempo de 5 a 180 minutos (presets de 5, 15, 25, 45 y 60 min y pasos de 5 con − / +), guardado en el dispositivo. Al iniciar se muestra una ventanita flotante arrastrable sobre la página con reloj, pausa, reinicio, barra de progreso y aviso «¡Tiempo!»; sigue corriendo mientras escribes. Tareas guardadas en el dispositivo.

### Lienzo infinito, rendimiento y persistencia
- **Lienzo infinito** por cuaderno (Ajustes del cuaderno o botón en la barra) en Android e iOS, con la misma matemática compartida (`shared/canvas`): papel infinito, PDF anclado al origen, paneo y zoom con dos dedos, zoom con pinza, y solo se dibujan los trazos visibles.
- **Caché de teselas** en Android (`TileCache` LRU) e iOS (`NSCache`), con claves por posición, franja de zoom y papel/PDF; se invalida al cambiar plantilla, color, orientación o PDF. En gama baja (poca memoria, bajo consumo o pocos núcleos) se dibuja directo el área visible.
- **Persistencia SQLite** en Android (`SqliteStorage`) e iOS (`SQLiteDocumentStore`) con migración automática desde los JSON anteriores y aviso si falla el guardado.
- **Exportar página a PNG** (1240×1754 o 1754×1240) en Android e iOS, y copia abierta `.bestnotes` con el mismo formato en ambas plataformas.
- **Tablets**: barra lateral adaptativa a partir de 840 dp, barra plegable y anclable, atajos de teclado y perfiles de calidad según memoria y núcleos.

### Idiomas y accesibilidad
- Toda la interfaz visible está en **español e inglés** en Android e iOS, con textos dinámicos traducidos y preparación para idiomas de derecha a izquierda (`AppStrings.isRtl`). La tabla de textos vive en `shared/.../i18n/AppStrings.kt`; iOS usa `es.lproj`/`en.lproj` generados desde esa misma tabla.
- **Resumen accesible** del lienzo (trazos, textos e imágenes) para TalkBack y VoiceOver, alto contraste en Android y tutorial inicial en ambas apps.

## Publicar en las tiendas

- Política de privacidad pública: https://elioxy.github.io/BestNotes/privacy.html
- En la app: **Ajustes → Privacidad y soporte** abre la política de privacidad y el soporte en Android e iOS.
- Guía de publicación, firma y secretos: `docs/PUBLISH.md`; ficha de tienda: `docs/STORE.md`.
- El release `v2.3.0` incluye `BestNotes-android.apk`, `BestNotes-android.aab` (firmado para Google Play) y `BestNotes-unsigned.ipa` (con `PrivacyInfo.xcprivacy`).

## Compilar

Android (JDK 21 y SDK Android 36):

```bash
cd native
./gradlew :shared:testDebugUnitTest
./gradlew :androidApp:assembleDebug
./gradlew :androidApp:assembleRelease
```

iOS (macOS con Xcode y XcodeGen):

```bash
cd native/iosApp
xcodegen generate
open BestNotes.xcodeproj
```

El proyecto Xcode ejecuta una fase de compilación que llama a `./gradlew :shared:embedAndSignAppleFrameworkForXcode -Pbestnotes.iosOnly=true` y enlaza `Shared.framework`. Esa variante no necesita el SDK de Android.

CI en GitHub Actions:
- `Android Build`: pruebas compartidas y APK release firmado en cada push a `main`.
- `iOS Build`: genera el framework KMP y la IPA sin firmar en cada push a `main`.
- `Release`: al subir una etiqueta `v*` (por ejemplo `v2.2.0`), compila Android e iOS en los runners de GitHub y publica el GitHub Release con `BestNotes-android.apk` y `BestNotes-unsigned.ipa`.

## Limitaciones conocidas

- **Edición de tinta entre plataformas:** la tinta de PencilKit se comparte como vectores y se ve y exporta en Android; los trazos de Android se ven en iOS. Los trazos creados en Android se dibujan como capa de papel en iOS, así que las herramientas de PencilKit (goma o lazo) no los editan. Si Android borra un trazo nacido en PencilKit, PencilKit puede volver a incluirlo en el siguiente cambio de dibujo en iOS.
- **Navegador flotante:** la ventana tiene barra de direcciones y se abre desde el menú «Más» (iOS), la barra de herramientas (Android) o Herramientas de estudio; no tiene botones de historial ni pestañas, y los enlaces internos navegan dentro de la ventana.
- **Dispositivos reales:** la compilación Android e iOS está verificada en CI y los tests unitarios compartidos en local; falta probar en dispositivos con Apple Pencil y lápiz Android (gestos de dos dedos, fluidez de teselas, exportación PNG real y lectores de pantalla).
