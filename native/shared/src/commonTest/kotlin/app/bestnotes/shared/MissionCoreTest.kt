package app.bestnotes.shared

import app.bestnotes.shared.a11y.pageAccessibilitySummary
import app.bestnotes.shared.bridge.SharedBridge
import app.bestnotes.shared.canvas.CanvasViewport
import app.bestnotes.shared.canvas.TileCache
import app.bestnotes.shared.canvas.TileKey
import app.bestnotes.shared.canvas.planTiles
import app.bestnotes.shared.canvas.tileRangeFor
import app.bestnotes.shared.canvas.visibleStrokes
import app.bestnotes.shared.canvas.zoomBucket
import app.bestnotes.shared.data.BackupFormat
import app.bestnotes.shared.data.ExportFormat
import app.bestnotes.shared.data.InMemoryStorage
import app.bestnotes.shared.data.LibraryCodec
import app.bestnotes.shared.data.LibraryRepository
import app.bestnotes.shared.data.PageHistory
import app.bestnotes.shared.i18n.AppStrings
import app.bestnotes.shared.ink.Bounds
import app.bestnotes.shared.ink.InputKind
import app.bestnotes.shared.ink.InputSample
import app.bestnotes.shared.ink.PalmGuard
import app.bestnotes.shared.ink.strokeBounds
import app.bestnotes.shared.model.InkStroke
import app.bestnotes.shared.model.Page
import app.bestnotes.shared.model.Point
import app.bestnotes.shared.model.Templates
import app.bestnotes.shared.model.TextItem
import app.bestnotes.shared.perf.DeviceTier
import app.bestnotes.shared.perf.qualityFor
import app.bestnotes.shared.study.Pomodoro
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertNotNull
import kotlin.test.assertNull
import kotlin.test.assertTrue

class MissionCoreTest {
    // ── Palm guard (area + speed) ──────────────────────────────────────────

    @Test
    fun palmGuardNeverBlocksSteadyFingerWritingWithoutStylus() {
        val guard = PalmGuard()
        // Ten minutes of finger writing: small contact moving at normal speed is never rejected.
        var t = 0L
        var x = 0.0
        var accepted = 0
        repeat(600) {
            val sample = InputSample(x, 40.0 + (it % 7), InputKind.FINGER, timeMs = t, size = 0.05)
            if (!guard.reject(sample)) accepted++
            x += 6.0
            t += 16L
        }
        assertEquals(600, accepted)
    }

    @Test
    fun palmGuardRejectsBigSlowContactsAndKeepsFingerWriting() {
        val guard = PalmGuard()
        // Normal finger writing: small contact moving steadily.
        assertFalse(guard.reject(InputSample(0.0, 0.0, InputKind.FINGER, timeMs = 100L, size = 0.04)))
        assertFalse(guard.reject(InputSample(8.0, 0.0, InputKind.FINGER, timeMs = 116L, size = 0.04)))

        // Resting hand: medium-large contact that barely moves.
        assertFalse(guard.reject(InputSample(10.0, 10.0, InputKind.FINGER, timeMs = 200L, size = 0.12)))
        assertTrue(guard.reject(InputSample(10.2, 10.0, InputKind.FINGER, timeMs = 260L, size = 0.12)))
        guard.reset()

        // Large fast swipe (edge scroll) is not a resting palm.
        assertFalse(guard.reject(InputSample(0.0, 0.0, InputKind.FINGER, timeMs = 0L, size = 0.0)))
        assertFalse(guard.reject(InputSample(60.0, 0.0, InputKind.FINGER, timeMs = 16L, size = 0.13)))
        guard.reset()

        // Stylus is never treated as a palm; huge finger right after stylus is.
        val stylus = PalmGuard()
        assertFalse(stylus.reject(InputSample(0.0, 0.0, InputKind.STYLUS, timeMs = 10L, size = 0.6), stylusSeenAtMs = 10L))
        assertTrue(stylus.reject(InputSample(0.0, 0.0, InputKind.FINGER, timeMs = 100L, size = 0.2), stylusSeenAtMs = 10L))
    }

