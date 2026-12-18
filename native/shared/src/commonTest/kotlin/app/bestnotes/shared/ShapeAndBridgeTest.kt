package app.bestnotes.shared

import app.bestnotes.shared.bridge.SharedBridge
import app.bestnotes.shared.data.InMemoryStorage
import app.bestnotes.shared.data.LibraryCodec
import app.bestnotes.shared.data.LibraryRepository
import app.bestnotes.shared.ink.recognizeShape
import app.bestnotes.shared.model.InkStroke
import app.bestnotes.shared.model.Library
import app.bestnotes.shared.model.Page
import app.bestnotes.shared.model.Point
import app.bestnotes.shared.model.Tombstones
import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.hypot
import kotlin.math.sin
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNotNull
import kotlin.test.assertNull
import kotlin.test.assertTrue

class ShapeAndBridgeTest {
    private val tau = PI * 2

    private fun roughSquare(cx: Double, cy: Double, side: Double): List<Point> {
        val h = side / 2
        val corners = listOf(
            Point(cx - h, cy - h),
            Point(cx + h, cy - h),
            Point(cx + h, cy + h),
            Point(cx - h, cy + h + 4),
            Point(cx - h + 2, cy - h + 2),
        )
        val pts = mutableListOf<Point>()
        for (c in 0 until corners.size - 1) {
            val a = corners[c]
            val b = corners[c + 1]
            for (i in 0 until 10) {
                val t = i / 10.0
                pts.add(Point(a.x + (b.x - a.x) * t + if (i % 3 == 0) 1.8 else 0.0, a.y + (b.y - a.y) * t - if (i % 4 == 0) 1.5 else 0.0))
            }
        }
        pts.add(Point(corners[0].x + 2, corners[0].y + 2))
        return pts
    }

    private fun circle(cx: Double, cy: Double, r: Double, rx: Double = r, ry: Double = r): List<Point> =
        (0..44).map { i ->
            val a = -PI / 2 + (tau * i) / 44
            Point(cx + cos(a) * rx, cy + sin(a) * ry)
        }

    private fun sampleRing(vertices: List<Point>, count: Int = 90, start: Double = 0.1, gap: Double = 0.02, jitter: Double = 2.5): List<Point> {
        val lens = vertices.indices.map { i ->
            val a = vertices[i]
            val b = vertices[(i + 1) % vertices.size]
            hypot(b.x - a.x, b.y - a.y)
        }
        val total = lens.sum()
        val pts = mutableListOf<Point>()
        for (i in 0 until count) {
            var l = start * total + ((1 - gap) * total * i) / (count - 1)
            l %= total
            var acc = 0.0
            var seg = 0
            while (seg < lens.size - 1 && acc + lens[seg] < l) {
                acc += lens[seg]
                seg++
            }
            val t = if (lens[seg] > 0) (l - acc) / lens[seg] else 0.0
            val a = vertices[seg]
            val b = vertices[(seg + 1) % vertices.size]
            pts.add(
                Point(
                    a.x + (b.x - a.x) * t + sin(i * 1.7 + seg) * jitter + sin(i * 0.57) * jitter * 0.4,
                    a.y + (b.y - a.y) * t + cos(i * 1.3 + seg) * jitter + cos(i * 0.71) * jitter * 0.4,
                ),
            )
        }
        return pts
    }

    private fun regular(n: Int, r: Double, cx: Double = 300.0, cy: Double = 300.0, angleDeg: Double = -90.0): List<Point> =
        (0 until n).map { i ->
            val a = angleDeg * PI / 180 + tau * i / n
            Point(cx + cos(a) * r, cy + sin(a) * r)
        }

    @Test
    fun recognizesSquareCircleEllipseTriangleAndStar() {
        val square = recognizeShape(roughSquare(400.0, 400.0, 200.0))
        assertNotNull(square)
        assertEquals("square", square.kind)
        assertEquals(5, square.points.size)
        val xs = square.points.map { it.x }
        val ys = square.points.map { it.y }
        assertEquals(xs.max() - xs.min(), ys.max() - ys.min(), 0.001)

        val circleShape = recognizeShape(circle(500.0, 500.0, 130.0))
        assertEquals("circle", circleShape?.kind)

        assertEquals("ellipse", recognizeShape(circle(500.0, 420.0, 180.0, 180.0, 95.0))?.kind)
        assertEquals("triangle", recognizeShape(sampleRing(regular(3, 120.0), 110, 0.41, 0.04, 3.5))?.kind)

        val starVerts = (0 until 10).map { i ->
            val a = -PI / 2 + PI * i / 5
            val r = if (i % 2 == 0) 130.0 else 55.0
            Point(300 + cos(a) * r, 300 + sin(a) * r)
        }
        val star = recognizeShape(sampleRing(starVerts, 110, 0.02, 0.02, 2.5))
        assertEquals("star", star?.kind)
        assertEquals(11, star?.points?.size)
    }

