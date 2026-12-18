package app.bestnotes.shared.sync

import app.bestnotes.shared.model.Folder
import app.bestnotes.shared.model.Library
import app.bestnotes.shared.model.Notebook
import app.bestnotes.shared.model.Page
import app.bestnotes.shared.model.PdfFile
import app.bestnotes.shared.model.Tombstones
import kotlinx.serialization.Serializable

/** Wire protocol of the bundled Rust server (`server/`). */
@Serializable
data class RegisterRequest(
    val email: String,
    val authKey: String,
    val deviceId: String,
    val deviceName: String,
)

@Serializable
data class LoginRequest(
    val email: String,
    val authKey: String,
    val deviceId: String,
    val deviceName: String,
)

@Serializable
data class TokenResponse(val token: String)

@Serializable
data class PullRequest(val token: String, val since: Long)

@Serializable
data class PushRequest(
    val token: String,
    val notebooks: Map<String, Notebook> = emptyMap(),
    val pages: Map<String, Page> = emptyMap(),
    val folders: Map<String, Folder> = emptyMap(),
    val pdfs: Map<String, PdfFile> = emptyMap(),
    val deleted: Tombstones = Tombstones(),
)

@Serializable
data class PullResponse(
    val serverTime: Long = 0L,
    val notebooks: Map<String, Notebook> = emptyMap(),
    val pages: Map<String, Page> = emptyMap(),
    val folders: Map<String, Folder> = emptyMap(),
    val pdfs: Map<String, PdfFile> = emptyMap(),
    val deleted: Tombstones = Tombstones(),
)

@Serializable
data class PushResponse(val serverTime: Long = 0L)

@Serializable
data class ApiError(val error: String = "")

/** Rows changed after `since`, ready to send to `/api/push`. */
fun Library.changesSince(since: Long): PushRequest {
    fun <T> changed(rows: Map<String, T>, stamp: (T) -> Long): Map<String, T> =
        rows.filterValues { stamp(it) > since }

    fun recentTombstones(ids: Map<String, Long>) = ids.filterValues { it > since }

    return PushRequest(
        token = "",
        notebooks = changed(notebooks, Notebook::updatedAt),
        pages = changed(pages, Page::updatedAt),
        folders = changed(folders, Folder::updatedAt),
        pdfs = changed(pdfs, PdfFile::updatedAt),
        deleted = Tombstones(
            notebooks = recentTombstones(deleted.notebooks),
            pages = recentTombstones(deleted.pages),
            folders = recentTombstones(deleted.folders),
            pdfs = recentTombstones(deleted.pdfs),
        ),
    )
}