    // ── Performance profile ────────────────────────────────────────────────

    @Test
    fun lowEndDevicesCutEffectsBeforeInk() {
        val low = qualityFor(ramMb = 3072, lowRamDevice = true, cpuCores = 8)
        assertEquals(DeviceTier.LOW, low.tier)
        assertFalse(low.animations)
        assertFalse(low.shadows)
        assertFalse(low.paperTexture)
        assertTrue(low.maxUndo <= 40)

        val lowByRam = qualityFor(ramMb = 2048, lowRamDevice = false, cpuCores = 8)
        assertEquals(DeviceTier.LOW, lowByRam.tier)
        assertEquals(DeviceTier.LOW, qualityFor(ramMb = 4096, lowRamDevice = false, cpuCores = 4).tier)

        val medium = qualityFor(ramMb = 4096, lowRamDevice = false, cpuCores = 8)
        assertEquals(DeviceTier.MEDIUM, medium.tier)
        assertTrue(medium.animations)

        val high = qualityFor(ramMb = 8192, lowRamDevice = false, cpuCores = 8, refreshHz = 120)
        assertEquals(DeviceTier.HIGH, high.tier)
        assertTrue(high.paperTexture)
        // Unknown RAM (0) must not be treated as a low-end device.
        assertEquals(DeviceTier.MEDIUM, qualityFor(ramMb = 0, lowRamDevice = false, cpuCores = 8).tier)
    }

    // ── Infinite canvas math ───────────────────────────────────────────────

    @Test
    fun viewportRoundTripZoomAndPan() {
        val vp = CanvasViewport(offsetX = 100.0, offsetY = 50.0, zoom = 2.0)
        val (wx, wy) = vp.screenToWorld(300.0, 250.0)
        assertEquals(100.0, wx, 1e-9)
        assertEquals(100.0, wy, 1e-9)
        val (sx, sy) = vp.worldToScreen(wx, wy)
        assertEquals(300.0, sx, 1e-9)
        assertEquals(250.0, sy, 1e-9)

        // Zooming around a pivot keeps the world point under the pivot fixed.
        val zoomed = vp.zoomAt(300.0, 250.0, factor = 2.0)
        assertEquals(4.0, zoomed.zoom, 1e-9)
        val (wx2, wy2) = zoomed.screenToWorld(300.0, 250.0)
        assertEquals(wx, wx2, 1e-9)
        assertEquals(wy, wy2, 1e-9)

        // Zoom is clamped.
        assertEquals(5.0, vp.zoomAt(0.0, 0.0, 100.0).zoom, 1e-9)
        assertEquals(0.25, vp.zoomAt(0.0, 0.0, 0.0001).zoom, 1e-9)

        val panned = vp.panBy(15.0, -10.0)
        assertEquals(115.0, panned.offsetX, 1e-9)
        assertEquals(40.0, panned.offsetY, 1e-9)
    }

    @Test
    fun viewportFitAndVisibleWorldAndTiles() {
        val fitted = CanvasViewport().fit(1240.0, 1754.0, 800.0, 1000.0)
        val (cx, cy) = fitted.screenToWorld(400.0, 500.0)
        assertEquals(620.0, cx, 1e-6)
        assertEquals(877.0, cy, 1e-6)

        val vp = CanvasViewport(offsetX = 0.0, offsetY = 0.0, zoom = 1.0)
        val visible = vp.visibleWorld(100.0, 80.0)
        assertEquals(100.0, visible.w, 1e-9)
        assertEquals(80.0, visible.h, 1e-9)

        val tiles = tileRangeFor(Bounds(10.0, 10.0, 1000.0, 500.0), 512.0)
        assertEquals(0, tiles.fromX)
        assertEquals(1, tiles.toX)
        assertEquals(0, tiles.fromY)
        assertEquals(0, tiles.toY)
        assertEquals(2, tiles.count)

        val near = InkStroke(id = "near", color = "#000", width = 2.0, points = listOf(Point(10.0, 10.0), Point(20.0, 20.0)))
        val far = InkStroke(id = "far", color = "#000", width = 2.0, points = listOf(Point(5000.0, 5000.0)))
        val visibleStrokesList = visibleStrokes(listOf(near, far), visible)
        assertEquals(listOf("near"), visibleStrokesList.map { it.id })
        // The stroke being drawn is always drawn, even if its bounds are not in the list yet.
        assertEquals(listOf("far"), visibleStrokes(listOf(near, far), visible, activeId = "far").filter { it.id == "far" }.map { it.id })
        assertTrue(strokeBounds(far).x > 4000.0)
    }

