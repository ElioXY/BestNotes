# BestNotes

App de notas (Android e iOS) con la estética de **GoodNotes** y las funciones de **Freenotes**:
cuadernos con portadas, escritura a mano alzada con presión, PDF como fondo de página,
resaltador, cinta (tape), lazo y selección, cajas de texto, imágenes, stickers, notas de voz,
escaneo de documentos, búsqueda dentro de tus apuntes (incluido el texto de los PDF),
resúmenes y traducción con IA usando **tu propia API key**, y **sincronización en la nube**
entre dispositivos con un servidor propio escrito en **Rust**.

<p align="center">
  <b>100% código propio, una sola base de código (TypeScript + React) + backend en Rust.</b>
</p>

---

## 1. Descargar la app

| Plataforma | Archivo | Dónde |
| --- | --- | --- |
| Android | `BestNotes-1.0-release.apk` | releases / carpeta `dist-apk/` |
| iOS | `BestNotes.ipa` (sin firmar, Debug) | GitHub Actions → workflow **iOS Build** → Artifacts |

### Instalar el APK (Android)

1. Copia el `.apk` al teléfono (WhatsApp, Google Drive, cable USB…).
2. Ábrelo: el sistema pedirá permitir la instalación de «orígenes desconocidos» para la app de archivos/navegador.
3. Instala y abre **BestNotes**.

> El APK está firmado con la clave de desarrollo incluida en el repo (`android/bestnotes-release.keystore`),
> así puedes actualizar por encima sin desinstalar.

### Instalar el IPA (iOS)

El `.ipa` que genera el workflow va **sin firmar** (no hay cuenta de Apple Developer en el repo).
Para instalarlo en un iPhone necesitas firmarlo con tu Apple ID, por ejemplo con:

- **MobAI Builder** (el mismo repo `ios-builder`): `builder ios distribute` abre el flujo de re-firma gratuita y lo instala OTA (requiere tu Apple ID, no requiere Mac).
- **Sideloadly** (Windows/macOS), **AltStore** o **TrollStore** (iOS 14-16 en algunos casos).

Si algún día hay cuenta de Apple Developer, en `builder.json` se cambia a firma automática y el
workflow produce un IPA firmado listo para TestFlight/App Store.

---

## 2. Ejecutar en desarrollo

```bash
npm install
npm run dev            # web (Chrome/Edge, tablet táctil o con el ratón)
```

Compilar la parte web y sincronizarla con las apps nativas:

```bash
npm run build
npx cap sync           # copia dist/ a android/ e ios/
npx cap open android    # Android Studio
npx cap open ios        # Xcode (solo macOS)
```

### Android (Windows, sin Android Studio)

Requisitos: JDK 21 y Android SDK (build-tools 35, platform 35).

```powershell
$env:JAVA_HOME="C:\ruta\jdk-21"
$env:ANDROID_HOME="C:\ruta\android-sdk"
cd android
.\gradlew.bat assembleRelease
# → android/app/build/outputs/apk/release/app-release.apk
```

En este equipo el JDK y el SDK están en `.tools/` (ver `.tools/setup.ps1`).

### iOS (desde Windows, sin Mac)

Se usa [MobAI `ios-builder`](https://github.com/MobAI-App/ios-builder): compila en GitHub Actions
y devuelve el `.ipa`.

```bash
builder init            # escribe builder.json + .github/workflows/ios-build.yml
builder ios build       # lanza el workflow y descarga el .ipa
builder ios distribute  # instalación OTA (firma con tu Apple ID)
```

---

## 3. Funciones

- **Biblioteca** con estética GoodNotes: cuadernos con portada tipo papel (rayas, cuadrícula, puntos…),
  etiquetas/favoritos, carpetas, buscador, vistas cuadrícula / compacta / lista.
- **Editor**: páginas infinitas verticales o vista de una página, zoom, paginador flotante,
  barra de herramientas con bolígrafos de colores, grosores, resaltador, cinta, lazo de selección,
  borrador (trazo o área), cajas de texto con tipografía manuscrita, imágenes, stickers.
- **PDF**: importa PDF como cuaderno (una página por hoja), escribe encima, exporta a PDF,
  lector de PDF con miniaturas, búsqueda de texto y resumen con IA.
- **Escaneo**: «Screen Snip» recorta y mejora automáticamente la foto del documento.
- **Notas de voz** y audio pegado a páginas.
- **IA con tu propia API key**: OpenAI, Anthropic, Google Gemini, OpenRouter o cualquier endpoint
  compatible con OpenAI. Chat con contexto del cuaderno/página/PDF, resumen, corrección y traducción.
- **Sincronización** entre dispositivos con servidor propio (Rust + SQLite) y copias de seguridad
  exportables `.json`.

### API key de IA

`Ajustes → IA` → elige proveedor, pega la clave y pulsa **Probar**. Se guarda solo en tu dispositivo.

### Sincronización

1. Despliega `server/` (Docker o `cargo run --release`) — ver `server/README.md`.
2. `Ajustes → Sincronización` → URL del servidor (HTTPS), email y contraseña → **Crear cuenta**
   en el primer dispositivo y **Iniciar sesión** en el resto.
3. La app sincroniza automáticamente cada 45 s y al volver del segundo plano.

---

## 4. Arquitectura

```
src/
  components/    UI (portadas, modales, barra de tinta, panel de páginas, chat IA…)
  views/         LibraryView, NotebookView, PdfReaderView
  ink/           motor de tinta (tiles 512px, presión, suavizado cuadrático, papel)
  pdf/           importación, exportación, render (pdf.js) y formas
  store/         zustand + IndexedDB (biblioteca, ajustes, chats)
  ai/            cliente streaming para los 5 proveedores
  sync/          protocolo cliente ↔ servidor Rust
server/          backend de sincronización en Rust (axum + SQLite)
android/         proyecto nativo (Capacitor 7)
ios/             proyecto nativo (Capacitor 7, generado con npx cap add ios)
```

- Datos locales: IndexedDB (`bestnotes.library.v1`) + Preferences para ajustes. Los PDF se guardan como blobs.
- Sincronización: last-write-wins por `updatedAt`; los PDF viajan como blobs separados.
- Licencia: MIT.
