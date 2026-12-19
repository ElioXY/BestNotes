package app.bestnotes.shared.data

import app.bestnotes.shared.model.Library
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.JsonElement

/** Open `.bestnotes` backup envelope (JSON): library + PDF blobs in base64. */
@Serializable
data class BackupEnvelope(
    val version: Int,
    val exportedAt: Long,
    val library: JsonElement,
    val blobs: Map<String, String> = emptyMap(),
)

object BackupFormat {
    const val VERSION = 1
    const val EXTENSION = "bestnotes"

    /** Builds the backup text from the library JSON and base64 PDF blobs. */
    fun encode(libraryJson: String, blobs: Map<String, String> = emptyMap(), exportedAt: Long): String {
        val libraryElement = BestNotesJson.parseToJsonElement(libraryJson)
        return BestNotesJson.encodeToString(
            BackupEnvelope(version = VERSION, exportedAt = exportedAt, library = libraryElement, blobs = blobs),
        )
    }

    /** Returns the library and blobs, or null when the file is not a valid backup. */
    fun decode(text: String): Pair<Library, Map<String, String>>? = runCatching {
        val envelope = BestNotesJson.decodeFromString<BackupEnvelope>(text)
        if (envelope.version !in 1..VERSION) return null
        val library = LibraryCodec.decode(envelope.library.toString())
        library to envelope.blobs
    }.getOrNull()
}

/** File naming, size and MIME rules for PDF and PNG exports (shared by Android and iOS). */
data class ExportSpec(
    val fileName: String,
    val width: Int,
    val height: Int,
    val mime: String,
)

object ExportFormat {
    const val MIME_PNG = "image/png"
    const val MIME_PDF = "application/pdf"

    fun sanitize(name: String, fallback: String = "Cuaderno"): String {
        val cleaned = name.replace(Regex("[\\\\/:*?\"<>|]+"), "-").trim().take(80)
        return cleaned.ifEmpty { fallback }
    }

    /** A4-like 150 dpi PNG of one page; landscape pages swap width and height. */
    fun pngSpec(title: String, pageIndex: Int, landscape: Boolean): ExportSpec = ExportSpec(
        fileName = "${sanitize(title)}-${pageIndex + 1}.png",
        width = if (landscape) 1754 else 1240,
        height = if (landscape) 1240 else 1754,
        mime = MIME_PNG,
    )

    fun pdfSpec(title: String): ExportSpec = ExportSpec(
        fileName = "${sanitize(title)}.pdf",
        width = 1240,
        height = 1754,
        mime = MIME_PDF,
    )
}