    // ── Command stack ──────────────────────────────────────────────────────

    @Test
    fun pageHistoryUndoesAndRedoesEveryPageEdit() {
        val history = PageHistory(limit = 3)
        val empty = Page(id = "p")
        val withStroke = empty.copy(strokes = listOf(InkStroke(id = "s", color = "#000", width = 2.0, points = listOf(Point(1.0, 1.0)))))
        val withText = withStroke.copy(texts = listOf(TextItem(id = "t", x = 10.0, y = 10.0, width = 200.0, text = "Hola", fontSize = 30.0, color = "#000")))
        val withImage = withText.copy(stickers = emptyList(), typed = "nota")

        history.record(empty)
        history.record(withStroke)
        history.record(withText)
        assertEquals(3, history.undoDepth)
        assertEquals(withText, history.undo(withImage))
        assertEquals(withStroke, history.undo(withText))
        assertEquals(empty, history.undo(withStroke))
        assertNull(history.undo(empty))
        assertTrue(history.canRedo)
        assertEquals(withStroke, history.redo(empty))
        assertEquals(withText, history.redo(withStroke))
        assertEquals(withImage, history.redo(withText))
        assertFalse(history.canRedo)

        // A new edit clears the redo branch; the stack is capped by the limit.
        history.record(withStroke)
        assertFalse(history.canRedo)
        repeat(5) { history.record(empty) }
        assertEquals(3, history.undoDepth)
    }

    @Test
    fun repositorySwitchesInfiniteCanvasAndReordersPages() {
        InMemoryStorage.value = null
        InMemoryStorage.failWrites = false
        var t = 1000L
        val repo = LibraryRepository(InMemoryStorage) { t += 10; t }
        val nb = repo.createNotebook("blank")
        val p2 = repo.addPage(nb.id)!!
        val p3 = repo.addPage(nb.id)!!
        assertTrue(repo.reorderPage(nb.id, 0, 2))
        assertEquals(listOf(p2.id, p3.id, nb.pageIds.first()), repo.library.notebooks[nb.id]!!.pageIds)
        assertFalse(repo.reorderPage(nb.id, 0, 9))

        // The Pizarra (whiteboard) template opens directly on the infinite canvas.
        val board = repo.createNotebook("whiteboard")
        assertTrue(board.infiniteCanvas)
        assertTrue(Templates.get("whiteboard").infinite)
        assertEquals("Pizarra", board.title)
        assertEquals("blank", Templates.get("no-existe").id)
        assertFalse(repo.createNotebook("blank").infiniteCanvas)

        val updated = repo.setInfiniteCanvas(nb.id, true)
        assertNotNull(updated)
        assertTrue(updated.infiniteCanvas)
        val reloaded = LibraryRepository(InMemoryStorage)
        assertTrue(reloaded.library.notebooks[nb.id]!!.infiniteCanvas)

        // A failed write (full disk) must not corrupt the copy already stored.
        val before = InMemoryStorage.value
        InMemoryStorage.failWrites = true
        assertFalse(InMemoryStorage.save("otra cosa"))
        assertEquals(before, InMemoryStorage.value)
        InMemoryStorage.failWrites = false
    }

