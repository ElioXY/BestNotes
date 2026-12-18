# BestNotes nativo (Android + iOS)

Apps nativas reales, sin HTML, CSS ni WebView en la interfaz. La app web/Capacitor anterior sigue en `src/`, `android/` e `ios/` como referencia.

## Estructura

- `shared/`: módulo Kotlin Multiplatform con modelo de datos, códecs JSON compatibles, plantillas, biblioteca, fusión de sincronización por última escritura, tareas de estudio, matemática de tinta, lazo y regla. Lo usa la app Android.
- `androidApp/`: app Android nativa con Jetpack Compose y Canvas nativo.
- `iosApp/`: app iOS nativa con SwiftUI y PencilKit; usa el mismo esquema JSON y la misma lógica de sincronización en Swift.

## Funciones implementadas

### Biblioteca
- Plantillas de estudio, cuadernos, favoritos, búsqueda por título, renombrar, duplicar y eliminar.
- Importar PDF como cuaderno con una página por hoja.
- Ajustes: tema, IA, sincronización, papel, copias de seguridad y dispositivo.

### Cuaderno
- **Android:** pluma, bolígrafo y pincel con presión, subrayador, borrador de trazos, lazo con selección y movimiento, texto, cinta, puntero láser, regla con ajuste, zoom 75–300 %, deshacer/rehacer.
- **iOS:** motor PencilKit nativo (Apple Pencil, presión, inclinación, goma, lazo, regla, barra de herramientas del sistema) y zoom nativo.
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
- Sincronización automática configurable y copias de seguridad `.bestnotes`.

### Herramientas de estudio
- Pomodoro 25/5 min y tareas guardadas en el dispositivo.
- Abrir páginas web y YouTube en el navegador o la app del sistema.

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

CI en GitHub Actions:
- `Android Build`: APK release firmado en cada push a `main`.
- `iOS Build`: IPA sin firmar en cada push a `main`.
- `Release`: al subir una etiqueta `v*`, compila Android e iOS y adjunta ambos archivos al GitHub Release.

## Limitaciones conocidas

- **KMP en iOS:** el framework `Shared` compila para Android; la app iOS todavía usa su propio almacén Swift con el mismo JSON en lugar de enlazar `Shared`.
- **Tinta entre plataformas:** los trazos de PencilKit se guardan en `pencilData` (iOS) y los de Android en `strokes`; al sincronizar entre Android e iOS se comparten páginas, textos, PDF e imágenes, pero no los trazos de la otra plataforma.
- **Navegador/YouTube:** se abren en apps del sistema, no en una ventana flotante dentro de BestNotes.
- **Vista dividida, carpetas y formas automáticas:** no están disponibles en la interfaz nativa todavía (la opción de formas es experimental).
- **Dispositivos reales:** la compilación Android e iOS está verificada en CI; falta probar en dispositivos con Apple Pencil y lápiz Android.
