# BestNotes sync server

Backend de sincronización para BestNotes. Escrito en Rust (axum + SQLite). Guarda cuentas,
filas de la biblioteca (cuadernos, páginas, carpetas, PDF) y los blobs binarios de los PDF.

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