    @Test
    fun repositoryCreatesTextDocumentsAndRespectsSelectedFolder() {
        InMemoryStorage.value = null
        InMemoryStorage.failWrites = false
        var t = 2000L
        val repo = LibraryRepository(InMemoryStorage) { t += 10; t }
        val folder = repo.createFolder("Biología")!!

        val doc = repo.createTextDocument(title = "Resumen", text = "La célula es la unidad básica.", folderId = folder.id)
        assertTrue(repo.isTextNotebook(doc))
        assertEquals(folder.id, doc.folderId)
        val docPage = repo.library.pages.getValue(doc.pageIds.first())
        assertEquals("text", docPage.kind)
        assertEquals(app.bestnotes.shared.model.PaperStyle.BLANK, docPage.paper)
        assertEquals("La célula es la unidad básica.", docPage.typed)
        assertEquals("Documento de texto", repo.createTextDocument().title)
        assertNull(repo.createTextDocument(title = "Suelto", folderId = "no-existe").folderId)

        val nb = repo.createNotebook("blank", folderId = folder.id)
        assertEquals(folder.id, nb.folderId)
        assertFalse(repo.isTextNotebook(nb))
        val board = repo.createNotebook("whiteboard", folderId = folder.id)
        assertTrue(board.infiniteCanvas)
        assertEquals(folder.id, board.folderId)
        val pdf = repo.importPdfNotebook("pdf-9", "Apuntes.pdf", 1024L, 2, folderId = folder.id)
        assertEquals(folder.id, pdf.folderId)
        assertFalse(repo.isTextNotebook(pdf))

        // Editing the body persists through the shared codec like iOS does.
        repo.updatePage(docPage.copy(typed = "Texto editado"))
        val reloaded = LibraryRepository(InMemoryStorage)
        assertEquals("Texto editado", reloaded.library.pages.getValue(doc.pageIds.first()).typed)
        assertTrue(reloaded.isTextNotebook(reloaded.library.notebooks.getValue(doc.id)))
    }

    // ── Open codec (backup / export data) ─────────────────────────────────

    @Test
    fun libraryCodecRoundTripKeepsInfiniteCanvasOrderAndStrokes() {
        InMemoryStorage.value = null
        InMemoryStorage.failWrites = false
        var t = 5000L
        val repo = LibraryRepository(InMemoryStorage) { t += 5; t }
        val nb = repo.createNotebook("blank")
        repo.addPage(nb.id)
        repo.setInfiniteCanvas(nb.id, true)
        val firstPage = repo.library.notebooks[nb.id]!!.pageIds.first()
        val original = repo.library.pages.getValue(firstPage)
        val vector = InkStroke(
            id = "v1", color = "#112233", width = 3.5, points = listOf(Point(1.5, 2.5, p = 0.7, tilt = 0.3, t = 1234L)),
        )
        repo.updatePage(original.copy(strokes = listOf(vector), typed = "resumen"))
        val json = LibraryCodec.encode(repo.library)
        assertTrue(json.contains("infiniteCanvas"))
        val decoded = LibraryCodec.decode(json)
        val dnb = decoded.notebooks.getValue(nb.id)
        assertTrue(dnb.infiniteCanvas)
        assertEquals(repo.library.notebooks.getValue(nb.id).pageIds, dnb.pageIds)
        val dpage = decoded.pages.getValue(firstPage)
        assertEquals("resumen", dpage.typed)
        assertEquals(1, dpage.strokes.size)
        val dp = dpage.strokes.first().points.first()
        // Vectors keep pressure, tilt, timestamp and coordinates exactly.
        assertEquals(1.5, dp.x, 1e-9)
        assertEquals(0.7, dp.p!!, 1e-9)
        assertEquals(0.3, dp.tilt!!, 1e-9)
        assertEquals(1234L, dp.t)
    }

    // ── Tile cache (raster cache planning, shared by Android and iOS) ──────

