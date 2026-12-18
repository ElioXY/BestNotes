# BestNotes nativo (Android + iOS)

Migración de BestNotes a apps nativas reales, sin HTML, CSS ni WebView.

## Estructura

- `shared/`: módulo Kotlin Multiplatform con el modelo de datos, códecs JSON compatibles con la app anterior, plantillas, repositorio de biblioteca, fusión de sincronización (última escritura gana), modelos del protocolo del servidor Rust, matemática de tinta (presión, estabilización), lazo y regla.
- `androidApp/`: app Android nativa con Jetpack Compose. Entrada de lápiz óptico con `MotionEvent` (presión, inclinación del lápiz, botón borrador), rechazo de palma, plumas Pluma/Bolígrafo/Pincel, subrayador, borrador, lazo y selección, texto, regla con ajuste, zoom, deshacer/rehacer, plantillas y guardado nativo en archivo.
- `iosApp/`: app iOS nativa con SwiftUI y PencilKit (`PKCanvasView`). Biblioteca, plantillas, páginas, papel nativo, tinta vectorial de PencilKit con presión/inclinación, herramientas nativas de PencilKit (pluma, rotulador, lápiz, goma, lazo, regla, colores y grosores), zoom nativo y guardado local.

Los binarios usan el mismo esquema JSON (`bestnotes-library.json`) para facilitar la sincronización y la migración de datos.

## Compilar

Android (requiere JDK 21 y SDK Android 36):

```bash
cd native
./gradlew :shared:testDebugUnitTest
./gradlew :androidApp:assembleDebug
# APK: androidApp/build/outputs/apk/debug/androidApp-debug.apk
./gradlew :androidApp:assembleRelease
# APK firmado: androidApp/build/outputs/apk/release/androidApp-release.apk
```

iOS (requiere macOS con Xcode y XcodeGen):

```bash
cd native/iosApp
xcodegen generate
open BestNotes.xcodeproj
```

Los workflows `Android Build` e `iOS Build` ya compilan estas apps nativas.

## Estado de paridad

Ya portado a nativo:

- Biblioteca, plantillas, cuadernos, páginas, renombrar y eliminar.
- Escritura a mano vectorial con presión y estilos de punta.
- Subrayador, borrador de trazos, lazo con selección y movimiento, texto, regla con ajuste y zoom.
- Papel (raya, cuadrícula, puntos, música, Cornell), textos de plantilla y guardado local.

Pendiente para paridad completa:

- PDF como fondo de página (importar, renderizar con `PdfRenderer`/PDFKit y anotar).
- Sincronización en la nube (transporte HTTP y blobs PDF; el protocolo y la fusión ya están en `shared/`).
- IA con clave propia, búsqueda dentro de apuntes, exportar/compartir.
- Grabación de voz, escaneo con cámara, imágenes, stickers y cinta.
- Vista dividida, tareas, Pomodoro, YouTube flotante y navegador flotante.
- Conectar el framework `Shared` de KMP al target iOS (hoy iOS usa un almacén Swift con el mismo JSON).
- Pruebas en dispositivos reales con Apple Pencil y lápiz Android; la compilación iOS no se pudo verificar en este entorno Linux.
