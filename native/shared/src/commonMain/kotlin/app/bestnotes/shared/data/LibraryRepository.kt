package app.bestnotes.shared.data

import app.bestnotes.shared.currentTimeMillis
import app.bestnotes.shared.model.CoverStyle
import app.bestnotes.shared.model.Folder
import app.bestnotes.shared.model.Library
import app.bestnotes.shared.model.Notebook
import app.bestnotes.shared.model.PaperColor
import app.bestnotes.shared.model.PaperStyle
import app.bestnotes.shared.model.Page
import app.bestnotes.shared.model.PdfFile
import app.bestnotes.shared.model.Templates
import app.bestnotes.shared.model.newId
import app.bestnotes.shared.model.pageSize

/**
 * Shared library logic used by every platform: notebooks, pages, templates,
 * JSON persistence and last-writer-wins merge for cloud sync.
 */
class LibraryRepository(
    private val storage: SharedStorage,
    private val clock: () -> Long = { currentTimeMillis() },
) {
    var library: Library = LibraryCodec.decode(storage.load())
        private set

    private fun persist(next: Library) {
        library = next
        storage.save(LibraryCodec.encode(next))
    }

    fun reload() {
        library = LibraryCodec.decode(storage.load())
    }

    fun recentNotebooks(): List<Notebook> =
        library.notebooks.values.sortedWith(
            compareByDescending<Notebook> { it.lastOpenedAt }.thenByDescending { it.updatedAt },
        )

    fun pageOf(notebook: Notebook, pageId: String): Page? = library.pages[pageId]?.takeIf { pageId in notebook.pageIds }

    fun createNotebook(templateId: String = "blank", titleOverride: String? = null, folderId: String? = null): Notebook {
        val template = Templates.get(templateId)
        val now = clock()
        val page = Page(
            id = newId(),
            paper = template.paper,
            background = template.background,
            orientation = template.orientation,
            texts = Templates.firstPageTexts(template.id),
            createdAt = now,
            updatedAt = now,
        )
        val notebook = Notebook(
            id = newId(),
            title = titleOverride?.trim()?.takeIf { it.isNotEmpty() } ?: template.title,
            cover = template.cover,
            folderId = folderId?.takeIf { it in library.folders },
            createdAt = now,
            updatedAt = now,
            lastOpenedAt = now,
            pageIds = listOf(page.id),
            infiniteCanvas = template.infinite,
        )
        persist(
            library.copy(
                notebooks = library.notebooks + (notebook.id to notebook),
                pages = library.pages + (page.id to page),
            ),
        )
        return notebook
    }

    /**
     * Creates a text document: a single page of kind `text` whose body lives in `typed`.
     * The same shared shape is used by the iOS app.
     */
    fun createTextDocument(title: String? = null, text: String = "", folderId: String? = null): Notebook {
        val now = clock()
        val page = Page(
            id = newId(),
            kind = "text",
            paper = PaperStyle.BLANK,
            background = PaperColor.WHITE,
            typed = text,
            createdAt = now,
            updatedAt = now,
        )
        val clean = title?.trim().orEmpty()
        val notebook = Notebook(
            id = newId(),
            title = clean.ifEmpty { "Documento de texto" },
            cover = CoverStyle.Gradient("#2F6FED", "#274F91"),
            folderId = folderId?.takeIf { it in library.folders },
            createdAt = now,
            updatedAt = now,
            lastOpenedAt = now,
            pageIds = listOf(page.id),
        )
        persist(
            library.copy(
                notebooks = library.notebooks + (notebook.id to notebook),
                pages = library.pages + (page.id to page),
            ),
        )
        return notebook
    }

    /** True when the notebook is a text document (its first page has kind `text`). */
    fun isTextNotebook(notebook: Notebook): Boolean =
        notebook.pageIds.firstOrNull()?.let { library.pages[it]?.kind } == "text"

    fun renameNotebook(id: String, title: String) {
        val nb = library.notebooks[id] ?: return
        val clean = title.trim()
        if (clean.isEmpty()) return
        persist(library.copy(notebooks = library.notebooks + (id to nb.copy(title = clean, updatedAt = clock()))))
    }

    fun openNotebook(id: String) {
        val nb = library.notebooks[id] ?: return
        persist(library.copy(notebooks = library.notebooks + (id to nb.copy(lastOpenedAt = clock()))))
    }

    fun deleteNotebook(id: String) {
        val nb = library.notebooks[id] ?: return
        val now = clock()
        val pageIds = nb.pageIds
        val deleted = library.deleted
        persist(
            library.copy(
                notebooks = library.notebooks - id,
                pages = library.pages - pageIds.toSet(),
                deleted = deleted.copy(
                    notebooks = deleted.notebooks + (id to now),
                    pages = deleted.pages + pageIds.associateWith { now },
                ),
            ),
        )
    }

    fun addPage(notebookId: String): Page? {
        val nb = library.notebooks[notebookId] ?: return null
        val now = clock()
        val last = nb.pageIds.lastOrNull()?.let { library.pages[it] }
        val page = Page(
            id = newId(),
            paper = last?.paper ?: PaperStyle.RULED,
            background = last?.background ?: PaperColor.WHITE,
            orientation = last?.orientation ?: app.bestnotes.shared.model.Orientation.PORTRAIT,
            createdAt = now,
            updatedAt = now,
        )
        val nextNb = nb.copy(pageIds = nb.pageIds + page.id, updatedAt = now)
        persist(
            library.copy(
                notebooks = library.notebooks + (notebookId to nextNb),
                pages = library.pages + (page.id to page),
            ),
        )
        return page
    }

    fun updatePage(page: Page) {
        if (page.id !in library.pages) return
        val now = clock()
        val clean = page.copy(updatedAt = now)
        val owner = library.notebooks.values.firstOrNull { page.id in it.pageIds }
        val notebooks = if (owner != null) {
            library.notebooks + (owner.id to owner.copy(updatedAt = now))
        } else {
            library.notebooks
        }
        persist(library.copy(pages = library.pages + (page.id to clean), notebooks = notebooks))
    }

    fun deletePage(notebookId: String, pageId: String) {
        val nb = library.notebooks[notebookId] ?: return
        if (pageId !in nb.pageIds) return
        val now = clock()
        var pageIds = nb.pageIds - pageId
        var pages = library.pages - pageId
        // A notebook always keeps at least one page.
        if (pageIds.isEmpty()) {
            val fresh = Page(id = newId(), createdAt = now, updatedAt = now)
            pageIds = listOf(fresh.id)
            pages = pages + (fresh.id to fresh)
        }
        val deleted = library.deleted
        persist(
            library.copy(
                notebooks = library.notebooks + (notebookId to nb.copy(pageIds = pageIds, updatedAt = now)),
                pages = pages,
                deleted = deleted.copy(pages = deleted.pages + (pageId to now)),
            ),
        )
    }

    fun toggleFavorite(id: String) {
        val nb = library.notebooks[id] ?: return
        persist(library.copy(notebooks = library.notebooks + (id to nb.copy(favorite = !nb.favorite, updatedAt = clock()))))
    }

    fun createFolder(name: String, parentId: String? = null): Folder? {
        val clean = name.trim()
        if (clean.isEmpty()) return null
        val now = clock()
        val folder = Folder(id = newId(), name = clean.take(60), parentId = parentId, createdAt = now, updatedAt = now)
        persist(library.copy(folders = library.folders + (folder.id to folder)))
        return folder
    }

    fun renameFolder(id: String, name: String) {
        val folder = library.folders[id] ?: return
        val clean = name.trim()
        if (clean.isEmpty()) return
        persist(library.copy(folders = library.folders + (id to folder.copy(name = clean.take(60), updatedAt = clock()))))
    }

    fun deleteFolder(id: String) {
        if (id !in library.folders) return
        val now = clock()
        val affected = library.notebooks.filterValues { it.folderId == id }
        val notebooks = library.notebooks + affected.mapValues { (_, nb) -> nb.copy(folderId = null, updatedAt = now) }
        val deleted = library.deleted
        persist(
            library.copy(
                folders = library.folders - id,
                notebooks = notebooks,
                deleted = deleted.copy(folders = deleted.folders + (id to now)),
            ),
        )
    }

    fun moveNotebookToFolder(notebookId: String, folderId: String?) {
        val nb = library.notebooks[notebookId] ?: return
        val target = folderId?.takeIf { it in library.folders }
        persist(library.copy(notebooks = library.notebooks + (notebookId to nb.copy(folderId = target, updatedAt = clock()))))
    }

    fun duplicateNotebook(id: String): Notebook? {
        val nb = library.notebooks[id] ?: return null
        val now = clock()
        val copies = nb.pageIds.mapNotNull { library.pages[it] }.map { page ->
            page.copy(id = newId(), pencilData = page.pencilData, createdAt = now, updatedAt = now)
        }
        val copy = nb.copy(
            id = newId(),
            title = "${nb.title} copia",
            createdAt = now,
            updatedAt = now,
            lastOpenedAt = now,
            pageIds = copies.map { it.id },
        )
        persist(
            library.copy(
                notebooks = library.notebooks + (copy.id to copy),
                pages = library.pages + copies.associateBy { it.id },
            ),
        )
        return copy
    }

    fun duplicatePage(notebookId: String, pageId: String): Page? {
        val nb = library.notebooks[notebookId] ?: return null
        val page = library.pages[pageId] ?: return null
        val now = clock()
        val copy = page.copy(id = newId(), createdAt = now, updatedAt = now)
        val idx = nb.pageIds.indexOf(pageId)
        val ids = nb.pageIds.toMutableList().also { if (idx >= 0) it.add(idx + 1, copy.id) else it.add(copy.id) }
        persist(
            library.copy(
                notebooks = library.notebooks + (notebookId to nb.copy(pageIds = ids, updatedAt = now)),
                pages = library.pages + (copy.id to copy),
            ),
        )
        return copy
    }

    /** Creates a notebook whose pages render a PDF stored by the platform. */
    fun importPdfNotebook(pdfId: String, name: String, size: Long, pageCount: Int, folderId: String? = null): Notebook {
        val now = clock()
        val count = pageCount.coerceAtLeast(1)
        val pages = (0 until count).map { i ->
            Page(
                id = newId(),
                kind = "pdf",
                paper = PaperStyle.BLANK,
                background = PaperColor.WHITE,
                pdfId = pdfId,
                pdfPage = i,
                createdAt = now + i,
                updatedAt = now + i,
            )
        }
        val cleanName = name.trim().removeSuffix(".pdf").trim().ifEmpty { "Documento" }
        val notebook = Notebook(
            id = newId(),
            title = cleanName,
            cover = app.bestnotes.shared.model.CoverStyle.Solid("#3B6FB6"),
            folderId = folderId?.takeIf { it in library.folders },
            createdAt = now,
            updatedAt = now,
            lastOpenedAt = now,
            pageIds = pages.map { it.id },
        )
        val pdf = PdfFile(id = pdfId, name = name, size = size, pageCount = count, updatedAt = now)
        persist(
            library.copy(
                notebooks = library.notebooks + (notebook.id to notebook),
                pages = library.pages + pages.associateBy { it.id },
                pdfs = library.pdfs + (pdfId to pdf),
            ),
        )
        return notebook
    }

    fun deleteNotebookEverywhere(id: String) = deleteNotebook(id)

    /** Replaces the catalog with a backup or remote snapshot (LWW merge). */
    fun importLibrary(remote: Library): Int = applyRemote(remote)

    /**
     * Merge remote rows using last-writer-wins by `updatedAt` and remove rows
     * deleted on another device. Returns the number of local rows replaced.
     */
    fun applyRemote(remote: Library): Int {
        val merged = LibraryMerge.merge(library, remote)
        persist(merged.library)
        return merged.pulled
    }

    fun pageSizeFor(page: Page): Pair<Double, Double> = pageSize(page.orientation)

    /** Switches a notebook between fixed pages and the free infinite canvas. */
    fun setInfiniteCanvas(notebookId: String, enabled: Boolean): Notebook? {
        val nb = library.notebooks[notebookId] ?: return null
        val updated = nb.copy(infiniteCanvas = enabled, updatedAt = clock())
        persist(library.copy(notebooks = library.notebooks + (notebookId to updated)))
        return updated
    }

    /** Moves a page inside the notebook order (drag and drop in the pages panel). */
    fun reorderPage(notebookId: String, from: Int, to: Int): Boolean {
        val nb = library.notebooks[notebookId] ?: return false
        val ids = nb.pageIds.toMutableList()
        if (from !in ids.indices || to !in ids.indices || from == to) return false
        val moved = ids.removeAt(from)
        ids.add(to, moved)
        persist(library.copy(notebooks = library.notebooks + (notebookId to nb.copy(pageIds = ids, updatedAt = clock()))))
        return true
    }
}