    @Test
    fun planTilesCoversViewportAndKeysFollowZoomAndBackground() {
        val vp = CanvasViewport(offsetX = 0.0, offsetY = 0.0, zoom = 1.0)
        val tiles = planTiles(vp, 800.0, 600.0, 512.0, "ruled|white|1240x1754", maxTiles = 24)
        assertTrue(tiles.isNotEmpty())
        // Every visible corner is covered by some planned tile.
        val visible = vp.visibleWorld(800.0, 600.0)
        for ((wx, wy) in listOf(visible.x to visible.y, (visible.x + visible.w) to (visible.y + visible.h))) {
            assertTrue(tiles.any { wx >= it.worldX && wx <= it.worldX + it.worldSize && wy >= it.worldY && wy <= it.worldY + it.worldSize })
        }
        // Same zoom bucket + same background: identical keys while panning (cache reuse).
        val panned = vp.panBy(120.0, 90.0)
        val again = planTiles(panned, 800.0, 600.0, 512.0, "ruled|white|1240x1754")
        assertTrue(again.all { it.key.zoomBucket == 0 && it.key.backgroundKey == "ruled|white|1240x1754" })
        assertEquals(0, zoomBucket(1.0))
        assertEquals(0, zoomBucket(1.2))
        assertEquals(1, zoomBucket(1.6))
        // Crossing a zoom bucket changes the key (invalidates the raster).
        val zoomed = CanvasViewport(0.0, 0.0, 2.0)
        val zoomTiles = planTiles(zoomed, 800.0, 600.0, 512.0, "ruled|white|1240x1754")
        assertTrue(zoomTiles.all { it.key.zoomBucket == 2 && it.scale == 2.0 })
        // Changing the template or PDF changes the key (invalidates the raster).
        val otherPaper = planTiles(vp, 800.0, 600.0, 512.0, "grid|ivory|1240x1754")
        assertTrue(otherPaper.all { it.key.backgroundKey == "grid|ivory|1240x1754" })
        assertTrue(tiles.first().key != zoomTiles.first().key)
        // The tile limit bounds the work done per frame.
        val limited = planTiles(CanvasViewport(0.0, 0.0, 0.25), 4000.0, 4000.0, 512.0, "bg", maxTiles = 6)
        assertEquals(6, limited.size)
        // Closest tile to the centre comes first.
        val centre = vp.screenToWorld(400.0, 300.0)
        val first = tiles.first()
        assertTrue(centre.first >= first.worldX - 1e-9 && centre.first <= first.worldX + first.worldSize + 1e-9)
        assertTrue(centre.second >= first.worldY - 1e-9 && centre.second <= first.worldY + first.worldSize + 1e-9)
    }

    @Test
    fun tileCacheIsLruAndTracksHitsMisses() {
        val cache = TileCache<String>(maxEntries = 2)
        val a = TileKey(0, 0, 0, "bg")
        val b = TileKey(1, 0, 0, "bg")
        val c = TileKey(0, 1, 0, "bg")
        assertNull(cache.get(a))
        assertEquals(1, cache.misses)
        cache.put(a, "A")
        cache.put(b, "B")
        // Touch A so B becomes the least recently used entry.
        assertEquals("A", cache.get(a))
        cache.put(c, "C")
        assertEquals(2, cache.size)
        assertNull(cache.get(b))
        assertEquals("A", cache.get(a))
        assertEquals("C", cache.get(c))
        assertEquals(3, cache.hits)
        cache.clear()
        assertEquals(0, cache.size)
        assertNull(cache.get(a))
    }

    // ── Export specs: PNG and open .bestnotes backup ──────────────────────

    @Test
    fun pngExportSpecAndBestNotesBackupRoundTrip() {
        val portrait = ExportFormat.pngSpec("Mis/notas: 2026", 2, landscape = false)
        assertEquals("Mis-notas- 2026-3.png", portrait.fileName.replace(" 2026", " 2026"))
        assertEquals(1240, portrait.width)
        assertEquals(1754, portrait.height)
        assertEquals("image/png", portrait.mime)
        val landscape = ExportFormat.pngSpec("Clase", 0, landscape = true)
        assertEquals("Clase-1.png", landscape.fileName)
        assertEquals(1754, landscape.width)
        assertEquals(1240, landscape.height)
        assertEquals("Cuaderno.pdf", ExportFormat.pdfSpec("").fileName)

        // .bestnotes open backup: library + PDF blobs survive a full round trip.
        InMemoryStorage.value = null
        InMemoryStorage.failWrites = false
        val repo = LibraryRepository(InMemoryStorage) { 42L }
        val nb = repo.createNotebook("blank")
        repo.setInfiniteCanvas(nb.id, true)
        val libraryJson = LibraryCodec.encode(repo.library)
        val backup = BackupFormat.encode(libraryJson, mapOf("pdf1" to "JVBERi0xLjQ="), exportedAt = 123456L)
        assertTrue(backup.contains("\"version\":1"))
        assertTrue(backup.contains("\"blobs\""))
        val decoded = BackupFormat.decode(backup)
        assertNotNull(decoded)
        assertTrue(decoded.first.notebooks.getValue(nb.id).infiniteCanvas)
        assertEquals("JVBERi0xLjQ=", decoded.second.getValue("pdf1"))
        // Corrupt or foreign files are rejected instead of crashing.
        assertNull(BackupFormat.decode("not json"))
        assertNull(BackupFormat.decode("{\"version\":99,\"exportedAt\":1,\"library\":{},\"blobs\":{}}"))
    }

