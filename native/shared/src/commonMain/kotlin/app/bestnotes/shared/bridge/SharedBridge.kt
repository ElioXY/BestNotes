package app.bestnotes.shared.bridge

import app.bestnotes.shared.data.BestNotesJson
import app.bestnotes.shared.data.LibraryCodec
import app.bestnotes.shared.a11y.pageAccessibilitySummary as summaryForPage
import app.bestnotes.shared.canvas.CanvasViewport
import app.bestnotes.shared.canvas.planTiles
import app.bestnotes.shared.canvas.visibleStrokes
import app.bestnotes.shared.data.ExportFormat
import app.bestnotes.shared.data.LibraryMerge
import app.bestnotes.shared.i18n.AppStrings
import app.bestnotes.shared.ink.Bounds
import app.bestnotes.shared.ink.catmullRomSegments
import app.bestnotes.shared.ink.recognizeShape
import app.bestnotes.shared.model.InkStroke
import app.bestnotes.shared.model.Page
import app.bestnotes.shared.model.Point
import app.bestnotes.shared.model.newId
import kotlinx.serialization.Serializable
import kotlinx.serialization.encodeToString

/** Result returned to Swift: merged library JSON plus number of pulled rows. */
class MergeOutcome(val json: String, val pulled: Int)

@Serializable
private data class ShapePointJson(val x: Double, val y: Double)

@Serializable
private data class ShapeJson(val kind: String, val points: List<ShapePointJson>)

@Serializable
private data class SmoothSegmentJson(
    val x0: Double,
    val y0: Double,
    val c1x: Double,
    val c1y: Double,
    val c2x: Double,
    val c2y: Double,
    val x1: Double,
    val y1: Double,
)

/**
 * Entry point for the iOS app. It lets Swift use the shared Kotlin module for IDs,
 * library merge and shape recognition with simple string/primitive parameters.
 */
object SharedBridge {
    fun generateId(): String = newId()

    fun mergeLibraries(localJson: String, remoteJson: String): MergeOutcome {
        val local = LibraryCodec.decode(localJson)
        val remote = LibraryCodec.decode(remoteJson)
        val merged = LibraryMerge.merge(local, remote)
        return MergeOutcome(LibraryCodec.encode(merged.library), merged.pulled)
    }

    fun recognizeShapeJson(pointsJson: String): String? {
        val points = runCatching { BestNotesJson.decodeFromString<List<Point>>(pointsJson) }.getOrNull() ?: return null
        val shape = recognizeShape(points) ?: return null
        return BestNotesJson.encodeToString(
            ShapeJson(shape.kind, shape.points.map { ShapePointJson(it.x, it.y) }),
        )
    }

    /**
     * Smooth path for Swift: takes the vector points as JSON and returns the cubic Bézier
     * spans produced by [catmullRomSegments] (passes through every original point).
     */
    fun smoothPathJson(pointsJson: String): String {
        val points = runCatching { BestNotesJson.decodeFromString<List<Point>>(pointsJson) }.getOrNull()
            ?: return "[]"
        val segments = catmullRomSegments(points).map { seg ->
            SmoothSegmentJson(
                x0 = seg.start.x,
                y0 = seg.start.y,
                c1x = seg.control1.x,
                c1y = seg.control1.y,
                c2x = seg.control2.x,
                c2y = seg.control2.y,
                x1 = seg.end.x,
                y1 = seg.end.y,
            )
        }
        return BestNotesJson.encodeToString(segments)
    }

    /** Localized string table for Swift: returns a JSON object with key → text. */
    fun stringsJson(language: String): String = BestNotesJson.encodeToString(AppStrings.table(language))

    /** Localized text alternative describing a page for VoiceOver. */
    fun pageAccessibilitySummary(pageJson: String, language: String): String {
        val page = runCatching { BestNotesJson.decodeFromString<Page>(pageJson) }.getOrNull() ?: return ""
        return summaryForPage(page, language)
    }

    // ── Infinite canvas math for Swift (shared with Android) ───────────────

    private fun viewportJson(vp: CanvasViewport): String =
        "{\"offsetX\":${vp.offsetX},\"offsetY\":${vp.offsetY},\"zoom\":${vp.zoom}}"

    fun viewportFitJson(worldW: Double, worldH: Double, screenW: Double, screenH: Double): String =
        viewportJson(CanvasViewport().fit(worldW, worldH, screenW, screenH))

    fun zoomAtJson(offsetX: Double, offsetY: Double, zoom: Double, pivotX: Double, pivotY: Double, factor: Double): String =
        viewportJson(CanvasViewport(offsetX, offsetY, zoom).zoomAt(pivotX, pivotY, factor))

    /** Visible world rectangle for the current viewport as {"x","y","w","h"}. */
    fun visibleWorldJson(
        offsetX: Double,
        offsetY: Double,
        zoom: Double,
        screenW: Double,
        screenH: Double,
        padWorld: Double = 0.0,
    ): String {
        val b = CanvasViewport(offsetX, offsetY, zoom).visibleWorld(screenW, screenH, padWorld)
        return "{\"x\":${b.x},\"y\":${b.y},\"w\":${b.w},\"h\":${b.h}}"
    }

    /**
     * World tiles covering the screen, sorted by distance to the centre. Each entry carries the
     * tile rectangle (x, y, size), the zoom-bucket raster scale, the zoom bucket and a stable
     * cache [id] (x:y:bucket:background) that changes when zooming across a bucket or when the
     * paper/PDF background changes.
     */
    fun planTilesJson(
        offsetX: Double,
        offsetY: Double,
        zoom: Double,
        screenW: Double,
        screenH: Double,
        tileSize: Double,
        backgroundKey: String,
        maxTiles: Int,
    ): String {
        val tiles = planTiles(CanvasViewport(offsetX, offsetY, zoom), screenW, screenH, tileSize, backgroundKey, maxTiles)
        return tiles.joinToString(prefix = "[", postfix = "]") { t ->
            val id = "${t.key.x}:${t.key.y}:${t.key.zoomBucket}:${jsonEscape(backgroundKey)}"
            "{\"x\":${t.worldX},\"y\":${t.worldY},\"size\":${t.worldSize},\"scale\":${t.scale},\"bucket\":${t.key.zoomBucket},\"id\":\"$id\"}"
        }
    }

    private fun jsonEscape(text: String): String =
        text.replace("\\", "\\\\").replace("\"", "\\\"")

    /** PNG export file name and pixel size (shared ExportFormat rules) for the iOS exporter. */
    fun pngExportSpecJson(title: String, pageIndex: Int, landscape: Boolean): String {
        val spec = ExportFormat.pngSpec(title, pageIndex, landscape)
        return "{\"fileName\":\"${jsonEscape(spec.fileName)}\",\"width\":${spec.width},\"height\":${spec.height},\"mime\":\"${spec.mime}\"}"
    }

    /** IDs of the strokes whose bounds touch the world rectangle; used for iOS canvas culling. */
    fun visibleStrokeIdsJson(strokesJson: String, rectX: Double, rectY: Double, rectW: Double, rectH: Double): String {
        val strokes = runCatching { BestNotesJson.decodeFromString<List<InkStroke>>(strokesJson) }.getOrNull() ?: return "[]"
        val ids = visibleStrokes(strokes, Bounds(rectX, rectY, rectW, rectH)).map { it.id }
        return BestNotesJson.encodeToString(ids)
    }
}
