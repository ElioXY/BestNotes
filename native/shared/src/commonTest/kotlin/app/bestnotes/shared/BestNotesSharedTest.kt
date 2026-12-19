package app.bestnotes.shared

import app.bestnotes.shared.data.InMemoryStorage
import app.bestnotes.shared.data.LibraryCodec
import app.bestnotes.shared.data.LibraryRepository
import app.bestnotes.shared.data.TaskRepository
import app.bestnotes.shared.ink.penWidthFactor
import app.bestnotes.shared.ink.polygonSelect
import app.bestnotes.shared.ink.defaultRuler
import app.bestnotes.shared.ink.rulerSnapPoint
import app.bestnotes.shared.model.CoverStyle
import app.bestnotes.shared.model.InkStroke
import app.bestnotes.shared.model.Library
import app.bestnotes.shared.model.Notebook
import app.bestnotes.shared.model.Page
import app.bestnotes.shared.model.PenStyle
import app.bestnotes.shared.model.Point
import app.bestnotes.shared.model.Tombstones
import app.bestnotes.shared.sync.changesSince
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNotNull
import kotlin.test.assertTrue

class BestNotesSharedTest {
    private fun repo(clockValue: Long = 1000L): LibraryRepository {
        InMemoryStorage.value = null
        var t = clockValue
        return LibraryRepository(InMemoryStorage) {
            t += 100
            t
        }
    }

    @Test
    fun createsNotebookFromTemplateAndPersists() {
        val repository = repo()
        val notebook = repository.createNotebook("class")
        assertEquals("Notas de clase", notebook.title)
        assertEquals(1, notebook.pageIds.size)
        val page = repository.library.pages[notebook.pageIds.first()]
        assertNotNull(page)
        assertEquals(2, page.texts.size)
        assertTrue(page.texts.first().text.startsWith("Clase:"))

        val reloaded = LibraryRepository(InMemoryStorage)
        assertEquals(notebook.id, reloaded.library.notebooks.keys.first())
        assertEquals(page.id, reloaded.library.pages.keys.first())
    }

    @Test
    fun addAndDeletePagesKeepsTombstones() {
        val repository = repo()
        val notebook = repository.createNotebook("blank")
        val second = repository.addPage(notebook.id)
        assertNotNull(second)
        assertEquals(2, repository.library.notebooks[notebook.id]!!.pageIds.size)
        repository.deletePage(notebook.id, second.id)
        assertEquals(1, repository.library.notebooks[notebook.id]!!.pageIds.size)
        assertTrue(repository.library.deleted.pages.containsKey(second.id))
    }

    @Test
    fun deleteNotebookCreatesTombstone() {
        val repository = repo()
        val notebook = repository.createNotebook("class")
        val pageId = notebook.pageIds.first()
        repository.deleteNotebook(notebook.id)
        assertTrue(repository.library.notebooks.isEmpty())
        assertTrue(repository.library.pages.isEmpty())
        assertTrue(repository.library.deleted.notebooks.containsKey(notebook.id))
        assertTrue(repository.library.deleted.pages.containsKey(pageId))
    }

    @Test
    fun jsonRoundTripKeepsNewFieldsAndCovers() {
        val repository = repo()
        val notebook = repository.createNotebook("planner")
        val page = repository.library.pages[notebook.pageIds.first()]!!
        val withStroke = page.copy(
            strokes = listOf(
                InkStroke(
                    id = "s1", tool = "pen", color = "#241C14", width = 2.4,
                    points = listOf(Point(10.0, 20.0, 0.5), Point(30.0, 40.0, 0.8)),
                    penStyle = PenStyle.FOUNTAIN,
                ),
            ),
        )
        repository.updatePage(withStroke)
        val decoded = LibraryCodec.decode(LibraryCodec.encode(repository.library))
        val nb = decoded.notebooks[notebook.id]!!
        assertTrue(nb.cover is CoverStyle.Gradient)
        assertEquals(1, decoded.pages[withStroke.id]!!.strokes.size)
        assertEquals(0.8, decoded.pages[withStroke.id]!!.strokes.first().points[1].p)
    }

    @Test
    fun applyRemoteUsesLastWriterWinsAndDeletes() {
        val repository = repo(1000L)
        val nb = repository.createNotebook("blank")
        val localTime = repository.library.notebooks[nb.id]!!.updatedAt
        val remoteNotebook = nb.copy(title = "Remoto", updatedAt = localTime + 50)
        val pulled = repository.applyRemote(Library(notebooks = mapOf(nb.id to remoteNotebook)))
        assertEquals(1, pulled)
        assertEquals("Remoto", repository.library.notebooks[nb.id]!!.title)

        // Older remote edit must be ignored.
        val older = remoteNotebook.copy(title = "Viejo", updatedAt = localTime - 10)
        repository.applyRemote(Library(notebooks = mapOf(nb.id to older)))
        assertEquals("Remoto", repository.library.notebooks[nb.id]!!.title)

        // A newer tombstone removes it.
        repository.applyRemote(Library(deleted = Tombstones(notebooks = mapOf(nb.id to localTime + 500))))
        assertTrue(repository.library.notebooks.isEmpty())
    }

    @Test
    fun lassoSelectsInsideAndCrossingStrokes() {
        val loop = listOf(Point(100.0, 100.0), Point(300.0, 100.0), Point(300.0, 300.0), Point(100.0, 300.0))
        val strokes = listOf(
            InkStroke(id = "in", color = "#000", width = 2.0, points = listOf(Point(150.0, 150.0), Point(200.0, 200.0))),
            InkStroke(id = "cross", color = "#000", width = 2.0, points = listOf(Point(50.0, 200.0), Point(250.0, 200.0))),
            InkStroke(id = "out", color = "#000", width = 2.0, points = listOf(Point(400.0, 400.0), Point(500.0, 500.0))),
        )
        assertEquals(listOf("in", "cross"), polygonSelect(loop, strokes))
    }