    @Test
    fun recognizesLineAndRejectsScribbles() {
        val horizontal = (0 until 20).map { i -> Point(100 + i * 15.0, 200 + (i % 2) * 2.0) }
        val line = recognizeShape(horizontal)
        assertEquals("line", line?.kind)
        assertEquals(2, line?.points?.size)

        val shortLine = (0 until 10).map { i -> Point(100 + i * 4.0, 100 + i * 1.0) }
        assertNull(recognizeShape(shortLine))

        val wavy = (0 until 30).map { i -> Point(100 + i * 10.0, 200 + sin(i * 0.8) * 14.0) }
        assertNull(recognizeShape(wavy))
    }

    @Test
    fun sharedBridgeRecognizesShapeFromJson() {
        val json = roughSquare(400.0, 400.0, 200.0).joinToString(",", "[", "]") { """{"x":${it.x},"y":${it.y}}""" }
        val result = SharedBridge.recognizeShapeJson(json)
        assertNotNull(result)
        assertTrue(result.contains("\"kind\":\"square\""))
    }

    @Test
    fun bridgeMergesLibrariesAndKeepsNewFields() {
        val payload = """{"notebooks":{"nb":{"id":"nb","title":"Local","updatedAt":100}},"pages":{"p":{"id":"p","pencilData":"abc","pencilWidth":390,"pencilHeight":600,"strokes":[{"id":"s","color":"#000","width":2,"points":[{"x":1,"y":2}],"source":"ios"}],"updatedAt":100}}}"""
        val remotePayload = """{"notebooks":{"nb":{"id":"nb","title":"Remoto","updatedAt":200}},"pages":{},"deleted":{"notebooks":{}}}"""
        val outcome = SharedBridge.mergeLibraries(payload, remotePayload)
        assertEquals(1, outcome.pulled)
        val merged = LibraryCodec.decode(outcome.json)
        assertEquals("Remoto", merged.notebooks["nb"]?.title)
        assertEquals(390.0, merged.pages["p"]?.pencilWidth)
        assertEquals("ios", merged.pages["p"]?.strokes?.first()?.source)

        val freshId = SharedBridge.generateId()
        assertTrue(freshId.length == 36 && freshId.count { it == '-' } == 4)
    }

    @Test
    fun foldersGroupMoveAndDeleteNotebooks() {
        InMemoryStorage.value = null
        var t = 1000L
        val repo = LibraryRepository(InMemoryStorage) {
            t += 100
            t
        }
        val nb = repo.createNotebook("blank")
        val folder = repo.createFolder("Biología")!!
        repo.moveNotebookToFolder(nb.id, folder.id)
        assertEquals(folder.id, repo.library.notebooks[nb.id]?.folderId)
        repo.renameFolder(folder.id, "Biología 2")
        assertEquals("Biología 2", repo.library.folders[folder.id]?.name)
        repo.deleteFolder(folder.id)
        assertNull(repo.library.notebooks[nb.id]?.folderId)
        assertTrue(repo.library.deleted.folders.containsKey(folder.id))

        val merged = LibraryCodec.decode(LibraryCodec.encode(repo.library))
        assertEquals(1, merged.notebooks.size)
    }

    @Test
    fun inkStrokeDefaultsRemainCompatible() {
        val stroke = InkStroke(id = "a", color = "#000", width = 2.0, source = "ios")
        val page = Page(id = "p", strokes = listOf(stroke), pencilWidth = 100.0, pencilHeight = 200.0)
        val decoded = LibraryCodec.decode(LibraryCodec.encode(Library(pages = mapOf("p" to page), deleted = Tombstones())))
        assertEquals("ios", decoded.pages["p"]?.strokes?.first()?.source)
        assertEquals(200.0, decoded.pages["p"]?.pencilHeight)
    }
}
