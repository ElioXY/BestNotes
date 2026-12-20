# Publicar BestNotes en App Store y Google Play

Guía de lo que ya está preparado y de lo que solo puede hacer el titular con su cuenta de desarrollador. No contiene contraseñas ni claves privadas.

## Datos del titular y URLs públicas

| Dato | Valor |
|---|---|
| Titular / Data controller | ElioXY |
| Correo de contacto y privacidad | elioxiang21@gmail.com |
| URL pública de privacidad | https://elioxy.github.io/BestNotes/privacy.html |
| Política en español | https://elioxy.github.io/BestNotes/privacy.html#es |
| Privacy policy (English) | https://elioxy.github.io/BestNotes/privacy.html#en |
| Portal legal y soporte | https://elioxy.github.io/BestNotes/ |
| Soporte | https://github.com/ElioXY/BestNotes/issues |
| Código abierto y notas | https://github.com/ElioXY/BestNotes |
| Descargas | https://github.com/ElioXY/BestNotes/releases/latest |

La página pública se genera desde `docs/` con el workflow `.github/workflows/pages.yml`: cada cambio en `docs/` que llega a `main` copia esa carpeta a la rama `gh-pages`, y GitHub Pages (origen: rama `gh-pages`, carpeta `/`) la publica en `https://elioxy.github.io/BestNotes/`. El texto fuente es `docs/privacy.html`, copia de `docs/PRIVACY.md`, e incluye el titular y el correo de contacto. Comprobado: la URL responde 200 sin iniciar sesión.

> Si algún día cambia el correo o la persona titular, actualiza `docs/PRIVACY.md`, `docs/privacy.html`, `docs/STORE.md` y este archivo, y sube el cambio a `main`; el workflow `Privacy Pages` actualiza la web sola.

## Versión de tienda

- Versión: **2.2.10**, número de build **230** en Android e iOS.
- Android: `app.bestnotes`, Android 10 o superior (minSdk 29), target 36.
- iOS: `app.bestnotes.ios`, iPadOS 16.0 o superior, iPhone y iPad (familia 1,2).
- Build de tienda: release **v2.2.10** en GitHub Releases con:
  - `BestNotes-android.aab`: **firmado con la clave de subida**, listo para Google Play Console.
  - `BestNotes-android.apk`: firmado, para instalar directamente.
  - `BestNotes-unsigned.ipa`: compilado sin firmar (para firmar con Apple ID o con la cuenta de desarrollador).

## Google Play (Android)

### Firma

- El AAB se firma con la clave de subida del repositorio: `android/bestnotes-release.keystore`, alias `bestnotes`.
- Contraseñas: `android/keystore.properties` (está en el repositorio; no lo compartas ni lo cambies sin actualizar Play Console).
- Huella SHA-256 del certificado: `7C:D4:D0:F2:34:83:BE:8E:48:B9:6D:03:01:14:44:EE:C1:E2:DD:4E:FD:87:2A:A9:B3:16:E7:44:2F:20:A2:40`.
- Validez: hasta 2054 (Google pide que la clave de subida caduque después de octubre de 2033).
- Activa **Play App Signing**: Google guarda la clave de firma de la app y esta clave del repositorio actúa como clave de subida. Guarda una copia cifrada del keystore fuera de GitHub.
- Comandos locales:
  ```bash
  cd native
  ./gradlew :shared:testDebugUnitTest :androidApp:assembleRelease :androidApp:bundleRelease
  # APK: androidApp/build/outputs/apk/release/androidApp-release.apk
  # AAB: androidApp/build/outputs/bundle/release/androidApp-release.aab
  ```

### Pasos en Play Console

1. Crea la app (nombre: BestNotes · Cuadernos y lienzo infinito; idioma predeterminado: español; app gratuita; sin anuncios).
2. Sube `BestNotes-android.aab` en **Producción → Crear versión** o primero en **Prueba interna**.
3. Ficha de tienda: usa los textos de [STORE.md](STORE.md). Faltan capturas reales de la app (mínimo 2; teléfono y tablet de 7" y 10", y una imagen destacada de 1024×500).
4. **Seguridad de los datos**: «No se recopilan datos»; sin datos compartidos; sin cifrado declarado porque no se envían datos al desarrollador. Las funciones opcionales (sincronización con servidor propio, IA con clave propia) las inicia el usuario y el desarrollador no recibe esos datos.
5. **URL de la política de privacidad**: `https://elioxy.github.io/BestNotes/privacy.html`.
6. **Clasificación de contenido**: cuestionario con navegador web integrado; resultado esperado: Todos / PEGI 3.
7. **Público objetivo**: no dirigida a niños.
8. **Permisos**: micrófono (grabar audio), internet; cámara solo mediante selector del sistema. Justifica el micrófono en la declaración de permisos.
9. En la app: **Ajustes → Privacidad y soporte** muestra enlaces visibles a la política de privacidad y al soporte (también en iOS).
10. Cuenta personal nueva: revisa en Play Console el requisito vigente de pruebas cerradas con testers durante 14 días antes de pedir producción.
11. Sube los cambios de `main` solo cuando quieras; el flujo `Android Build` compila APK de prueba y el flujo `Release` (etiqueta `v*`) publica APK + AAB + IPA.

