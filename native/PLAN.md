# BestNotes nativo — plan de producto

Propuesta de arquitectura, estructura y hitos para la app de notas manuscritas en iPad y tablets Android.
El punto de partida es el código existente en `native/` (KMP compartido + Jetpack Compose en Android +
SwiftUI/PencilKit en iOS).

## 1. Stack elegido: opción A (Kotlin Multiplatform)

**Elección:** Kotlin Multiplatform para todo lo compartido (modelo, motor de tinta, suavizado, borrador,
lazo, selección, historial, plantillas, sincronización, códecs) y UI nativa por plataforma:

- **Android:** Jetpack Compose + `Canvas` (Skia nativo) + `MotionEvent` para el stylus.
- **iOS:** SwiftUI + `PKCanvasView` (PencilKit) para la tinta y UIKit para toques/gestos.

**Por qué A y no React Native + Skia:**

1. **Latencia de tinta.** PencilKit es el motor de tinta del sistema: entrega toques coalescidos,
   predicción, presión, inclinación, rechazo de palma y renderizado de baja latencia sin puente
   JavaScript. En Android, Compose dibuja con Skia y `MotionEvent` da el historial de toques, la
   presión, la inclinación y `requestUnbufferedDispatch` para bajar la latencia. Un puente JS en
   medio añade trabajo por fotograma justo en el punto crítico.
2. **Lápiz opcional sin hardware concreto.** Android expone `TOOL_TYPE_STYLUS`, `TOOL_TYPE_ERASER`,
   `AXIS_PRESSURE` y `AXIS_TILT`; si el evento viene de un dedo, el motor compartido genera una
   presión sintética a partir de la velocidad. En iOS `PKCanvasView.drawingPolicy = .anyInput`
   permite dedo y Apple Pencil con el mismo motor; PencilKit añade presión e inclinación solo si
   el lápiz existe. Ninguna función depende de S Pen, Pencil Pro, etc.
3. **Rendimiento en gama baja.** El motor de tinta y el suavizado viven en Kotlin compilado a
   nativo/JVM; no hay puente JS ni árbol virtual JS en el bucle de dibujo. El APK nativo de Android
   es pequeño y no carga WebView.
4. **Ya existe y está verificado.** `native/` ya compila en CI (APK release + IPA) con esta
   arquitectura; elegir B obligaría a reescribir biblioteca, PDF, sincronización e IA.

**Entrada de lápiz opcional (resumen).** El lienzo recibe de la plataforma `InputSample` (x, y,
tipo dedo/lápiz/goma, presión, inclinación, tiempo, tamaño de contacto). El motor compartido:

- usa la presión real si hay lápiz; con dedo usa `syntheticFingerPressure(velocidad)`;
- guarda inclinación y marca de tiempo solo cuando existen (campos opcionales);
- aplica el rechazo de palma heurístico `isPalmTouch` (contacto muy grande o segundo puntero
  mientras se escribe) sin bloquear nunca un trazo normal con dedo;
- en iOS la predicción, los toques coalescidos y el rechazo nativo los pone PencilKit; en Android
  se usa el historial de `MotionEvent` y `requestUnbufferedDispatch` con stylus.

## 2. Estructura de carpetas

```
native/
  shared/src/commonMain/kotlin/app/bestnotes/shared/
    model/      Models.kt (Page, InkStroke, Point con presión/inclinación/tiempo), Templates.kt
    ink/        PenMath.kt      presión → grosor, distancias, límites
                Smoothing.kt    Catmull-Rom centrípeta → Bézier cúbicas, conserva los puntos
                StrokeInput.kt  InputSample, InkStrokeBuilder (dedo/lápiz), rechazo de palma
                PixelEraser.kt  borrador por píxel vectorial (divide trazos)
                SelectionTransform.kt  mover / escalar / rotar selección
                Selection.kt    lazo, límites de selección
                Shapes.kt       reconocimiento de formas
                Ruler.kt        regla
    data/       LibraryRepository.kt, LibraryMerge.kt, Codec.kt, TaskRepository.kt
    sync/       SyncModels.kt
    bridge/     SharedBridge.kt (puente para Swift: IDs, fusión, formas, suavizado)
  shared/src/commonTest/  BestNotesSharedTest, ShapeAndBridgeTest, InkEngineTest
  androidApp/   MainActivity, InkCanvas.kt, NotebookScreen.kt, LibraryScreen.kt, ...
  iosApp/       NotebookView.swift, PencilCanvasView.swift, PaperView.swift, LibraryStore.swift, ...
```

