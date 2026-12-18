package app.bestnotes.android

import android.content.Context
import android.net.Uri
import app.bestnotes.shared.data.LibraryCodec
import app.bestnotes.shared.data.LibraryRepository
import org.json.JSONObject
import java.io.File
import java.util.Base64

/** Backup .bestnotes files with library JSON and PDF blobs. */
object BackupUtils {
    fun export(context: Context, repository: LibraryRepository, pdfStore: PdfStore): File {
        val outDir = File(context.cacheDir, "exports").apply { mkdirs() }
        val file = File(outDir, "BestNotes-${System.currentTimeMillis()}.bestnotes")
        val root = JSONObject()
            .put("version", 1)
            .put("exportedAt", System.currentTimeMillis())
            .put("library", JSONObject(LibraryCodec.encode(repository.library)))
        val blobs = JSONObject()
        for (id in repository.library.pdfs.keys) {
            pdfStore.readBytes(id)?.let { blobs.put(id, Base64.getEncoder().encodeToString(it)) }
        }
        root.put("blobs", blobs)
        file.writeText(root.toString())
        return file
    }

    fun import(context: Context, uri: Uri, repository: LibraryRepository, pdfStore: PdfStore): Int {
        val text = context.contentResolver.openInputStream(uri)?.use { input -> input.bufferedReader(Charsets.UTF_8).use { it.readText() } }
            ?: error("No se pudo leer el archivo")
        val root = JSONObject(text)
        val libraryJson = root.optJSONObject("library")?.toString() ?: error("Archivo de copia no válido")
        val library = LibraryCodec.decode(libraryJson)
        val blobs = root.optJSONObject("blobs")
        if (blobs != null) {
            for (id in library.pdfs.keys) {
                val b64 = blobs.optString(id)
                if (b64.isNotBlank()) {
                    runCatching { pdfStore.saveBytes(id, Base64.getDecoder().decode(b64)) }
                }
            }
        }
        return repository.importLibrary(library)
    }
}
