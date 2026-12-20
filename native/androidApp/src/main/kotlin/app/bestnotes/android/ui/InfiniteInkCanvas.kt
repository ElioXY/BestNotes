package app.bestnotes.android.ui

import android.graphics.Bitmap
import android.graphics.Canvas as AndroidCanvas
import android.graphics.Paint as AndroidPaint
import android.graphics.RectF
import android.view.MotionEvent
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.asAndroidBitmap
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.graphics.drawscope.withTransform
import androidx.compose.ui.input.pointer.pointerInteropFilter
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.IntSize
import app.bestnotes.android.MediaUtils
import app.bestnotes.shared.canvas.CanvasViewport
import app.bestnotes.shared.canvas.TileCache
import app.bestnotes.shared.canvas.TileSpec
import app.bestnotes.shared.canvas.planTiles
import app.bestnotes.shared.canvas.visibleStrokes
import app.bestnotes.shared.ink.InputKind
import app.bestnotes.shared.ink.InputSample
import app.bestnotes.shared.ink.InkStrokeBuilder
import app.bestnotes.shared.ink.PalmGuard
import app.bestnotes.shared.ink.distanceToStroke
import app.bestnotes.shared.ink.eraseStrokesBySegment
import app.bestnotes.shared.model.EraserMode
import app.bestnotes.shared.model.InkStroke
import app.bestnotes.shared.model.Page
import app.bestnotes.shared.model.PaperColor
import app.bestnotes.shared.model.PaperStyle
import app.bestnotes.shared.model.PenStyle
import app.bestnotes.shared.model.Point
import app.bestnotes.shared.model.StrokeLineStyle
import app.bestnotes.shared.model.Tool
import app.bestnotes.shared.model.newId
import app.bestnotes.shared.model.pageSize
import app.bestnotes.shared.perf.DeviceTier
import kotlin.math.PI
import kotlin.math.floor
import kotlin.math.hypot
import kotlin.math.max
import kotlin.math.roundToInt

private fun paperBgAndroid(color: PaperColor): Int = when (color) {
    PaperColor.WHITE -> 0xFFFFFFFF.toInt()
    PaperColor.IVORY -> 0xFFFBF7EE.toInt()
    PaperColor.YELLOW -> 0xFFFFF6CC.toInt()
    PaperColor.GREEN -> 0xFFE8F4EA.toInt()
    PaperColor.DARK -> 0xFF1F2226.toInt()
}

private const val MODE_IDLE = 0
private const val MODE_DRAW = 1
private const val MODE_ERASE = 2
private const val MODE_NAV = 3

private class InfiniteDrag {
    var mode = MODE_IDLE
    var builder: InkStrokeBuilder? = null
    var active: InkStroke? = null
    var prev = Point(0.0, 0.0)
    var changed = false
    var stylusSeenAt: Long? = null
    var guard = PalmGuard()
    var navStart = CanvasViewport()
    var startMidX = 0.0
    var startMidY = 0.0
    var startDist = 1.0
}

/**
 * Infinite canvas mode for a notebook. World units are the same page units as paged notebooks,
 * so strokes stay as vectors and PDF backgrounds sit at the world origin. Two fingers pan and
 * zoom; one finger or a stylus draws. Only strokes inside the visible world rectangle are
 * drawn (viewport culling) and paper lines are generated only for the visible area.
 */