Hitos futuros (carpetas previstas): `shared/src/commonMain/.../history/` (pila de comandos global),
`data/db/` (SQLite/GRDB), `i18n/` (textos ES/EN), `performance/` (perfil de calidad).

## 3. Plan por hitos

| Hito | Contenido | Estado |
| --- | --- | --- |
| **H0. Base** | KMP + apps nativas, biblioteca, carpetas, plantillas, PDF como fondo, export PDF, sincronización, IA opcional, división de pantalla, formas. | Hecho (2.1.0) |
| **H1. Motor de tinta y entrada** | Suavizado Catmull-Rom → Bézier conservando puntos originales; muestras con presión/inclinación/tiempo; presión sintética con dedo; rechazo de palma heurístico; borrador por píxel vectorial; selección mover/escalar/rotar; historial de página completo en Android; guardado atómico en Android y debounce 500 ms en iOS; tests del motor. | Hecho (tests en verde; falta probar en dispositivo físico) |
| **H2. Lienzo infinito y comandos** | Lienzo infinito por cuaderno con la misma matemática compartida (`shared/canvas`: viewport, teselas, culling). Android: pan/zoom de dos dedos, papel infinito, PDF anclado al origen, **caché de rasterizados por teselas** (`planTiles` + `TileCache` LRU; claves por posición, bucket de zoom y papel/PDF; se invalida al cambiar plantilla, color, orientación o PDF; desactivada en gama baja por `QualityProfile.tileCache`, que dibuja directo). iOS: `InfiniteCanvasView` con **caché de teselas** (`NSCache` por id compartido de posición + bucket de zoom + papel/PDF; `planTilesJson` planifica y rasteriza papel + PDF una vez por bucket; desactivada en gama baja por memoria/bajo consumo, que dibuja directo), **paneo con dos dedos y pinza** mediante reconocedores UIKit (`UIPanGestureRecognizer` de 2 dedos y `UIPinchGestureRecognizer`; el dibujo de un dedo usa toques directos que se cancelan al apoyar un segundo dedo), papel infinito, PDF en el origen y solo trazos visibles, usando `viewportFitJson`, `zoomAtJson`, `visibleWorldJson`, `visibleStrokeIdsJson` y `planTilesJson` del puente compartido. Lienzo por páginas de Android con **pinza y paneo de dos dedos** (75–300 %, anclado a los dedos; el segundo dedo cancela el trazo en curso) desde 2.2.3. Pila `PageHistory` compartida, snapshots en Android, barra plegable/anclable, atajos de teclado, alto contraste, barra lateral adaptativa, `PalmGuard` (área + velocidad) en ambos lienzos de Android. | Hecho; compilación Android e iOS verificada en CI (último release 2.2.3). Pendiente probar en dispositivos (latencia, gestos, teselas reales) |
| **H3. Persistencia y export** | SQLite en Android (`BestNotesDatabase`, migración desde JSON) y en iOS (`SQLiteDocumentStore`, migración desde JSON), export PNG en Android (`PdfStore.exportPagePng`) e iOS (`PDFStore.exportPagePng` + botón en la hoja de compartir), reglas de nombre/tamaño en `ExportFormat`, copia abierta `.bestnotes` con `BackupFormat` compartido, aviso de almacenamiento lleno en ambas apps, reordenar páginas. | Hecho; compilación iOS verificada en CI. PNG real y SQLite de iOS sin ejecutar en dispositivo |
| **H4. Accesibilidad e idiomas** | Todos los textos visibles de Android pasan por `AppStrings.translate`/`translateDynamic` mediante los envoltorios `Text`/`Icon` de `ui/Localization.kt` y el idioma de Ajustes; textos dinámicos con reglas (`Página N`, `N cuadernos`, `Grabando mm:ss`...). iOS: `es.lproj`/`en.lproj Localizable.strings` generados desde la misma tabla compartida (385 claves), parches con `L()`/`Lf()` en textos dinámicos y etiquetas de accesibilidad, `CFBundleDevelopmentRegion`/`CFBundleLocalizations`. Estructura RTL en `AppStrings.isRtl`. Resumen accesible del lienzo en ambas plataformas, alto contraste en Android. | Hecho; compilación iOS verificada en CI. Pendiente revisar con TalkBack/VoiceOver reales y tamaños dinámicos en iOS |
| **H5. Tienda y legal** | Tutorial inicial en Android e iOS, `docs/PRIVACY.md`, `docs/STORE.md`, `docs/BACKUP.md` y `docs/PUBLISH.md` (titular ElioXY, contacto elioxiang21@gmail.com, URLs, firma, secretos y pasos en Play Console y App Store Connect). Página pública de privacidad en GitHub Pages (`https://elioxy.github.io/BestNotes/privacy.html`) con texto en español e inglés. Build de tienda 2.3.0: AAB Android firmado con la clave de subida, enlaces a privacidad y soporte en Ajustes de Android e iOS, IPA iOS con manifiesto de privacidad y workflow `iOS App Store (signed)` para archivar y subir a TestFlight. En iOS la barra inferior de acciones es fija y centrada, con los botones rediseñados, el botón «Compartir» en la barra superior junto al lápiz y al «+», y las herramientas de escritura en una barra fija sobre la página que controla PencilKit sin el selector flotante del sistema. La pantalla de inicio usa tarjetas de cuaderno pequeñas adaptativas, destaca el botón «Nueva carpeta» y ofrece la plantilla «Pizarra» (lienzo infinito) con distintivo en la tarjeta. El Pomodoro de Estudio permite personalizar el tiempo (5–180 min), se muestra en una ventana flotante arrastrable sobre la página mientras se escribe y el navegador y YouTube se abren en una ventana flotante con barra de direcciones desde el menú «Más» (iOS), la barra de herramientas (Android) o Estudio. El asistente de IA también se abre en una ventana flotante arrastrable sobre la página mientras se escribe, con botón «Abrir en flotante» en la hoja o diálogo de IA y la conversación conservada. La barra superior del cuaderno se puede personalizar con hasta 5 accesos ordenables en iOS y Android; en iOS los mismos accesos se aplican también a la cabecera compacta de la vista dividida. El botón + de la biblioteca abre un menú con Crear cuaderno, Pizarras, Documento de texto, Importar documentos y Crear carpeta en iOS y Android, respetando la carpeta seleccionada; los documentos de texto (página compartida de tipo `text` con cuerpo en `typed`) tienen editor con guardado automático, recuento de palabras y exportación a PDF/Markdown en ambas plataformas; el zoom de página sincroniza papel y tinta con pinza y controles −/porcentaje/+ en el rango 75–300 %. | Hecho el código y la documentación; pendiente que el titular suba el AAB a Play Console y firme/suba la app con su cuenta de Apple Developer (ver `docs/PUBLISH.md`) |