    // ── Languages, RTL and accessibility ───────────────────────────────────

    @Test
    fun spanishAndEnglishTablesAreCompleteAndRtlIsReady() {
        val es = AppStrings.table("es")
        val en = AppStrings.table("en")
        assertEquals(AppStrings.allKeys(), en.keys.sorted())
        for (key in AppStrings.allKeys()) {
            assertTrue(es.getValue(key).isNotBlank(), "es:$key")
            assertTrue(en.getValue(key).isNotBlank(), "en:$key")
        }
        assertTrue(es.getValue("tool.pen") != en.getValue("tool.pen"))
        assertEquals("en", AppStrings.normalize("en-US"))
        assertEquals("es", AppStrings.normalize("fr"))
        assertEquals("es", AppStrings.normalize(""))
        // Legacy UI texts and runtime-built phrases are translated through the shared table.
        assertEquals("Settings", AppStrings.translate("Ajustes", "en"))
        assertEquals("Ajustes", AppStrings.translate("Ajustes", "es"))
        assertEquals("Delete page", AppStrings.translate("Eliminar página", "en"))
        assertEquals("Privacy policy", AppStrings.translate("Política de privacidad", "en"))
        assertEquals("Support", AppStrings.translate("Soporte", "en"))
        assertEquals("Privacy and support", AppStrings.translate("Privacidad y soporte", "en"))
        assertEquals("More", AppStrings.translate("Más", "en"))
        assertEquals("More tools", AppStrings.translate("Más herramientas", "en"))
        assertEquals("Pages", AppStrings.translate("Páginas", "en"))
        assertEquals("AI", AppStrings.translate("IA", "en"))
        assertEquals("Más", AppStrings.translate("Más", "es"))
        assertEquals("Whiteboard", AppStrings.translate("Pizarra", "en"))
        assertEquals("Infinite canvas for ideas and mind maps.", AppStrings.translate("Lienzo infinito para ideas y esquemas.", "en"))
        assertEquals("Rename folder", AppStrings.translate("Renombrar carpeta", "en"))
        assertEquals("Custom time", AppStrings.translate("Personalizar tiempo", "en"))
        assertEquals("Time's up!", AppStrings.translate("¡Tiempo!", "en"))
        assertEquals("Go", AppStrings.translate("Ir", "en"))
        assertEquals("Close Pomodoro", AppStrings.translate("Cerrar Pomodoro", "en"))
        assertEquals("Open floating", AppStrings.translate("Abrir en flotante", "en"))
        assertEquals("Clear", AppStrings.translate("Limpiar", "en"))
        assertEquals("The floating window stays open while you write.", AppStrings.translate("La ventana flotante sigue abierta mientras escribes.", "en"))
        assertEquals("Customize top bar", AppStrings.translate("Personalizar barra superior", "en"))
        assertEquals("Pick up to 5 shortcuts for the top bar. Use the arrows to sort them.", AppStrings.translate("Elige hasta 5 accesos para la barra de arriba. Usa las flechas para ordenar.", "en"))
        assertEquals("Move up", AppStrings.translate("Subir", "en"))
        assertEquals("Create notebook", AppStrings.translate("Crear cuaderno", "en"))
        assertEquals("Whiteboards", AppStrings.translate("Pizarras", "en"))
        assertEquals("Text document", AppStrings.translate("Documento de texto", "en"))
        assertEquals("Saved automatically", AppStrings.translate("Guardado automático", "en"))
        assertEquals("%lld words", AppStrings.translate("%lld palabras", "en"))
        assertEquals("Reset zoom", AppStrings.translate("Restablecer zoom", "en"))
        assertEquals("3 words", AppStrings.translateDynamic("3 palabras", "en"))
        assertEquals("1 word", AppStrings.translateDynamic("1 palabra", "en"))
        assertEquals("12 words", AppStrings.translateDynamic("12 palabras", "en"))
        assertEquals("Privacy policy", AppStrings.translateDynamic("Política de privacidad", "en"))
        assertEquals("Page 4", AppStrings.translateDynamic("Página 4", "en"))
        assertEquals("Page 2 of 9", AppStrings.translateDynamic("Página 2 de 9", "en"))
        assertEquals("3 notebooks", AppStrings.translateDynamic("3 cuadernos", "en"))
        assertEquals("1 notebook", AppStrings.translateDynamic("1 cuaderno", "en"))
        assertEquals("4 pages · 2", AppStrings.translateDynamic("4 páginas · 2", "en"))
        assertEquals("Page 2 · 1 match", AppStrings.translateDynamic("Página 2 · 1 coincidencia", "en"))
        assertEquals("PAGES (7)", AppStrings.translateDynamic("PÁGINAS (7)", "en"))
        assertEquals("Recording 2", AppStrings.translateDynamic("Grabación 2", "en"))
        assertEquals("● Recording 01:05", AppStrings.translateDynamic("● Grabando 01:05", "en"))
        assertEquals("Synced · 3 downloaded, 5 uploaded", AppStrings.translateDynamic("Sincronizado · 3 descargados, 5 enviados", "en"))
        assertEquals("Move \"Física\"", AppStrings.translateDynamic("Mover «Física»", "en"))
        assertEquals("texto sin traducir", AppStrings.translate("texto sin traducir", "en"))
        // Shared bridge helpers used by the iOS infinite canvas.
        val fit = SharedBridge.viewportFitJson(1240.0, 1754.0, 800.0, 1000.0)
        assertTrue(fit.contains("\"zoom\"") && fit.contains("\"offsetX\""), fit)
        val zoomedJson = SharedBridge.zoomAtJson(0.0, 0.0, 1.0, 400.0, 400.0, 2.0)
        assertTrue(zoomedJson.contains("\"zoom\":2.0"), zoomedJson)
        assertTrue(SharedBridge.visibleWorldJson(0.0, 0.0, 1.0, 100.0, 80.0).contains("\"w\":100.0"))
        val tilesJson = SharedBridge.planTilesJson(0.0, 0.0, 1.0, 800.0, 600.0, 512.0, "ruled|white", 4)
        assertTrue(tilesJson.startsWith("["), tilesJson)
        assertTrue(tilesJson.contains("\"id\":\"0:0:0:ruled|white\""), tilesJson)
        assertTrue(tilesJson.contains("\"bucket\":0") && tilesJson.contains("\"scale\":1.0"), tilesJson)
        // Zooming across a bucket or changing the background changes the cache id (invalidation).
        val zoomedTiles = SharedBridge.planTilesJson(0.0, 0.0, 2.0, 800.0, 600.0, 512.0, "ruled|white", 4)
        assertTrue(zoomedTiles.contains("\"bucket\":2") && zoomedTiles.contains(":2:ruled|white\""), zoomedTiles)
        val gridTiles = SharedBridge.planTilesJson(0.0, 0.0, 1.0, 800.0, 600.0, 512.0, "grid|ivory", 4)
        assertTrue(gridTiles.contains(":grid|ivory\""), gridTiles)
        assertTrue(!gridTiles.contains("ruled|white"), gridTiles)
        val strokesJson = "[{\"id\":\"near\",\"color\":\"#000\",\"width\":2,\"points\":[{\"x\":10,\"y\":10}]},{\"id\":\"far\",\"color\":\"#000\",\"width\":2,\"points\":[{\"x\":9000,\"y\":9000}]}]"
        val visibleIds = SharedBridge.visibleStrokeIdsJson(strokesJson, 0.0, 0.0, 100.0, 100.0)
        assertTrue(visibleIds.contains("near") && !visibleIds.contains("far"), visibleIds)

        val lowQuality = qualityFor(ramMb = 3072, lowRamDevice = true, cpuCores = 8)
        assertFalse(lowQuality.tileCache)
        assertTrue(qualityFor(ramMb = 4096, lowRamDevice = false, cpuCores = 8).tileCache)

        assertTrue(AppStrings.isRtl("ar"))
        assertTrue(AppStrings.isRtl("he-IL"))
        assertFalse(AppStrings.isRtl("es"))
        assertEquals("Start writing", AppStrings.t("onboarding.start", "en"))
        assertEquals("Empezar a escribir", AppStrings.t("onboarding.start", "es"))
        assertEquals("missing.key", AppStrings.t("missing.key", "en"))
    }

