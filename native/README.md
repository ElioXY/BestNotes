# BestNotes nativo (Android + iOS)

Apps nativas reales para Android e iOS. La interfaz usa Jetpack Compose y SwiftUI; no usa HTML/CSS. La app web/Capacitor anterior sigue en `src/`, `android/` e `ios/` como referencia.

## Estructura

- `shared/`: módulo Kotlin Multiplatform con modelo de datos, códecs JSON compatibles, plantillas, biblioteca, fusión de sincronización por última escritura, tareas de estudio, matemática de tinta, lazo, regla, carpetas y reconocimiento de formas. Lo usan Android **e iOS** (`Shared.framework`).
- `androidApp/`: app Android nativa con Jetpack Compose y Canvas nativo.
- `iosApp/`: app iOS nativa con SwiftUI, PencilKit y WebKit. Enlaza `Shared.framework` en Xcode y usa la lógica Kotlin compartida para IDs, fusión de biblioteca y formas automáticas.

## Funciones implementadas

### Biblioteca y carpetas
- Plantillas de estudio, cuadernos, favoritos, búsqueda por título, renombrar, duplicar y eliminar.
- **Carpetas:** crear, renombrar desde los datos, eliminar y mover cuadernos a una carpeta. Filtros «Todos», «Sin carpeta» y por carpeta. Las carpetas se sincronizan y se guardan en copias de seguridad.
- Importar PDF como cuaderno con una página por hoja.
- Ajustes: tema, IA, sincronización, papel, copias de seguridad y dispositivo.

### Cuaderno
- **Android:** pluma, bolígrafo y pincel con presión, subrayador, borrador de trazos, lazo con selección y movimiento, texto, cinta, puntero láser, regla con ajuste, zoom 75–300 %, deshacer/rehacer.
- **iOS:** motor PencilKit nativo (Apple Pencil, presión, inclinación, goma, lazo, regla y barra de herramientas del sistema) y zoom nativo.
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
- **Ventana flotante nativa:** navegador web y vídeos de YouTube se abren dentro de BestNotes en un panel que se puede arrastrar y redimensionar, con botón de cerrar. En Android usa WebView; en iOS usa WKWebView. El contenido web se muestra con WebKit/WebView; el contenedor y el resto de la app son nativos.
- Pomodoro 25/5 min y tareas guardadas en el dispositivo.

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
- `Release`: al subir una etiqueta `v*`, compila Android e iOS y adjunta ambos archivos al GitHub Release.

## Limitaciones conocidas

- **Edición de tinta entre plataformas:** la tinta de PencilKit se comparte como vectores y se ve y exporta en Android; los trazos de Android se ven en iOS. Los trazos creados en Android se dibujan como capa de papel en iOS, así que las herramientas de PencilKit (goma o lazo) no los editan. Si Android borra un trazo nacido en PencilKit, PencilKit puede volver a incluirlo en el siguiente cambio de dibujo en iOS.
- **Navegador flotante:** la ventana no tiene barra de direcciones ni botones de historial; se abre con la dirección o el vídeo introducido en Herramientas de estudio y los enlaces internos navegan dentro de la ventana.
- **Dispositivos reales:** la compilación Android e iOS está verificada en CI; falta probar en dispositivos con Apple Pencil y lápiz Android.