## Verificación en este entorno

- `./gradlew :shared:testDebugUnitTest`: 41 tests en verde (motor de trazos, suavizado, borrador por píxel, selección, dedo/lápiz simulado, `PalmGuard` en lienzo por páginas, viewport, teselas y caché LRU, `PageHistory`, reordenar páginas, persistencia y código abierto, `ExportFormat` PNG, respaldo `.bestnotes`, textos ES/EN, RTL, accesibilidad).
- `./gradlew :androidApp:assembleRelease`: APK release correcto (minSdk 29, target 36).
- `./gradlew` en GitHub Actions (`release.yml`, tag `v2.2.0`): compila la app iOS sin firmar y la Android firmada y publica el release con ambos artefactos.
- **No verificable aquí**: salida PNG real en dispositivo, rendimiento de teselas a 60 fps, gestos multitáctiles, Apple Pencil/S Pen reales, TalkBack/VoiceOver y prueba de 10 minutos con dedo.

## 4. Dispositivos de prueba

No hay hardware físico en este entorno (Linux sin iPad ni emulador Android); la verificación es por
compilación, tests unitarios y CI. Matriz recomendada:

| Tipo | Modelo | Uso |
| --- | --- | --- |
| iPad gama baja | iPad 9.ª gen (iPadOS 16/17) con Apple Pencil 1.ª gen y dedo | 10 min con dedo, 3 GB RAM, Split View |
| iPad media/alta | iPad Air M1, iPad Pro M4 (Pencil Pro) | Stage Manager, predicción, Pencil Pro |
| Android gama baja | Galaxy Tab A9+ (4 GB) o Redmi Pad SE, sin lápiz / USI genérico | 10 min con dedo, memoria |
| Android con S Pen | Galaxy Tab S6 Lite (2022/2024), Tab S9 | S Pen, goma del lápiz, rechazo de palma |
| Emuladores | Android Studio Pixel Tablet API 29/33/36; Simulador iPad | Pruebas automáticas y de accesibilidad |

## 5. Criterios de aceptación y verificación

- Trazo con dedo y con lápiz simulado: `InkEngineTest` (presión, inclinación, tiempo, rechazo de
  palma, suavizado, borrador, selección, persistencia JSON).
- Sin pérdida de trazos: guardado atómico en Android, escritura atómica y debounce 500 ms en iOS,
  guardado inmediato al terminar cada trazo.
- Accesibilidad, 60 fps en gama media y prueba con Apple Pencil/S Pen reales: requieren
  dispositivo físico y quedan pendientes de verificación manual.