    @Test
    fun accessibilitySummaryDescribesTextAndImagesInBothLanguages() {
        val page = Page(
            id = "p",
            strokes = listOf(
                InkStroke(id = "a", color = "#000", width = 2.0, points = listOf(Point(1.0, 1.0))),
                InkStroke(id = "b", color = "#000", width = 2.0, points = listOf(Point(2.0, 2.0))),
            ),
            texts = listOf(TextItem(id = "t", x = 0.0, y = 0.0, width = 100.0, text = "La célula", fontSize = 20.0, color = "#000")),
        )
        val es = pageAccessibilitySummary(page, "es")
        assertTrue(es.contains("2 trazos"), es)
        assertTrue(es.contains("1 textos"), es)
        assertTrue(es.contains("La célula"), es)
        val en = pageAccessibilitySummary(page, "en")
        assertTrue(en.contains("2 strokes"), en)
        assertTrue(en.contains("La célula"), en)
        assertEquals("Página vacía", pageAccessibilitySummary(Page(id = "v"), "es"))
        assertEquals("Empty page", pageAccessibilitySummary(Page(id = "v"), "en"))

        // The bridge used by iOS returns the same summary and the string table as JSON.
        val pageJson = """{"id":"p","texts":[{"id":"t","x":0,"y":0,"width":100,"text":"Hola","fontSize":20,"color":"#000"}],"stickers":[{"id":"s","x":0,"y":0,"emoji":"★","size":20}]}"""
        assertTrue(SharedBridge.pageAccessibilitySummary(pageJson, "en").contains("1 texts"))
        assertTrue(SharedBridge.pageAccessibilitySummary(pageJson, "en").contains("Hola"))
        val strings = SharedBridge.stringsJson("en")
        assertTrue(strings.contains("\"onboarding.start\""), strings)
        assertTrue(SharedBridge.pageAccessibilitySummary("no-json", "es").isEmpty())
    }