    @Test
    fun penPressureRulesMatchOriginal() {
        assertEquals(1.0, penWidthFactor(PenStyle.BALLPOINT, 0.2, 1.0))
        assertEquals(1.0, penWidthFactor(PenStyle.FOUNTAIN, 0.2, 0.0))
        assertTrue(penWidthFactor(PenStyle.BRUSH, 0.2, 1.0) < penWidthFactor(PenStyle.BRUSH, 0.9, 1.0))
        assertTrue(penWidthFactor(PenStyle.FOUNTAIN, 0.2, 1.0) >= 0.4)
    }

    @Test
    fun pdfDuplicateAndFavorite() {
        val repository = repo()
        val pdfNb = repository.importPdfNotebook("pdf-1", "Clase.pdf", 2048L, 3)
        assertEquals(3, pdfNb.pageIds.size)
        assertEquals("pdf", repository.library.pages[pdfNb.pageIds[0]]?.kind)
        assertEquals(3, repository.library.pdfs["pdf-1"]?.pageCount)
        repository.toggleFavorite(pdfNb.id)
        assertEquals(true, repository.library.notebooks[pdfNb.id]?.favorite)
        val copy = repository.duplicateNotebook(pdfNb.id)!!
        assertEquals(3, copy.pageIds.size)
        assertEquals(pdfNb.title + " copia", copy.title)
        repository.duplicatePage(pdfNb.id, pdfNb.pageIds[1])
        assertEquals(4, repository.library.notebooks[pdfNb.id]?.pageIds?.size)
        repository.deletePage(pdfNb.id, pdfNb.pageIds[0])
        assertEquals(3, repository.library.notebooks[pdfNb.id]?.pageIds?.size)
        // Deleting the only page keeps one fresh page.
        val single = repository.createNotebook("blank")
        repository.deletePage(single.id, single.pageIds[0])
        assertEquals(1, repository.library.notebooks[single.id]?.pageIds?.size)
    }

    @Test
    fun studyTasksPersist() {
        val storage = InMemoryStorage
        storage.value = null
        val tasks = TaskRepository(storage) { 5_000L }
        val task = tasks.add("Repasar tema 3")!!
        assertEquals(1, tasks.tasks.size)
        tasks.toggle(task.id)
        assertEquals(true, tasks.tasks[0].done)
        val reloaded = TaskRepository(storage)
        assertEquals(1, reloaded.tasks.size)
        assertEquals(true, reloaded.tasks[0].done)
        reloaded.remove(task.id)
        assertEquals(0, reloaded.tasks.size)
    }

    @Test
    fun readsRowsCreatedByTheSyncWeb() {
        // The sync web (src/sync-web/App.tsx) pushes this exact shape.
        val webJson = """
            {
              "notebooks": {"nb-web": {"id": "nb-web", "title": "Biología · Tema 4", "cover": {"type": "solid", "color": "#2F5DA8"}, "favorite": false, "folderId": "folder-web", "createdAt": 1766000000000, "updatedAt": 1766000000000, "lastOpenedAt": 1766000000000, "pageIds": ["page-web"]}},
              "pages": {"page-web": {"id": "page-web", "kind": "note", "paper": "ruled", "background": "white", "orientation": "portrait", "strokes": [], "texts": [{"id": "text-web", "x": 130, "y": 170, "width": 980, "text": "La célula", "fontSize": 46, "color": "#241C14", "font": "system"}], "images": [], "stickers": [], "createdAt": 1766000000000, "updatedAt": 1766000000000}},
              "folders": {"folder-web": {"id": "folder-web", "name": "Biología", "parentId": null, "createdAt": 1766000000000, "updatedAt": 1766000000000}}
            }
        """.trimIndent()
        val web = LibraryCodec.decode(webJson)
        val notebook = web.notebooks["nb-web"]
        assertNotNull(notebook)
        assertEquals("Biología · Tema 4", notebook.title)
        assertEquals(CoverStyle.Solid("#2F5DA8"), notebook.cover)
        assertEquals("folder-web", notebook.folderId)
        val page = web.pages["page-web"]
        assertNotNull(page)
        assertEquals("La célula", page.texts.single().text)
        assertEquals("system", page.texts.single().font)
        assertEquals("Biología", web.folders["folder-web"]?.name)

        // The apps merge it, edit the text and push it back with a newer stamp.
        val base = 1_766_000_000_000L
        val repository = repo(base)
        repository.applyRemote(web)
        repository.updatePage(page.copy(texts = listOf(page.texts.single().copy(text = "La célula · editada"))))
        val pushed = repository.library.changesSince(base)
        assertEquals("La célula · editada", pushed.pages["page-web"]?.texts?.single()?.text)
        assertTrue(pushed.pages.getValue("page-web").updatedAt > base)
        assertTrue(pushed.notebooks.getValue("nb-web").updatedAt > base)
    }

    @Test
    fun rulerSnapDrawsJustOutsideTheEdge() {
        val ruler = defaultRuler(1240.0, 1754.0)
        val top = rulerSnapPoint(ruler, Point(600.0, ruler.y), "top", false, 2.4)
        assertEquals(600.0, top.x)
        assertTrue(top.y < ruler.y - ruler.thickness / 2.0)
    }
}
