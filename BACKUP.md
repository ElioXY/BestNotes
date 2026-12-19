# Formato de copia abierto `.bestnotes`

Copia de seguridad completa en JSON UTF-8 que el usuario puede guardar, mover o inspeccionar donde quiera (Android: Compartir y exportar → copia; Ajustes → Datos; iOS: exportación de copia del cuaderno). No depende de ningún servicio ni cuenta.

```json
{
  "version": 1,
  "exportedAt": 1766131200000,
  "library": {
    "notebooks": { "<id>": { "id": "...", "title": "...", "infiniteCanvas": false, "pageIds": ["..."] } },
    "pages": { "<id>": { "id": "...", "strokes": [], "texts": [], "images": [], "stickers": [] } },
    "folders": {},
    "pdfs": {},
    "deleted": {}
  },
  "blobs": {
    "<pdfId>": "<bytes del PDF en base64>"
  }
}
```

- `library` usa el mismo esquema que el módulo compartido (`LibraryCodec`, Kotlin Multiplatform): cuadernos, páginas, carpetas, metadatos de PDF y marcas de borrado para la sincronización.
- Los trazos son vectores: cada punto guarda `x`, `y`, presión `p`, inclinación opcional `tilt` (radianes) y marca de tiempo opcional `t` (milisegundos). Nunca se guardan como bitmap.
- `blobs` contiene los PDF importados en base64; las imágenes y grabaciones van dentro de la página como data URL.
- `version` permite migraciones futuras. Al importar, la app mezcla la biblioteca con la existente mediante el mismo algoritmo de fusión que usa la sincronización.
- Formatos de exportación adicionales: PDF (por cuaderno) y PNG (página actual, en Android e iOS: 1240×1754 o 1754×1240).
