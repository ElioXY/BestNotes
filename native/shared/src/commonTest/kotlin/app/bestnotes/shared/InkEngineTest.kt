package app.bestnotes.shared

import app.bestnotes.shared.bridge.SharedBridge
import app.bestnotes.shared.data.LibraryCodec
import app.bestnotes.shared.ink.InputKind
import app.bestnotes.shared.ink.InputSample
import app.bestnotes.shared.ink.InkStrokeBuilder
import app.bestnotes.shared.ink.PalmThresholds
import app.bestnotes.shared.ink.QUARTER_TURN
import app.bestnotes.shared.ink.catmullRomSegments
import app.bestnotes.shared.ink.eraseStrokesBySegment
import app.bestnotes.shared.ink.isPalmTouch
import app.bestnotes.shared.ink.pointOnCubic
import app.bestnotes.shared.ink.rotateStrokes
import app.bestnotes.shared.ink.scaleStrokes
import app.bestnotes.shared.ink.syntheticFingerPressure
import app.bestnotes.shared.ink.translateStrokes
import app.bestnotes.shared.model.InkStroke
import app.bestnotes.shared.model.Library
import app.bestnotes.shared.model.Page
import app.bestnotes.shared.model.Point
import kotlin.math.PI
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertNotNull
import kotlin.test.assertSame
import kotlin.test.assertTrue

class InkEngineTest {
    private fun stroke(id: String = "s", points: List<Point>, width: Double = 4.0) =
        InkStroke(id = id, color = "#241C14", width = width, points = points)

    // ── Smoothing ──────────────────────────────────────────────────────────

    @Test
    fun catmullRomKeepsEveryOriginalPoint() {
        val points = listOf(
            Point(0.0, 0.0, 0.5, null, 10L),
            Point(10.0, 20.0, 0.6, null, 20L),
            Point(30.0, 10.0, 0.7, null, 30L),
            Point(45.0, 40.0, 0.8, null, 40L),
        )
        val segments = catmullRomSegments(points)
        assertEquals(points.size - 1, segments.size)
        assertEquals(points.first(), segments.first().start)
        for (i in segments.indices) {
            assertEquals(points[i + 1], segments[i].end)
            if (i > 0) assertEquals(segments[i - 1].end, segments[i].start)
            // The curve really passes through the stored sample at both ends.
            val start = pointOnCubic(segments[i], 0.0)
            val end = pointOnCubic(segments[i], 1.0)
            assertEquals(segments[i].start.x, start.x, 1e-9)
            assertEquals(segments[i].start.y, start.y, 1e-9)
            assertEquals(segments[i].end.x, end.x, 1e-9)
            assertEquals(segments[i].end.y, end.y, 1e-9)
        }
    }

    @Test
    fun catmullRomHandlesShortStrokesAndDuplicates() {
        assertTrue(catmullRomSegments(emptyList()).isEmpty())
        assertTrue(catmullRomSegments(listOf(Point(1.0, 1.0))).isEmpty())

        val line = catmullRomSegments(listOf(Point(0.0, 0.0), Point(30.0, 0.0)))
        assertEquals(1, line.size)
        assertEquals(10.0, line[0].control1.x, 1e-9)
        assertEquals(20.0, line[0].control2.x, 1e-9)

        val withDuplicate = listOf(Point(10.0, 10.0), Point(10.0, 10.0), Point(20.0, 10.0), Point(30.0, 10.0))
        val segments = catmullRomSegments(withDuplicate)
        assertEquals(3, segments.size)
        for (seg in segments) {
            for (v in listOf(seg.control1.x, seg.control1.y, seg.control2.x, seg.control2.y)) {
                assertTrue(v.isFinite(), "control point must stay finite")
            }
        }
    }

    @Test
    fun sharedBridgeSmoothsPathForSwift() {
        val json = """[{"x":0,"y":0},{"x":10,"y":5},{"x":20,"y":0}]"""
        val out = SharedBridge.smoothPathJson(json)
        assertTrue(out.startsWith("[{"), out)
        assertEquals(2, Regex("\"x0\"").findAll(out).count())
        assertTrue(out.contains("\"c1x\"") && out.contains("\"c2y\""))
        assertEquals("[]", SharedBridge.smoothPathJson("no es json"))
        assertEquals("[]", SharedBridge.smoothPathJson("[]"))
    }

    // ── Finger / stylus input ──────────────────────────────────────────────

