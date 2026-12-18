package app.bestnotes.shared.data

import app.bestnotes.shared.model.Library
import app.bestnotes.shared.model.Notebook
import app.bestnotes.shared.model.Page
import app.bestnotes.shared.model.Tombstones

class LibraryMergeResult(val library: Library, val pulled: Int)

/** Pure last-writer-wins merge with tombstones, shared by Android storage and the iOS bridge. */
object LibraryMerge {
    fun merge(local: Library, remote: Library): LibraryMergeResult {
        var pulled = 0
        val deleted = mergeDeleted(local.deleted, remote.deleted)

        fun <T> mergeRows(
            localRows: Map<String, T>,
            incoming: Map<String, T>,
            tomb: Map<String, Long>,
            updatedAt: (T) -> Long,
        ): Map<String, T> {
            val out = localRows.toMutableMap()
            for ((id, ts) in tomb) {
                val current = out[id]
                if (current != null && ts >= updatedAt(current)) {
                    out.remove(id)
                    pulled++
                }
            }
            for ((id, row) in incoming) {
                val ts = updatedAt(row)
                val death = tomb[id]
                if (death != null && death >= ts) continue
                val current = out[id]
                if (current == null || ts > updatedAt(current)) {
                    out[id] = row
                    pulled++
                }
            }
            return out
        }

        val notebooks = mergeRows(local.notebooks, remote.notebooks, deleted.notebooks, Notebook::updatedAt)
        val pages = mergeRows(local.pages, remote.pages, deleted.pages, Page::updatedAt)
        val folders = mergeRows(local.folders, remote.folders, deleted.folders) { it.updatedAt }
        val pdfs = mergeRows(local.pdfs, remote.pdfs, deleted.pdfs) { it.updatedAt }

        return LibraryMergeResult(
            library = local.copy(notebooks = notebooks, pages = pages, folders = folders, pdfs = pdfs, deleted = deleted),
            pulled = pulled,
        )
    }

    private fun mergeDeleted(a: Tombstones, b: Tombstones): Tombstones {
        fun merge(x: Map<String, Long>, y: Map<String, Long>): Map<String, Long> {
            val out = x.toMutableMap()
            for ((id, ts) in y) {
                val old = out[id]
                out[id] = if (old == null || ts > old) ts else old
            }
            return out
        }
        return Tombstones(
            notebooks = merge(a.notebooks, b.notebooks),
            pages = merge(a.pages, b.pages),
            folders = merge(a.folders, b.folders),
            pdfs = merge(a.pdfs, b.pdfs),
        )
    }
}