    @Test
    fun pomodoroCustomTimeAndClock() {
        assertEquals(25, Pomodoro.DEFAULT_MINUTES)
        assertEquals(5, Pomodoro.MIN_MINUTES)
        assertEquals(180, Pomodoro.MAX_MINUTES)
        assertEquals(5, Pomodoro.clampMinutes(1))
        assertEquals(180, Pomodoro.clampMinutes(999))
        assertEquals(35, Pomodoro.clampMinutes(35))
        assertEquals(20, Pomodoro.step(25, -5))
        assertEquals(5, Pomodoro.step(5, -5))
        assertEquals(180, Pomodoro.step(180, 5))
        assertEquals("00:00", Pomodoro.formatClock(0))
        assertEquals("00:00", Pomodoro.formatClock(-4))
        assertEquals("00:05", Pomodoro.formatClock(5))
        assertEquals("24:59", Pomodoro.formatClock(1499))
        assertEquals("100:00", Pomodoro.formatClock(6000))
        assertEquals(0.5f, Pomodoro.remainingFraction(750, 25))
        assertEquals(0f, Pomodoro.remainingFraction(-10, 25))
        assertEquals(1f, Pomodoro.remainingFraction(99999, 25))
        assertTrue(Pomodoro.presets.contains(25))
    }
}