    @Test
    fun fingerStrokeIsBuiltWithSyntheticPressureAndTimestamps() {
        val slow = InkStrokeBuilder(id = "slow", color = "#000", width = 2.4)
        slow.add(InputSample(0.0, 0.0, InputKind.FINGER, timeMs = 1000L))
        slow.add(InputSample(2.0, 0.0, InputKind.FINGER, timeMs = 1016L))
        slow.add(InputSample(4.0, 0.0, InputKind.FINGER, timeMs = 1032L))
        val slowStroke = slow.build()
        assertEquals(3, slowStroke.points.size)
        assertEquals(1016L, slowStroke.points[1].t)
        assertEquals(null, slowStroke.points[1].tilt, "finger samples have no tilt")
        assertEquals(0.62, slowStroke.points[1].p!!, 1e-9, "slow finger presses more")

        val fast = InkStrokeBuilder(id = "fast", color = "#000", width = 2.4)
        fast.add(InputSample(0.0, 0.0, InputKind.FINGER, timeMs = 1000L))
        fast.add(InputSample(40.0, 0.0, InputKind.FINGER, timeMs = 1010L))
        val fastStroke = fast.build()
        assertEquals(2, fastStroke.points.size)
        assertEquals(0.45, fastStroke.points[1].p!!, 1e-9, "fast finger drags lighter")
        assertTrue(fastStroke.points[1].p!! < slowStroke.points[1].p!!)
        assertTrue(syntheticFingerPressure(Double.NaN) in 0.45..0.62)
        assertTrue(syntheticFingerPressure(1e9) in 0.45..0.62)
    }

    @Test
    fun stylusStrokeKeepsPressureTiltAndDropsNoisySamples() {
        val builder = InkStrokeBuilder(id = "stylus", color = "#000", width = 3.0, tool = "pen")
        assertTrue(builder.add(InputSample(0.0, 0.0, InputKind.STYLUS, pressure = 0.15, tilt = 0.4, timeMs = 5L)))
        assertFalse(builder.add(InputSample(0.2, 0.0, InputKind.STYLUS, pressure = 0.9, tilt = 0.9, timeMs = 8L)))
        assertTrue(builder.add(InputSample(20.0, 0.0, InputKind.STYLUS, pressure = 0.9, tilt = 3.0, timeMs = 20L)))
        val stroke = builder.build()
        assertEquals(2, stroke.points.size)
        assertEquals(0.15, stroke.points[0].p!!, 1e-9)
        assertEquals(0.4, stroke.points[0].tilt!!, 1e-9)
        assertEquals(5L, stroke.points[0].t)
        assertEquals(0.9, stroke.points[1].p!!, 1e-9)
        assertEquals(PI / 2.0, stroke.points[1].tilt!!, 1e-9, "tilt is clamped to π/2")
        assertEquals("pen", stroke.tool)
        assertFalse(builder.add(InputSample(30.0, 0.0, InputKind.ERASER, pressure = 0.5, timeMs = 30L)))
        assertEquals(2, builder.size)
    }

    @Test
    fun palmHeuristicBlocksOnlyLargeOrSecondContacts() {
        val tinyFinger = InputSample(10.0, 10.0, InputKind.FINGER, timeMs = 2000L, size = 0.03)
        val palm = InputSample(10.0, 10.0, InputKind.FINGER, timeMs = 2000L, size = 0.25)
        val mediumFinger = InputSample(10.0, 10.0, InputKind.FINGER, timeMs = 2000L, size = 0.08)
        val stylus = InputSample(10.0, 10.0, InputKind.STYLUS, timeMs = 2000L, size = 0.6)

        assertFalse(isPalmTouch(tinyFinger))
        assertTrue(isPalmTouch(palm))
        assertFalse(isPalmTouch(stylus))
        assertTrue(isPalmTouch(mediumFinger, stylusSeenAtMs = 1000L, thresholds = PalmThresholds()))
        assertFalse(isPalmTouch(tinyFinger, stylusSeenAtMs = 1000L))
        assertFalse(isPalmTouch(mediumFinger, stylusSeenAtMs = 1L), "stylus memory expires")
        assertTrue(isPalmTouch(tinyFinger, strokeInProgress = true), "second pointer while writing")
    }

    // ── Vector pixel eraser ────────────────────────────────────────────────

    @Test
    fun pixelEraserSplitsStrokesAndKeepsUntouchedPoints() {
        val points = (0..9).map { i -> Point(i * 10.0, 100.0, 0.5 + i * 0.01, null, 1000L + i * 8L) }
        val base = stroke("base", points)
        val other = stroke("other", listOf(Point(0.0, 300.0), Point(100.0, 300.0)))
        var counter = 0
        val out = eraseStrokesBySegment(listOf(base, other), Point(40.0, 100.0), Point(50.0, 100.0), 6.0) {
            counter++
            "split-$counter"
        }
        assertEquals(3, out.size)
        assertEquals("base", out[0].id)
        assertEquals(listOf(0.0, 10.0, 20.0, 30.0), out[0].points.map { it.x })
        assertEquals(4.0, out[0].width)
        assertEquals(points[1], out[0].points[1], "pressure and timestamp stay intact")
        assertEquals("split-1", out[1].id)
        assertEquals(listOf(60.0, 70.0, 80.0, 90.0), out[1].points.map { it.x })
        assertEquals(other, out[2])
    }