@Composable
fun InfiniteInkCanvas(
    page: Page,
    tool: Tool,
    penColor: String,
    penWidth: Double,
    penStyle: PenStyle,
    pressureSensitivity: Double,
    lineStyle: StrokeLineStyle,
    highlighterColor: String,
    highlighterWidth: Double,
    eraserMode: EraserMode,
    palmRejection: Boolean,
    backgroundImage: ImageBitmap? = null,
    modifier: Modifier = Modifier,
    onStrokesCommit: (List<InkStroke>) -> Unit,
) {
    val (pw, ph) = remember(page.orientation) { pageSize(page.orientation) }
    var draftStrokes by remember(page.id) { mutableStateOf(page.strokes) }
    var activeStroke by remember(page.id) { mutableStateOf<InkStroke?>(null) }
    var viewport by remember(page.id) { mutableStateOf<CanvasViewport?>(null) }
    var canvasW by remember { mutableIntStateOf(0) }
    var canvasH by remember { mutableIntStateOf(0) }
    val drag = remember(page.id) { InfiniteDrag() }
    val quality = LocalQuality.current
    val tileSize = quality.tileSize
    val maxTiles = if (quality.tier == DeviceTier.HIGH) 16 else 8
    val backgroundKey = remember(page.paper, page.background, page.orientation, page.pdfId, page.pdfPage) {
        "${page.paper}|${page.background}|${page.orientation}|${page.pdfId ?: ""}|${page.pdfPage ?: 0}"
    }
    // Raster tiles are cached per zoom bucket + background and dropped when the template,
    // colour, orientation or PDF changes. Low-end devices skip the cache and draw directly.
    val tileCache = remember(page.id, backgroundKey, quality.tileCache, tileSize) {
        TileCache<ImageBitmap>(if (quality.tier == DeviceTier.HIGH) 24 else 12)
    }
    LaunchedEffect(backgroundKey, quality.tileCache, tileSize) { tileCache.clear() }
    val imageBitmaps = remember(page.images) {
        page.images.associate { item -> item.id to MediaUtils.dataUrlToBitmap(item.src, 900)?.asImageBitmap() }
    }

    LaunchedEffect(page.strokes) {
        if (drag.mode == MODE_IDLE) draftStrokes = page.strokes
    }
    LaunchedEffect(canvasW, canvasH) {
        if (viewport == null && canvasW > 0 && canvasH > 0) {
            viewport = CanvasViewport().fit(pw, ph, canvasW.toDouble(), canvasH.toDouble())
        }
    }

    fun sampleFor(event: MotionEvent, index: Int, p: Point, timeMs: Long, pressure: Float, tilt: Double?): InputSample {
        val type = event.getToolType(index)
        val kind = when (type) {
            MotionEvent.TOOL_TYPE_STYLUS -> InputKind.STYLUS
            MotionEvent.TOOL_TYPE_ERASER -> InputKind.ERASER
            else -> InputKind.FINGER
        }
        return InputSample(
            x = p.x,
            y = p.y,
            kind = kind,
            pressure = if (kind == InputKind.FINGER) null else pressure.toDouble().coerceIn(0.0, 1.0),
            tilt = tilt,
            timeMs = timeMs,
            size = event.getSize(index).toDouble(),
        )
    }

    fun tiltFor(event: MotionEvent, index: Int): Double? =
        if (event.getToolType(index) == MotionEvent.TOOL_TYPE_STYLUS) {
            event.getAxisValue(MotionEvent.AXIS_TILT, index).toDouble().coerceIn(0.0, PI / 2.0)
        } else null

    fun eraseAt(p: Point) {
        val filtered = draftStrokes.filterNot { stroke ->
            distanceToStroke(p, stroke) <= max(10.0, stroke.width * 0.5 + 8.0)
        }
        if (filtered.size != draftStrokes.size) {
            draftStrokes = filtered
            drag.changed = true
        }
    }

    /** Rasterizes one paper/PDF tile once per zoom bucket; later frames just blit the bitmap. */
    fun renderTile(spec: TileSpec): ImageBitmap {
        val maxPx = if (quality.tier == DeviceTier.HIGH) 512 else 384
        val px = (spec.worldSize * spec.scale).roundToInt().coerceIn(64, maxPx)
        val bitmap = Bitmap.createBitmap(px, px, Bitmap.Config.ARGB_8888)
        val c = AndroidCanvas(bitmap)
        val s = px / spec.worldSize.toFloat()
        c.drawColor(paperBgAndroid(page.background))
        c.save()
        c.scale(s, s)
        c.translate(-spec.worldX.toFloat(), -spec.worldY.toFloat())
        val x0 = spec.worldX
        val y0 = spec.worldY
        val x1 = x0 + spec.worldSize
        val y1 = y0 + spec.worldSize
        c.clipRect(x0.toFloat(), y0.toFloat(), x1.toFloat(), y1.toFloat())
        val dark = page.background == PaperColor.DARK
        val line = if (dark) 0xFF3D434C.toInt() else 0xFFC9D9EE.toInt()
        val margin = if (dark) 0xFF7A4A4A.toInt() else 0xFFE57373.toInt()
        val stroke = AndroidPaint(AndroidPaint.ANTI_ALIAS_FLAG).apply {
            style = AndroidPaint.Style.STROKE
            strokeWidth = 1.6f
        }
        fun lineH(y: Double) {
            stroke.color = line
            c.drawLine(x0.toFloat(), y.toFloat(), x1.toFloat(), y.toFloat(), stroke)
        }
        fun lineV(x: Double, color: Int, width: Float) {
            stroke.color = color
            stroke.strokeWidth = width
            c.drawLine(x.toFloat(), y0.toFloat(), x.toFloat(), y1.toFloat(), stroke)
            stroke.strokeWidth = 1.6f
        }
        when (page.paper) {
            PaperStyle.BLANK -> Unit
            PaperStyle.DOTS -> {
                val dot = AndroidPaint(AndroidPaint.ANTI_ALIAS_FLAG).apply {
                    color = line
                    style = AndroidPaint.Style.FILL
                }
                val step = 58.0
                var y = floor(y0 / step) * step
                while (y <= y1) {
                    var x = floor(x0 / step) * step
                    while (x <= x1) {
                        c.drawCircle(x.toFloat(), y.toFloat(), 2.2f, dot)
                        x += step
                    }
                    y += step
                }
            }
            PaperStyle.GRID, PaperStyle.GRAPH -> {
                val step = if (page.paper == PaperStyle.GRAPH) 36.0 else 58.0
                var x = floor(x0 / step) * step
                while (x <= x1) {
                    lineV(x, line, 1.6f)
                    x += step
                }
                var y = floor(y0 / step) * step
                while (y <= y1) {
                    lineH(y)
                    y += step
                }
            }
            else -> {
                val step = if (page.paper == PaperStyle.NARROW) 40.0 else 58.0
                var y = floor(y0 / step) * step
                while (y <= y1) {
                    lineH(y)
                    y += step
                }
                if (page.paper == PaperStyle.RULED || page.paper == PaperStyle.NARROW || page.paper == PaperStyle.CORNELL) {
                    lineV(86.0, margin, 1.4f)
                }
            }
        }
        if (backgroundImage != null) {
            c.drawBitmap(
                backgroundImage.asAndroidBitmap(),
                null,
                RectF(0f, 0f, pw.toFloat(), ph.toFloat()),
                AndroidPaint(AndroidPaint.FILTER_BITMAP_FLAG),
            )
        }
        c.restore()
        return bitmap.asImageBitmap()
    }

    fun eraseSegment(a: Point, b: Point) {
        if (eraserMode == EraserMode.PIXEL) {
            val next = eraseStrokesBySegment(draftStrokes, a, b, 16.0) { newId() }
            if (next !== draftStrokes) {
                draftStrokes = next
                drag.changed = true
            }
        } else {
            val dist = hypot(b.x - a.x, b.y - a.y)
            val steps = max(1, (dist / 12.0).toInt())
            for (i in 0..steps) {
                val t = i.toDouble() / steps
                eraseAt(Point(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t))
            }
        }
    }

    Canvas(
        modifier = modifier
            .background(Color.Transparent)
            .onSizeChanged {
                canvasW = it.width
                canvasH = it.height
            }
            .pointerInteropFilter { event ->
                val cur = viewport ?: return@pointerInteropFilter false
                when (event.actionMasked) {
                    MotionEvent.ACTION_DOWN -> {
                        val now = event.eventTime
                        val pointerType = event.getToolType(0)
                        if (pointerType == MotionEvent.TOOL_TYPE_STYLUS || pointerType == MotionEvent.TOOL_TYPE_ERASER) {
                            drag.stylusSeenAt = now
                        }
                        drag.guard.reset()
                        val (wx, wy) = cur.screenToWorld(event.x.toDouble(), event.y.toDouble())
                        when (tool) {
                            Tool.PEN, Tool.HIGHLIGHTER -> {
                                val world = Point(wx, wy)
                                val sample = sampleFor(event, 0, world, now, event.getPressure(0), tiltFor(event, 0))
                                if (palmRejection && drag.guard.reject(sample, drag.stylusSeenAt, false)) return@pointerInteropFilter true
                                val highlighter = tool == Tool.HIGHLIGHTER
                                val builder = InkStrokeBuilder(
                                    id = newId(),
                                    color = if (highlighter) highlighterColor else penColor,
                                    width = if (highlighter) highlighterWidth else penWidth,
                                    tool = if (highlighter) "highlighter" else "pen",
                                    opacity = if (highlighter) 0.38 else 1.0,
                                    penStyle = if (highlighter) PenStyle.BALLPOINT else penStyle,
                                    pressureSensitivity = if (highlighter) 0.0 else pressureSensitivity,
                                    lineStyle = lineStyle,
                                )
                                builder.add(sample)
                                drag.builder = builder
                                drag.mode = MODE_DRAW
                                drag.active = builder.build()
                                activeStroke = drag.active
                            }
                            Tool.ERASER -> {
                                drag.mode = MODE_ERASE
                                drag.changed = false
                                drag.prev = Point(wx, wy)
                                eraseAt(Point(wx, wy))
                            }
                            else -> Unit
                        }
                        // Consume the down event for every tool: otherwise Android stops
                        // delivering the gesture and two-finger pinch would be lost.
                        true
                    }
                    MotionEvent.ACTION_POINTER_DOWN -> {
                        // Only two fingers start pan/zoom. A palm or finger landing while the
                        // stylus draws is ignored, so the stroke in progress keeps going.
                        val newType = event.getToolType(event.actionIndex)
                        val bothFingers = event.getToolType(0) == MotionEvent.TOOL_TYPE_FINGER &&
                            newType == MotionEvent.TOOL_TYPE_FINGER
                        if (bothFingers && event.pointerCount >= 2 && drag.mode != MODE_NAV) {
                            // Second finger: discard the stroke in progress and switch to pan/zoom.
                            // Erase edits already applied stay committed.
                            if (drag.mode == MODE_ERASE && drag.changed) onStrokesCommit(draftStrokes)
                            drag.builder = null
                            drag.active = null
                            activeStroke = null
                            drag.mode = MODE_NAV
                            drag.navStart = cur
                            drag.startMidX = (event.getX(0) + event.getX(1)) / 2.0
                            drag.startMidY = (event.getY(0) + event.getY(1)) / 2.0
                            drag.startDist = hypot(
                                (event.getX(1) - event.getX(0)).toDouble(),
                                (event.getY(1) - event.getY(0)).toDouble(),
                            ).coerceAtLeast(1.0)
                        }
                        true
                    }
                    MotionEvent.ACTION_MOVE -> {
                        when (drag.mode) {
                            MODE_NAV -> {
                                if (event.pointerCount >= 2) {
                                    val midX = (event.getX(0) + event.getX(1)) / 2.0
                                    val midY = (event.getY(0) + event.getY(1)) / 2.0
                                    val dist = hypot(
                                        (event.getX(1) - event.getX(0)).toDouble(),
                                        (event.getY(1) - event.getY(0)).toDouble(),
                                    )
                                    val start = drag.navStart
                                    val nextZoom = (start.zoom * (dist / drag.startDist)).coerceIn(0.25, 5.0)
                                    val (ax, ay) = start.screenToWorld(drag.startMidX, drag.startMidY)
                                    viewport = CanvasViewport(
                                        offsetX = midX - ax * nextZoom,
                                        offsetY = midY - ay * nextZoom,
                                        zoom = nextZoom,
                                    )
                                }
                            }
                            MODE_DRAW -> {
                                val builder = drag.builder ?: return@pointerInteropFilter true
                                val tilt = tiltFor(event, 0)
                                for (h in 0 until event.historySize) {
                                    val (hx, hy) = cur.screenToWorld(
                                        event.getHistoricalX(h).toDouble(),
                                        event.getHistoricalY(h).toDouble(),
                                    )
                                    val sample = sampleFor(
                                        event, 0, Point(hx, hy),
                                        event.getHistoricalEventTime(h), event.getHistoricalPressure(h), tilt,
                                    )
                                    if (!palmRejection || !drag.guard.reject(sample, drag.stylusSeenAt, false)) builder.add(sample)
                                }
                                val (wx, wy) = cur.screenToWorld(event.x.toDouble(), event.y.toDouble())
                                val sample = sampleFor(event, 0, Point(wx, wy), event.eventTime, event.getPressure(0), tilt)
                                if (!palmRejection || !drag.guard.reject(sample, drag.stylusSeenAt, false)) builder.add(sample)
                                drag.active = builder.build()
                                activeStroke = drag.active
                            }
                            MODE_ERASE -> {
                                var prev = drag.prev
                                for (h in 0 until event.historySize) {
                                    val (hx, hy) = cur.screenToWorld(
                                        event.getHistoricalX(h).toDouble(),
                                        event.getHistoricalY(h).toDouble(),
                                    )
                                    val hp = Point(hx, hy)
                                    eraseSegment(prev, hp)
                                    prev = hp
                                }
                                val (wx, wy) = cur.screenToWorld(event.x.toDouble(), event.y.toDouble())
                                eraseSegment(prev, Point(wx, wy))
                                drag.prev = Point(wx, wy)
                            }
                        }
                        true
                    }
                    MotionEvent.ACTION_POINTER_UP -> {
                        if (drag.mode == MODE_NAV && event.pointerCount <= 2) drag.mode = MODE_IDLE
                        true
                    }
                    MotionEvent.ACTION_UP -> {
                        when (drag.mode) {
                            MODE_DRAW -> {
                                val finished = drag.builder?.build()
                                drag.builder = null
                                drag.active = null
                                activeStroke = null
                                if (finished != null && finished.points.isNotEmpty()) {
                                    val next = draftStrokes + finished
                                    draftStrokes = next
                                    onStrokesCommit(next)
                                }
                            }
                            MODE_ERASE -> {
                                if (drag.changed) onStrokesCommit(draftStrokes)
                            }
                        }
                        drag.mode = MODE_IDLE
                        true
                    }
                    MotionEvent.ACTION_CANCEL -> {
                        drag.builder = null
                        drag.active = null
                        activeStroke = null
                        drag.mode = MODE_IDLE
                        drag.changed = false
                        draftStrokes = page.strokes
                        true
                    }
                    else -> false
                }
            },
    ) {
        val bg = paperBackground(page.background)
        drawRect(bg)
        val cur = viewport ?: return@Canvas
        val visible = cur.visibleWorld(size.width.toDouble(), size.height.toDouble(), padWorld = 40.0)
        val dark = page.background == PaperColor.DARK
        val lineColor = if (dark) Color(0xFF3D434C) else Color(0xFFC9D9EE)
        val marginColor = if (dark) Color(0xFF7A4A4A) else Color(0xFFE57373)
        withTransform({
            translate(cur.offsetX.toFloat(), cur.offsetY.toFloat())
            scale(cur.zoom.toFloat(), cur.zoom.toFloat(), pivot = Offset.Zero)
        }) {
            if (quality.tileCache) {
                // Cached raster tiles: the paper and PDF come from the tile cache, so pan and
                // zoom only blit bitmaps instead of redrawing the whole background each frame.
                val specs = planTiles(cur, size.width.toDouble(), size.height.toDouble(), tileSize, backgroundKey, maxTiles)
                for (spec in specs) {
                    val tile = tileCache.get(spec.key) ?: renderTile(spec).also { tileCache.put(spec.key, it) }
                    drawImage(
                        image = tile,
                        srcOffset = IntOffset.Zero,
                        srcSize = IntSize(tile.width, tile.height),
                        dstOffset = IntOffset(spec.worldX.roundToInt(), spec.worldY.roundToInt()),
                        dstSize = IntSize(spec.worldSize.roundToInt(), spec.worldSize.roundToInt()),
                    )
                }
            } else {
            // Low-end devices: draw only the visible paper area directly, without a tile cache.
            // Infinite paper, generated only for the visible world area.
            val x0 = (visible.x - 2.0).toFloat()
            val y0 = (visible.y - 2.0).toFloat()
            val x1 = (visible.x + visible.w + 2.0).toFloat()
            val y1 = (visible.y + visible.h + 2.0).toFloat()
            when (page.paper) {
                PaperStyle.BLANK -> Unit
                PaperStyle.DOTS -> {
                    val step = 58.0
                    var x = floor(visible.x / step) * step
                    while (x <= visible.x + visible.w) {
                        var y = floor(visible.y / step) * step
                        while (y <= visible.y + visible.h) {
                            drawCircle(lineColor, radius = 1.8f, center = Offset(x.toFloat(), y.toFloat()))
                            y += step
                        }
                        x += step
                    }
                }
                PaperStyle.GRID, PaperStyle.GRAPH -> {
                    val step = if (page.paper == PaperStyle.GRAPH) 36.0 else 58.0
                    var x = floor(visible.x / step) * step
                    while (x <= visible.x + visible.w) {
                        drawLine(lineColor, Offset(x.toFloat(), y0), Offset(x.toFloat(), y1), strokeWidth = 1.4f)
                        x += step
                    }
                    var y = floor(visible.y / step) * step
                    while (y <= visible.y + visible.h) {
                        drawLine(lineColor, Offset(x0, y.toFloat()), Offset(x1, y.toFloat()), strokeWidth = 1.4f)
                        y += step
                    }
                }
                else -> {
                    val step = if (page.paper == PaperStyle.NARROW) 40.0 else 58.0
                    var y = floor(visible.y / step) * step
                    while (y <= visible.y + visible.h) {
                        drawLine(lineColor, Offset(x0, y.toFloat()), Offset(x1, y.toFloat()), strokeWidth = 1.6f)
                        y += step
                    }
                    if (page.paper == PaperStyle.RULED || page.paper == PaperStyle.NARROW || page.paper == PaperStyle.CORNELL) {
                        drawLine(marginColor, Offset(86f, y0), Offset(86f, y1), strokeWidth = 1.4f)
                    }
                }
            }

                        // PDF background anchored at the world origin.
            if (backgroundImage != null) {
                drawImage(
                    image = backgroundImage,
                    srcOffset = IntOffset.Zero,
                    srcSize = IntSize(backgroundImage.width, backgroundImage.height),
                    dstOffset = IntOffset.Zero,
                    dstSize = IntSize(pw.toFloat().roundToInt(), ph.toFloat().roundToInt()),
                )
            }
            }

            for (item in page.images) {
                val bmp = imageBitmaps[item.id] ?: continue
                drawImage(
                    image = bmp,
                    srcOffset = IntOffset.Zero,
                    srcSize = IntSize(bmp.width, bmp.height),
                    dstOffset = IntOffset(item.x.toFloat().roundToInt(), item.y.toFloat().roundToInt()),
                    dstSize = IntSize(item.width.toFloat().roundToInt().coerceAtLeast(1), item.height.toFloat().roundToInt().coerceAtLeast(1)),
                )
            }
            // Viewport culling: only strokes inside (or near) the visible area are drawn.
            for (stroke in visibleStrokes(draftStrokes, visible)) drawInkStroke(stroke)
            activeStroke?.let { drawInkStroke(it) }
            drawPageTexts(page)
        }
    }
}