## App Store (iOS)

### Lo que ya está en el proyecto

- `native/iosApp/BestNotes/PrivacyInfo.xcprivacy`: manifiesto de privacidad de Apple (sin seguimiento, sin datos recogidos; motivos de API aceptados para `UserDefaults` y marcas de tiempo de archivos).
- `ITSAppUsesNonExemptEncryption = false` en `project.yml` (la app solo usa HTTPS estándar).
- Versión 2.2.10 (230), icono 1024×1024 en `Assets.xcassets/AppIcon.appiconset`, idiomas español e inglés declarados (`CFBundleLocalizations`).
- El workflow `Release` (etiqueta `v*`) compila la IPA sin firmar y comprueba que `PrivacyInfo.xcprivacy` está dentro de la app.

### Firma y subida (requiere cuenta de Apple Developer)

No se puede firmar una IPA de App Store sin un certificado de distribución de una cuenta de Apple Developer Program (99 USD al año). En este entorno no hay acceso a esa cuenta; estos pasos los tiene que hacer el titular:

1. Inscribe la app en App Store Connect con el bundle ID `app.bestnotes.ios` (o cámbialo en `native/iosApp/project.yml`) y crea el registro de la app.
2. En el portal de Apple Developer, crea:
   - un certificado **Apple Distribution** y expórtalo como `.p12` con contraseña;
   - un **App Store provisioning profile** para `app.bestnotes.ios` con ese certificado.
3. Guarda los secretos en GitHub (Settings → Secrets and variables → Actions):
   - `IOS_TEAM_ID`
   - `IOS_DIST_CERT_P12_BASE64` y `IOS_DIST_CERT_PASSWORD`
   - `IOS_PROVISIONING_PROFILE_BASE64` y `IOS_PROVISIONING_PROFILE_NAME`
   - Opcionales para subir a TestFlight: `ASC_KEY_ID`, `ASC_ISSUER_ID`, `ASC_PRIVATE_KEY_P8_BASE64` (clave de API de App Store Connect con rol App Manager).
4. Lanza el workflow **iOS App Store (signed)** (`workflow_dispatch`) y marca `upload` para subirlo a TestFlight; o descarga el artefacto `ios-appstore-ipa` y súbelo con Transporter / Xcode Organizer.
   - Este workflow se preparó sin credenciales reales, así que su primera ejecución con secretos hay que revisarla en GitHub Actions.
5. En App Store Connect:
   - **Privacidad de la app**: «Datos no recopilados»; URL de privacidad `https://elioxy.github.io/BestNotes/privacy.html`; URL de soporte `https://github.com/ElioXY/BestNotes/issues`. Dentro de la app: **Ajustes → Privacidad y soporte**.
   - **Clasificación por edad**: 4+ base; si revisión considera el navegador integrado, 12+ con «acceso a internet sin restricciones».
   - **Categoría**: Productividad (secundaria: Notas).
   - Ficha en español e inglés según [STORE.md](STORE.md); faltan capturas de iPad (12,9" o 13") y de iPhone (6,9" o 6,5") hechas con el simulador o un dispositivo.
   - **Cumplimiento de exportación**: ya declarado en `Info.plist` (`ITSAppUsesNonExemptEncryption = false`).

## Lo que no se puede hacer desde este entorno

- Subir a Google Play Console o App Store Connect: no hay acceso a esas consolas ni a la cuenta de Apple Developer.
- Firmar la IPA para App Store: falta el certificado y el perfil de distribución de Apple.
- Hacer capturas reales de la app en tablet o simulador.

## Comprobaciones antes de enviar a revisión

- [ ] URL de privacidad abre en un navegador sin sesión (`https://elioxy.github.io/BestNotes/privacy.html`).
- [ ] El AAB `BestNotes-android.aab` del release v2.2.10 se sube sin errores a Play Console.
- [ ] Datos de seguridad de Play y privacidad de App Store marcados como «no se recopilan datos».
- [ ] Capturas de pantalla de Android (teléfono y tablet) y de iOS (iPhone e iPad) subidas.
- [ ] Prueba de 10 minutos con dedo y Apple Pencil/S Pen en dispositivos reales.
- [ ] Correo `elioxiang21@gmail.com` activo y revisado para responder consultas de privacidad.