    @Test
    fun pixelEraserRemovesDotsAndWholeStrokes() {
        val dot = stroke("dot", listOf(Point(10.0, 10.0)))
        val line = stroke("line", (0..5).map { Point(it * 10.0, 50.0) })
        val dotsOut = eraseStrokesBySegment(listOf(dot), Point(12.0, 10.0), Point(12.0, 10.0), 5.0) { "x" }
        assertTrue(dotsOut.isEmpty())

        val all = eraseStrokesBySegment(listOf(line), Point(25.0, 50.0), Point(25.0, 50.0), 200.0) { "x" }
        assertTrue(all.isEmpty())

        val untouched = listOf(line)
        val same = eraseStrokesBySegment(untouched, Point(500.0, 500.0), Point(510.0, 500.0), 6.0) { "x" }
        assertSame(untouched, same)
    }

    // ── Selection transform ────────────────────────────────────────────────

    @Test
    fun selectionMovesScalesAndRotates() {
        val points = listOf(Point(0.0, 0.0, 0.5, 0.2, 7L), Point(10.0, 0.0, 0.7, 0.3, 15L))
        val selected = stroke("sel", points, width = 2.0)
        val background = stroke("bg", listOf(Point(1.0, 1.0)))
        val strokes = listOf(selected, background)

        val moved = translateStrokes(strokes, setOf("sel"), 5.0, -3.0)
        assertEquals(5.0, moved[0].points[0].x, 1e-9)
        assertEquals(-3.0, moved[0].points[0].y, 1e-9)
        assertEquals(2.0, moved[0].width, 1e-9)
        assertEquals(0.5, moved[0].points[0].p!!, 1e-9)
        assertEquals(7L, moved[0].points[0].t)
        assertSame(background, moved[1])

        val scaled = scaleStrokes(strokes, setOf("sel"), 2.0, 0.0, 0.0)
        assertEquals(20.0, scaled[0].points[1].x, 1e-9)
        assertEquals(4.0, scaled[0].width, 1e-9)

        val rotated = rotateStrokes(strokes, setOf("sel"), QUARTER_TURN, 0.0, 0.0)
        assertEquals(0.0, rotated[0].points[1].x, 1e-9)
        assertEquals(10.0, rotated[0].points[1].y, 1e-9)
        assertEquals(2.0, rotated[0].width, 1e-9, "rotation keeps the width")
        assertEquals(0.3, rotated[0].points[1].tilt!!, 1e-9)
    }

    // ── Persistence of the new optional fields ─────────────────────────────

    @Test
    fun tiltAndTimestampAreOptionalAndBackwardCompatible() {
        val page = Page(
            id = "p",
            strokes = listOf(
                stroke("s", listOf(Point(1.0, 2.0, 0.5, tilt = 0.3, t = 1234L), Point(5.0, 6.0))),
            ),
        )
        val encoded = LibraryCodec.encode(Library(pages = mapOf("p" to page)))
        assertTrue(encoded.contains("\"tilt\":0.3"), encoded)
        assertTrue(encoded.contains("\"t\":1234"), encoded)
        val decoded = LibraryCodec.decode(encoded).pages.getValue("p").strokes.single().points
        assertEquals(0.3, decoded[0].tilt!!, 1e-9)
        assertEquals(1234L, decoded[0].t)
        assertEquals(null, decoded[1].tilt)
        assertEquals(null, decoded[1].t)

        val oldJson = """{"pages":{"p":{"id":"p","strokes":[{"id":"s","color":"#000","width":2,"points":[{"x":1,"y":2}]}]}}}"""
        val old = LibraryCodec.decode(oldJson).pages.getValue("p").strokes.single().points.single()
        assertEquals(1.0, old.x)
        assertEquals(null, old.p)
        assertEquals(null, old.tilt)
        assertEquals(null, old.t)
        val reencoded = LibraryCodec.encode(LibraryCodec.decode(oldJson))
        assertFalse(reencoded.contains("\"tilt\""), reencoded)
        assertFalse(reencoded.contains("\"t\":"), reencoded)
    }

    @Test
    fun smoothingWorksForFingerStrokeBuiltByEngine() {
        val builder = InkStrokeBuilder(id = "f", color = "#000", width = 2.4)
        builder.add(InputSample(0.0, 0.0, InputKind.FINGER, timeMs = 10L))
        builder.add(InputSample(4.0, 1.0, InputKind.FINGER, timeMs = 30L))
        builder.add(InputSample(8.0, 0.0, InputKind.FINGER, timeMs = 50L))
        builder.add(InputSample(12.0, -1.0, InputKind.FINGER, timeMs = 70L))
        val stroke = builder.build()
        val segments = catmullRomSegments(stroke.points)
        assertEquals(3, segments.size)
        assertEquals(stroke.points[2], segments[1].end)
        assertNotNull(segments.first().control1)
        assertTrue(stroke.points.all { it.p != null && it.p!! in 0.45..0.62 })
    }
}
