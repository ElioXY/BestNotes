# BestNotes sync server

Backend de sincronización para BestNotes. Escrito en Rust (axum + SQLite). Guarda cuentas,
filas de la biblioteca (cuadernos, páginas, carpetas, PDF) y los blobs binarios de los PDF.

## Servidor público

Este servidor ya está desplegado en Railway:

- URL: `https://bestnotes-sync-production.up.railway.app`
- Proyecto: `welcoming-benevolence`, servicio `bestnotes-sync`
- Volumen: `bestnotes-sync-volume`, montado en `/data`
- Base de datos: `/data/bestnotes.db`

Pon esa URL en la app: **Ajustes → Sincronización**.
El plan Free duerme el servicio tras unos minutos sin uso. La primera sincronización puede
tardar unos segundos en despertarlo.

## Ejecutar

```bash
cd server
cargo run --release
# escucha en http://0.0.0.0:8080 y crea data/bestnotes.db
```

Variables de entorno:

| Variable | Por defecto | Uso |
| --- | --- | --- |
| `PORT` | `8080` | Puerto HTTP |
| `DATABASE_PATH` | `data/bestnotes.db` | Archivo SQLite (se crea solo) |
| `TOKEN_TTL_DAYS` | `90` | Duración de la sesión |
| `RUST_LOG` | `info,tower_http=info` | Nivel de log |

## Docker

```bash
docker build -t bestnotes-server .
docker run -d -p 8080:8080 -v bestnotes-data:/data --name bestnotes-server bestnotes-server
```

Publícalo con HTTPS (Railway, Fly.io, Render, un VPS con Caddy/Nginx o tu NAS) y usa esa URL
en la app: **Ajustes → Sincronización**.

## Prueba extremo a extremo

Con el servidor levantado, el script hace el ciclo real por HTTP: registro, login en un segundo
dispositivo, push, pull, subida y descarga de un PDF, conflicto de última escritura y errores
de credenciales.

```bash
node tests/e2e-sync.mjs
# o contra otro host:
BESTNOTES_SYNC_URL=http://127.0.0.1:8080 node tests/e2e-sync.mjs
```

Además, `../tests/client-sync` usa el motor real de la app (zustand + IndexedDB simulado) para
simular dos dispositivos. Compílalo y ejecútalo desde la raíz del repo:

```bash
npx vite build --config tests/client-sync/vite.config.ts
node tests/client-sync/dist/main.mjs seed  /tmp/bestnotes-state.json
node tests/client-sync/dist/main.mjs pull  /tmp/bestnotes-state.json
node tests/client-sync/dist/main.mjs check /tmp/bestnotes-state.json
node tests/client-sync/dist/main.mjs delete /tmp/bestnotes-state.json
node tests/client-sync/dist/main.mjs verify-gone /tmp/bestnotes-state.json
```

El workflow **Server Build** ejecuta las dos pruebas en cada cambio.

## API

Todas las rutas son JSON excepto el blob:

| Método | Ruta | Cuerpo | Respuesta |
| --- | --- | --- | --- |
| POST | `/api/register` | `{email, authKey, deviceId, deviceName}` | `{token}` |
| POST | `/api/login` | `{email, authKey, deviceId, deviceName}` | `{token}` |
| POST | `/api/pull` | `{token, since}` | `{serverTime, notebooks, pages, folders, pdfs}` |
| POST | `/api/push` | `{token, notebooks, pages, folders, pdfs}` | `{serverTime}` |
| GET | `/api/blob/{id}?token=` | — | binario |
| PUT | `/api/blob/{id}?token=` | binario | `{ok}` |
| GET | `/api/health` | — | `{ok}` |

La contraseña nunca llega al servidor: el cliente envía `authKey` derivada con PBKDF2-SHA256
(120 000 iteraciones). Los conflictos se resuelven por `updatedAt` (gana la última escritura).
