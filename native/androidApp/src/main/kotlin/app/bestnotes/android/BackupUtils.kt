package app.bestnotes.android

import android.content.Context
import android.net.Uri
import app.bestnotes.shared.data.BackupFormat
import app.bestnotes.shared.data.LibraryCodec
import app.bestnotes.shared.data.LibraryRepository
import java.io.File
import java.util.Base64

/** Backup .bestnotes files (open JSON with the library and PDF blobs) via the shared format. */
object BackupUtils {
    fun export(context: Context, repository: LibraryRepository, pdfStore: PdfStore): File {
        val outDir = File(context.cacheDir, "exports").apply { mkdirs() }
        val file = File(outDir, "BestNotes-${System.currentTimeMillis()}.${BackupFormat.EXTENSION}")
        val libraryJson = LibraryCodec.encode(repository.library)
        val blobs = HashMap<String, String>()
        for (id in repository.library.pdfs.keys) {
            pdfStore.readBytes(id)?.let { blobs[id] = Base64.getEncoder().encodeToString(it) }
        }
        file.writeText(BackupFormat.encode(libraryJson, blobs, System.currentTimeMillis()))
        return file
    }

    fun import(context: Context, uri: Uri, repository: LibraryRepository, pdfStore: PdfStore): Int {
        val text = context.contentResolver.openInputStream(uri)?.use { input -> input.bufferedReader(Charsets.UTF_8).use { it.readText() } }
            ?: error("No se pudo leer el archivo")
        val decoded = BackupFormat.decode(text) ?: error("Archivo de copia no válido")
        val (library, blobs) = decoded
        for ((id, b64) in blobs) {
            if (b64.isNotBlank()) runCatching { pdfStore.saveBytes(id, Base64.getDecoder().decode(b64)) }
        }
        return repository.importLibrary(library)
    }
}
