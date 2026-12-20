# BestNotes

> **Migración nativa en curso:** la app móvil se está pasando a nativa (Kotlin Multiplatform + Jetpack Compose en Android, SwiftUI + PencilKit en iOS) en [`native/`](native/README.md). La versión web/Capacitor anterior sigue en `src/`, `android/` e `ios/` como referencia.

Privacidad: https://elioxy.github.io/BestNotes/privacy.html · Guía de publicación: [docs/PUBLISH.md](docs/PUBLISH.md)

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

| Plataforma | Archivo | Estado |
| --- | --- | --- |
| Android | `BestNotes-android.apk` del [último release nativo](https://github.com/ElioXY/BestNotes/releases/latest) (v2.2.10) | Firmado con la clave de desarrollo del repo. Android 10 o superior. Instala directo. |
| iOS | `BestNotes-unsigned.ipa` del [último release nativo](https://github.com/ElioXY/BestNotes/releases/latest) (v2.2.10) | Sin firmar. iPadOS 16 o superior. Se firma con tu Apple ID al instalarlo. |

Los dos binarios salen de la misma base de código. GitHub Actions compila el `.apk`
(workflow **Android Build**, Ubuntu) y el `.ipa` (workflow **iOS Build**, Xcode 27) sin
necesidad de Mac ni de Android Studio. Descarga el artifact `apk` o `ipa` de la última ejecución.

### Instalar el APK (Android)

1. Copia el `.apk` al teléfono (WhatsApp, Google Drive, cable USB…).
2. Ábrelo: el sistema pedirá permitir la instalación de «orígenes desconocidos» para la app de archivos/navegador.
3. Instala y abre **BestNotes**.

> El APK está firmado con la clave de desarrollo incluida en el repo (`android/bestnotes-release.keystore`),
> así puedes actualizar por encima sin desinstalar.

### Instalar el IPA (iOS)

El `.ipa` va **sin firmar** (el repo no tiene cuenta de Apple Developer). iOS solo instala
apps firmadas, así que hay que firmarlo con tu Apple ID. Opciones sin Mac:

- **Sideloadly** (Windows): arrastra `BestNotes.ipa`, entra con tu Apple ID y pulsa Start. iOS 16+.
  El certificado gratuito dura 7 días; Sideloadly lo renueva.
- **AltStore / SideStore**: instala el IPA por Wi-Fi y renueva la firma sola.
- **MobAI Builder**: `builder ios distribute` hace la re-firma con tu Apple ID y lo instala OTA.
- **TrollStore**: solo iOS 14-16 con el exploit compatible.

Si algún día hay cuenta de Apple Developer, se añaden los secretos `IOS_*` y el workflow produce un
IPA firmado listo para TestFlight/App Store.

---

## 2. Ejecutar en desarrollo

Requiere **Node 24** o superior.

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

Requisitos: JDK 21 y Android SDK (build-tools 37, platform 37.0).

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
- **Editor**: páginas infinitas verticales o vista de una página, paginador flotante,
  barra de herramientas con bolígrafos de colores, grosores, resaltador, cinta, lazo de selección,
  borrador (trazo o área), cajas de texto con tipografía manuscrita, imágenes, stickers.
- **Regla**: regla translúcida con marcas; arrastra el asa para moverla, gira con el botón y
  dibuja encima para trazar líneas rectas ajustadas al borde. Fuera de la regla el trazo es libre.
- **Formas automáticas** (círculo, cuadrado, triángulo, flecha, estrella…) y **animaciones** en
  toda la interfaz, con respeto a `prefers-reduced-motion`.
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
   ```bash
   cd server && docker build -t bestnotes-server .
   docker run -d -p 8080:8080 -v bestnotes-data:/data bestnotes-server
   ```
   Necesita una URL HTTPS pública (Railway, Fly.io, Render, VPS o NAS).
2. `Ajustes → Sincronización` → URL del servidor (HTTPS), email y contraseña → **Crear cuenta**
   en el primer dispositivo y **Iniciar sesión** en el resto.
3. La app sincroniza automáticamente cada 45 s y al volver del segundo plano.

Se sincronizan cuadernos, páginas, trazos, carpetas y PDF. Los borrados viajan como lápidas:
si eliminas un cuaderno en un dispositivo, desaparece en los demás y una copia vieja offline no
lo puede resucitar.

### Web de sincronización (`sync.html`)

Además de la app, BestNotes incluye una web de sincronización en `sync.html` (se compila en
`dist/sync.html` junto a `dist/index.html`):

```bash
npm run dev            # http://localhost:5173/sync.html
npm run build          # genera dist/index.html y dist/sync.html
VITE_SYNC_SERVER_URL=https://tu-servidor.example npm run build   # servidor por defecto
```

- Entra con la **misma cuenta** que en Android o iPhone (el campo «Servidor» permite cambiar la URL).
- Muestra la biblioteca, permite crear y editar cuadernos, carpetas y el texto de las páginas
  sencillas; las páginas con tinta, PDF, imágenes o varios textos se ven en solo lectura.
- Descarga los PDF y exporta o importa copias `.bestnotes` compatibles con la app.
- Guarda una caché por cuenta en `localStorage` y deriva la clave con PBKDF2 en el navegador;
  la contraseña nunca se envía al servidor.
- En desarrollo, `BESTNOTES_DEV_PROXY=http://127.0.0.1:8080` reenvía `/api` al servidor local
  desde el origen de Vite (útil para probar la web en un servidor sin CORS).

### Probar la sincronización

Con el servidor en marcha, dos pruebas cubren el ciclo completo. La primera habla el protocolo
HTTP; la segunda usa el motor real de la app (registro, push, pull, PDF y borrados):

```bash
node server/tests/e2e-sync.mjs

npx vite build --config tests/client-sync/vite.config.ts
node tests/client-sync/dist/main.mjs seed  /tmp/bestnotes-state.json
node tests/client-sync/dist/main.mjs pull  /tmp/bestnotes-state.json   # segundo dispositivo
node tests/client-sync/dist/main.mjs check /tmp/bestnotes-state.json
node tests/client-sync/dist/main.mjs delete /tmp/bestnotes-state.json
node tests/client-sync/dist/main.mjs verify-gone /tmp/bestnotes-state.json
```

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
android/         proyecto nativo (Capacitor 9)
ios/             proyecto nativo (Capacitor 9 + Xcode scheme compartido)
```

- Datos locales: IndexedDB (`bestnotes.library.v1`) + Preferences para ajustes. Los PDF se guardan como blobs.
- Sincronización: last-write-wins por `updatedAt`; los PDF viajan como blobs separados.
- Licencia: MIT.
