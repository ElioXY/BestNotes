package app.bestnotes.android.ui

import android.graphics.Paint
import android.graphics.Typeface
import android.view.MotionEvent
import androidx.compose.foundation.Canvas
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.IntSize
import androidx.compose.ui.graphics.BlendMode
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.drawIntoCanvas
import androidx.compose.ui.graphics.drawscope.rotate
import androidx.compose.ui.graphics.drawscope.scale
import androidx.compose.ui.graphics.nativeCanvas
import androidx.compose.ui.input.pointer.pointerInteropFilter
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.platform.LocalView
import app.bestnotes.shared.ink.InputKind
import app.bestnotes.shared.ink.InputSample
import app.bestnotes.shared.ink.PalmGuard
import app.bestnotes.shared.ink.RulerGuide
import app.bestnotes.shared.ink.catmullRomSegments
import app.bestnotes.shared.ink.clampRuler
import app.bestnotes.shared.ink.distanceToStroke
import app.bestnotes.shared.ink.eraseStrokesBySegment
import app.bestnotes.shared.ink.isPalmTouch
import app.bestnotes.shared.ink.lineDashPattern
import app.bestnotes.shared.ink.penWidthFactor
import app.bestnotes.shared.ink.polygonSelect
import app.bestnotes.android.MediaUtils
import app.bestnotes.shared.ink.rulerAxes
import app.bestnotes.shared.ink.rulerContains
import app.bestnotes.shared.ink.rulerEdgePoint
import app.bestnotes.shared.ink.rulerNearestEdge
import app.bestnotes.shared.ink.rulerPxPerUnit
import app.bestnotes.shared.ink.rulerSnapPoint
import app.bestnotes.shared.ink.recognizeShape
import app.bestnotes.shared.ink.selectionBounds
import app.bestnotes.shared.ink.stabilizePoint
import app.bestnotes.shared.ink.syntheticFingerPressure
import app.bestnotes.shared.ink.translateStrokes
import app.bestnotes.shared.model.EraserMode
import app.bestnotes.shared.model.InkStroke
import app.bestnotes.shared.model.Page
import app.bestnotes.shared.model.PaperColor
import app.bestnotes.shared.model.PaperStyle
import app.bestnotes.shared.model.PenStyle
import app.bestnotes.shared.model.Point
import app.bestnotes.shared.model.RulerUnit
import app.bestnotes.shared.model.StrokeLineStyle
import app.bestnotes.shared.model.Tool
import app.bestnotes.shared.model.newId
import app.bestnotes.shared.model.pageSize
import kotlin.math.abs
import kotlin.math.atan2
import kotlin.math.cos
import kotlin.math.floor
import kotlin.math.hypot
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt
import kotlin.math.sin

private enum class Mode { NONE, DRAW, ERASE, LASSO, MOVE_SELECTION, MOVE_RULER }

private class DragState {
    var mode: Mode = Mode.NONE
    var active: InkStroke? = null
    var lastPoint: Point? = null
    var rulerEdge: String? = null
    var lasso = mutableListOf<Point>()
    var eraseChanged = false
    var moveBefore: List<InkStroke>? = null
    var moveIds: Set<String> = emptySet()
    var lastMove: Point? = null
    var rulerStart: RulerGuide? = null
    var lastRulerPoint: Point? = null
    var lastErasePoint: Point? = null
    var stylusSeenAt: Long? = null
    var lastRawPoint: Point? = null
    /** Area + speed palm guard for finger writing without a stylus. */
    val guard = PalmGuard()
    var navActive = false
    var navStartDist = 1.0
}

@Composable
fun InkCanvas(
    page: Page,
    tool: Tool,
    penColor: String,
    penWidth: Double,
    penStyle: PenStyle,
    pressureSensitivity: Double,
    stabilization: Double,
    lineStyle: StrokeLineStyle,
    highlighterColor: String,
    highlighterWidth: Double,
    ruler: RulerGuide?,
    selectionIds: Set<String>,
    palmRejection: Boolean,
    shapeRecognition: Boolean = false,
    eraserMode: EraserMode = EraserMode.STROKE,
    backgroundImage: ImageBitmap? = null,
    modifier: Modifier = Modifier,
    onStrokesCommit: (List<InkStroke>) -> Unit,
    onSelectionChange: (Set<String>) -> Unit,
    onRulerMove: (RulerGuide) -> Unit,
    onTextTap: ((Point) -> Unit)? = null,
    /** Two-finger pan/zoom gesture: start midpoint in raw screen coordinates. */
    onNavStart: ((rawMidX: Float, rawMidY: Float) -> Unit)? = null,
    /** Current midpoint in raw screen coordinates and cumulative pinch factor since start. */
    onNavMove: ((rawMidX: Float, rawMidY: Float, factor: Float) -> Unit)? = null,
    onNavEnd: (() -> Unit)? = null,
) {
    val (pageW, pageH) = remember(page.orientation) { pageSize(page.orientation) }
    var pxScale by remember { mutableStateOf(0.3f) }
    var draftStrokes by remember(page.id) { mutableStateOf(page.strokes) }
    var activeStroke by remember(page.id) { mutableStateOf<InkStroke?>(null) }
    var lassoPolygon by remember(page.id) { mutableStateOf<List<Point>>(emptyList()) }
    val drag = remember(page.id) { DragState() }
    val view = LocalView.current
    val imageBitmaps = remember(page.images) {
        page.images.associate { item -> item.id to MediaUtils.dataUrlToBitmap(item.src, 900)?.asImageBitmap() }
    }

    LaunchedEffect(page.strokes) {
        if (drag.mode == Mode.NONE) draftStrokes = page.strokes
    }

    fun toPage(x: Float, y: Float): Point =
        Point((x / pxScale).toDouble(), (y / pxScale).toDouble())

    fun clampPressure(v: Float): Double = max(0.0, min(1.0, v.toDouble()))

    fun pressureFor(event: MotionEvent, index: Int): Double {
        val type = event.getToolType(index)
        return if (type == MotionEvent.TOOL_TYPE_STYLUS || type == MotionEvent.TOOL_TYPE_ERASER) {
            clampPressure(event.getPressure(index))
        } else {
            0.6
        }
    }

    fun inputKind(event: MotionEvent, index: Int): InputKind = when (event.getToolType(index)) {
        MotionEvent.TOOL_TYPE_STYLUS -> InputKind.STYLUS
        MotionEvent.TOOL_TYPE_ERASER -> InputKind.ERASER
        else -> InputKind.FINGER
    }

    fun tiltFor(event: MotionEvent, index: Int): Double? =
        if (event.getToolType(index) == MotionEvent.TOOL_TYPE_STYLUS) {
            event.getAxisValue(MotionEvent.AXIS_TILT, index).toDouble().coerceIn(0.0, Math.PI / 2.0)
        } else null

    fun pointerPoint(event: MotionEvent, index: Int, p: Point): Point {
        val kind = inputKind(event, index)
        val pressure = if (kind == InputKind.FINGER) 0.6 else clampPressure(event.getPressure(index))
        return Point(p.x, p.y, pressure, tiltFor(event, index), event.eventTime.takeIf { it > 0L })
    }

    fun sampleFor(
        event: MotionEvent,
        index: Int,
        p: Point,
        timeMs: Long,
        pressure: Float,
        tilt: Double?,
    ): InputSample {
        val kind = inputKind(event, index)
        return InputSample(
            x = p.x,
            y = p.y,
            kind = kind,
            pressure = if (kind == InputKind.FINGER) null else clampPressure(pressure),
            tilt = tilt,
            timeMs = timeMs,
            size = event.getSize(index).toDouble(),
        )
    }

    fun inRulerGrip(guide: RulerGuide, p: Point): Boolean {
        val a = rulerAxes(guide)
        val dx = p.x - guide.x
        val dy = p.y - guide.y
        val along = dx * a.ux + dy * a.uy
        val normal = dx * a.nx + dy * a.ny
        val gripAlong = -guide.length / 2.0 + 46.0
        return abs(along - gripAlong) <= 64.0 && abs(normal) <= 64.0
    }

    fun eraseAt(p: Point) {
        val thresholdBase = 10.0
        val filtered = draftStrokes.filterNot { stroke ->
            distanceToStroke(p, stroke) <= max(thresholdBase, stroke.width * 0.5 + 8.0)
        }
        if (filtered.size != draftStrokes.size) {
            draftStrokes = filtered
            drag.eraseChanged = true
            if (selectionIds.isNotEmpty()) {
                val left = filtered.map { it.id }.toSet()
                if (selectionIds.any { it !in left }) onSelectionChange(selectionIds.filter { it in left }.toSet())
            }
        }
    }

    /** Vector pixel eraser: removes samples inside the eraser path and splits the stroke. */
    fun erasePixelSegment(a: Point, b: Point) {
        val next = eraseStrokesBySegment(draftStrokes, a, b, 16.0) { newId() }
        if (next !== draftStrokes) {
            draftStrokes = next
            drag.eraseChanged = true
            if (selectionIds.isNotEmpty()) {
                val left = next.map { it.id }.toSet()
                if (selectionIds.any { it !in left }) onSelectionChange(selectionIds.filter { it in left }.toSet())
            }
        }
    }

    fun makeStroke(toolKind: Tool, p: Point): InkStroke {
        val highlighter = toolKind == Tool.HIGHLIGHTER
        val tape = toolKind == Tool.TAPE
        val laser = toolKind == Tool.LASER
        return InkStroke(
            id = newId(),
            tool = when {
                highlighter -> "highlighter"
                tape -> "tape"
                laser -> "laser"
                else -> "pen"
            },
            color = when {
                highlighter -> highlighterColor
                tape -> "#FFF3B0"
                laser -> "#FF3B30"
                else -> penColor
            },
            width = when {
                highlighter -> highlighterWidth
                tape -> 34.0
                laser -> 3.5
                else -> penWidth
            },
            opacity = when {
                highlighter -> 0.38
                tape -> 0.84
                else -> 1.0
            },
            points = listOf(p),
            penStyle = if (highlighter || tape || laser) null else penStyle,
            pressureSensitivity = pressureSensitivity,
            lineStyle = if (highlighter || tape || laser) StrokeLineStyle.SOLID else lineStyle,
        )
    }

    fun appendSample(sample: InputSample, kind: Tool) {
        val current = drag.active ?: return
        // Paged canvas: the same area + speed guard as the infinite canvas. A steady finger
        // stroke stays under the palm size and speed rules, so writing with a finger keeps working.
        if (palmRejection && drag.guard.reject(sample, drag.stylusSeenAt)) return
        val previousRaw = drag.lastRawPoint
        val sampleTime = sample.timeMs.takeIf { it > 0L }
        val pVal = when (sample.kind) {
            InputKind.STYLUS, InputKind.ERASER -> sample.pressure?.coerceIn(0.0, 1.0) ?: 0.6
            InputKind.FINGER -> {
                val prevTime = previousRaw?.t
                if (previousRaw != null && prevTime != null && sampleTime != null && sampleTime > prevTime) {
                    val speed = hypot(sample.x - previousRaw.x, sample.y - previousRaw.y) / (sampleTime - prevTime).toDouble()
                    syntheticFingerPressure(speed)
                } else 0.6
            }
        }
        val raw = Point(sample.x, sample.y, pVal, sample.tilt, sampleTime)
        drag.lastRawPoint = raw
        val guide = ruler
        val edge = drag.rulerEdge
        val width = current.width
        val mapped = if (guide != null && edge != null) {
            rulerSnapPoint(guide, raw, edge, kind == Tool.PEN && penStyle == PenStyle.BRUSH, width)
        } else raw
        val next = if (guide != null && edge != null) {
            Point(mapped.x, mapped.y, raw.p, raw.tilt, raw.t)
        } else {
            val prev = drag.lastPoint ?: mapped
            stabilizePoint(prev, mapped, stabilization).let { Point(it.x, it.y, raw.p, raw.tilt, raw.t) }
        }
        val last = current.points.lastOrNull()
        if (last != null && hypot(next.x - last.x, next.y - last.y) < 0.6) return
        drag.lastPoint = next
        val updated = current.copy(points = current.points + next)
        drag.active = updated
        activeStroke = updated
    }

    fun handleDown(event: MotionEvent): Boolean {
        if (event.pointerCount > 1) return false
        val toolType = event.getToolType(0)
        val kind = inputKind(event, 0)
        if (kind == InputKind.STYLUS || kind == InputKind.ERASER) drag.stylusSeenAt = event.eventTime
        val p = toPage(event.x, event.y)
        drag.guard.reset()
        if (palmRejection) {
            // 5 is the palm tool type reported by some stylus stacks.
            if (toolType == 5) return false
            val sample = sampleFor(event, 0, p, event.eventTime, event.getPressure(0), tiltFor(event, 0))
            if (isPalmTouch(sample, stylusSeenAtMs = drag.stylusSeenAt, strokeInProgress = drag.mode == Mode.DRAW)) return false
            if (drag.guard.reject(sample, stylusSeenAtMs = drag.stylusSeenAt, strokeInProgress = drag.mode == Mode.DRAW)) return false
        }
        val effTool = if (toolType == MotionEvent.TOOL_TYPE_ERASER) Tool.ERASER else tool

        if (ruler != null && inRulerGrip(ruler, p) && effTool != Tool.ERASER) {
            drag.mode = Mode.MOVE_RULER
            drag.rulerStart = ruler
            drag.lastRulerPoint = p
            return true
        }

        when (effTool) {
            Tool.ERASER -> {
                drag.mode = Mode.ERASE
                drag.eraseChanged = false
                drag.lastErasePoint = p
                if (eraserMode == EraserMode.PIXEL) erasePixelSegment(p, p) else eraseAt(p)
            }

            Tool.LASSO -> {
                val bounds = selectionBounds(draftStrokes, selectionIds)
                if (bounds != null && selectionIds.isNotEmpty() && bounds.contains(p)) {
                    drag.mode = Mode.MOVE_SELECTION
                    drag.moveBefore = draftStrokes
                    drag.moveIds = selectionIds
                    drag.lastMove = p
                } else {
                    if (selectionIds.isNotEmpty()) onSelectionChange(emptySet())
                    drag.mode = Mode.LASSO
                    drag.lasso = mutableListOf(p)
                    lassoPolygon = listOf(p)
                }
            }

            Tool.PEN, Tool.HIGHLIGHTER, Tool.TAPE, Tool.LASER -> {
                val downWidth = when (effTool) {
                    Tool.HIGHLIGHTER -> highlighterWidth
                    Tool.TAPE -> 34.0
                    Tool.LASER -> 3.5
                    else -> penWidth
                }
                val guide = ruler
                val onRuler = guide != null && rulerContains(guide, p, 6.0)
                val edge = if (guide != null && onRuler) rulerNearestEdge(guide, p) else null
                drag.rulerEdge = edge
                val rawStart = if (guide != null && edge != null) {
                    rulerSnapPoint(guide, p, edge, effTool == Tool.PEN && penStyle == PenStyle.BRUSH, downWidth)
                } else {
                    p
                }
                val start = pointerPoint(event, 0, rawStart)
                drag.lastRawPoint = start
                val base = makeStroke(effTool, start)
                drag.mode = Mode.DRAW
                drag.active = base
                drag.lastPoint = start
                activeStroke = base
            }

            Tool.TEXT -> {
                drag.mode = Mode.NONE
                onTextTap?.invoke(p)
                return true
            }

            else -> return false
        }
        return true
    }

    fun handleMove(event: MotionEvent) {
        when (drag.mode) {
            Mode.DRAW -> {
                val kind = when (drag.active?.tool) {
                    "highlighter" -> Tool.HIGHLIGHTER
                    "tape" -> Tool.TAPE
                    "laser" -> Tool.LASER
                    else -> Tool.PEN
                }
                val tilt = tiltFor(event, 0)
                for (h in 0 until event.historySize) {
                    val p = toPage(event.getHistoricalX(h), event.getHistoricalY(h))
                    val sample = sampleFor(event, 0, p, event.getHistoricalEventTime(h), event.getHistoricalPressure(h), tilt)
                    appendSample(sample, kind)
                }
                val p = toPage(event.x, event.y)
                appendSample(sampleFor(event, 0, p, event.eventTime, event.getPressure(0), tilt), kind)
            }

            Mode.ERASE -> {
                val p = toPage(event.x, event.y)
                if (eraserMode == EraserMode.PIXEL) {
                    var prev = drag.lastErasePoint ?: p
                    for (h in 0 until event.historySize) {
                        val hp = toPage(event.getHistoricalX(h), event.getHistoricalY(h))
                        erasePixelSegment(prev, hp)
                        prev = hp
                    }
                    erasePixelSegment(prev, p)
                    drag.lastErasePoint = p
                } else {
                    for (h in 0 until event.historySize) {
                        eraseAt(toPage(event.getHistoricalX(h), event.getHistoricalY(h)))
                    }
                    eraseAt(p)
                }
            }

            Mode.LASSO -> {
                val p = toPage(event.x, event.y)
                val last = drag.lasso.lastOrNull()
                if (last == null || hypot(p.x - last.x, p.y - last.y) > 4.0) {
                    drag.lasso.add(p)
                    lassoPolygon = drag.lasso.toList()
                }
            }

            Mode.MOVE_SELECTION -> {
                val p = toPage(event.x, event.y)
                val last = drag.lastMove ?: p
                val dx = p.x - last.x
                val dy = p.y - last.y
                if (dx != 0.0 || dy != 0.0) {
                    draftStrokes = translateStrokes(draftStrokes, drag.moveIds, dx, dy)
                    drag.lastMove = p
                }
            }

            Mode.MOVE_RULER -> {
                val start = drag.rulerStart ?: return
                val last = drag.lastRulerPoint ?: return
                val p = toPage(event.x, event.y)
                val moved = clampRuler(start.copy(x = start.x + (p.x - last.x), y = start.y + (p.y - last.y)), pageW, pageH)
                onRulerMove(moved)
                drag.lastRulerPoint = p
            }

            Mode.NONE -> Unit
        }
    }

    fun handleUp() {
        when (drag.mode) {
            Mode.DRAW -> {
                val finished = drag.active
                activeStroke = null
                if (finished != null && finished.points.isNotEmpty() && finished.tool != "laser") {
                    val snapped = if (shapeRecognition && finished.tool == "pen" && finished.lineStyle == StrokeLineStyle.SOLID) {
                        val shape = recognizeShape(finished.points)
                        if (shape != null && shape.points.size >= 2) {
                            finished.copy(points = shape.points.map { Point(it.x, it.y, 0.65) })
                        } else finished
                    } else finished
                    val next = draftStrokes + snapped
                    draftStrokes = next
                    onStrokesCommit(next)
                }
            }

            Mode.ERASE -> {
                if (drag.eraseChanged) onStrokesCommit(draftStrokes)
            }

            Mode.LASSO -> {
                val ids = polygonSelect(drag.lasso, draftStrokes)
                lassoPolygon = emptyList()
                onSelectionChange(ids.toSet())
            }

            Mode.MOVE_SELECTION -> {
                onStrokesCommit(draftStrokes)
            }

            Mode.MOVE_RULER, Mode.NONE -> Unit
        }
        drag.mode = Mode.NONE
        drag.active = null
        drag.lasso = mutableListOf()
        drag.rulerEdge = null
        drag.moveBefore = null
        drag.lastPoint = null
        drag.lastErasePoint = null
        drag.lastRawPoint = null
    }

    fun cancel() {
        drag.mode = Mode.NONE
        drag.navActive = false
        drag.active = null
        activeStroke = null
        lassoPolygon = emptyList()
        drag.lasso = mutableListOf()
        drag.moveBefore?.let { draftStrokes = it }
        drag.moveBefore = null
        drag.lastErasePoint = null
        drag.lastRawPoint = null
        draftStrokes = page.strokes
    }

    /** Midpoint (raw screen coordinates) and distance between the first two pointers. */
    fun rawMidAndDist(event: MotionEvent): Triple<Float, Float, Float> {
        val offX = event.rawX - event.x
        val offY = event.rawY - event.y
        val x0 = event.getX(0)
        val y0 = event.getY(0)
        val x1 = event.getX(1)
        val y1 = event.getY(1)
        val midX = (x0 + x1) / 2f + offX
        val midY = (y0 + y1) / 2f + offY
        val dist = hypot((x1 - x0).toDouble(), (y1 - y0).toDouble()).toFloat().coerceAtLeast(1f)
        return Triple(midX, midY, dist)
    }

    /** Second finger: drop the stroke/lasso in progress and switch to two-finger nav. */
    fun beginNav(event: MotionEvent) {
        when (drag.mode) {
            Mode.ERASE -> if (drag.eraseChanged) onStrokesCommit(draftStrokes)
            Mode.MOVE_SELECTION -> drag.moveBefore?.let { draftStrokes = it }
            else -> Unit
        }
        drag.mode = Mode.NONE
        drag.active = null
        activeStroke = null
        lassoPolygon = emptyList()
        drag.lasso = mutableListOf()
        drag.moveBefore = null
        drag.rulerEdge = null
        val (midX, midY, dist) = rawMidAndDist(event)
        drag.navStartDist = dist.toDouble()
        drag.navActive = true
        onNavStart?.invoke(midX, midY)
    }

    fun moveNav(event: MotionEvent) {
        val (midX, midY, dist) = rawMidAndDist(event)
        onNavMove?.invoke(midX, midY, (dist / drag.navStartDist).toFloat())
    }

    fun endNav() {
        if (!drag.navActive) return
        drag.navActive = false
        onNavEnd?.invoke()
    }

    Canvas(
        modifier = modifier
            .onSizeChanged { size ->
                if (size.width > 0 && pageW > 0) pxScale = size.width / pageW.toFloat()
            }
            .pointerInteropFilter { event ->
                val pointerTool = event.getToolType(0)
                if (pointerTool == MotionEvent.TOOL_TYPE_STYLUS || pointerTool == MotionEvent.TOOL_TYPE_ERASER) {
                    // Low-latency path for active styluses: deliver samples without batching.
                    view.requestUnbufferedDispatch(event)
                }
                when (event.actionMasked) {
                    MotionEvent.ACTION_DOWN -> {
                        // Always consume the down event: if it is not consumed, Android
                        // stops delivering the rest of the gesture and two-finger pinch
                        // (or a stylus landing after a rejected palm) would be lost.
                        handleDown(event)
                        true
                    }
                    MotionEvent.ACTION_POINTER_DOWN -> {
                        // Two fingers start pan/zoom. A palm or finger landing while the
                        // stylus draws is ignored, so the stroke keeps going.
                        val newType = event.getToolType(event.actionIndex)
                        val bothFingers = event.getToolType(0) == MotionEvent.TOOL_TYPE_FINGER &&
                            newType == MotionEvent.TOOL_TYPE_FINGER
                        if (event.pointerCount >= 2 && !drag.navActive && bothFingers) {
                            beginNav(event)
                        }
                        true
                    }
                    MotionEvent.ACTION_MOVE -> {
                        if (drag.navActive) {
                            if (event.pointerCount >= 2) moveNav(event)
                        } else {
                            handleMove(event)
                        }
                        true
                    }
                    MotionEvent.ACTION_POINTER_UP -> {
                        if (drag.navActive && event.pointerCount <= 2) endNav()
                        true
                    }
                    MotionEvent.ACTION_UP -> {
                        if (drag.navActive) endNav() else handleUp()
                        true
                    }
                    MotionEvent.ACTION_CANCEL -> {
                        endNav()
                        cancel()
                        true
                    }
                    else -> false
                }
            },
    ) {
        val pageWf = pageW.toFloat()
        val pageHf = pageH.toFloat()
        val s = size.width / pageWf
        scale(s, s, pivot = Offset.Zero) {
            if (backgroundImage != null) {
                drawImage(
                    image = backgroundImage,
                    srcOffset = IntOffset.Zero,
                    srcSize = IntSize(backgroundImage.width, backgroundImage.height),
                    dstOffset = IntOffset.Zero,
                    dstSize = IntSize(pageWf.toInt(), pageHf.toInt()),
                )
            } else {
                drawPaper(page, pageWf, pageHf)
            }
            for (stroke in draftStrokes) drawInkStroke(stroke)
            activeStroke?.let { drawInkStroke(it) }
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
            drawPageTexts(page)
            if (lassoPolygon.size > 1) drawLassoLoop(lassoPolygon)
            if (selectionIds.isNotEmpty()) {
                selectionBounds(draftStrokes, selectionIds)?.let { drawSelection(it) }
            }
            ruler?.let { drawRuler(it) }
        }
    }
}

private fun DrawScope.drawPaper(page: Page, pageW: Float, pageH: Float) {
    drawRect(color = paperBackground(page.background), size = Size(pageW, pageH))
    val dark = page.background == PaperColor.DARK
    val line = if (dark) Color(0xFF3D434C) else Color(0xFFC9D9EE)
    val margin = if (dark) Color(0xFF7A4A4A) else Color(0xFFE57373)
    val thin = 1.6f
    when (page.paper) {
        PaperStyle.BLANK -> Unit
        PaperStyle.RULED, PaperStyle.NARROW, PaperStyle.CORNELL -> {
            val step = if (page.paper == PaperStyle.NARROW) 40f else 58f
            var y = 190f
            while (y < pageH) {
                drawLine(line, Offset(0f, y), Offset(pageW, y), strokeWidth = thin)
                y += step
            }
            if (page.paper == PaperStyle.CORNELL) {
                drawLine(margin, Offset(92f, 0f), Offset(92f, pageH), strokeWidth = 2f)
                drawLine(line, Offset(455f, 230f), Offset(455f, pageH), strokeWidth = thin)
            } else {
                drawLine(margin, Offset(86f, 0f), Offset(86f, pageH), strokeWidth = 1.4f)
            }
        }
        PaperStyle.GRID, PaperStyle.GRAPH -> {
            val step = if (page.paper == PaperStyle.GRAPH) 36f else 58f
            var x = 0f
            while (x < pageW) {
                drawLine(line, Offset(x, 0f), Offset(x, pageH), strokeWidth = thin)
                x += step
            }
            var y = 0f
            while (y < pageH) {
                drawLine(line, Offset(0f, y), Offset(pageW, y), strokeWidth = thin)
                y += step
            }
        }
        PaperStyle.DOTS -> {
            var y = 60f
            while (y < pageH) {
                var x = 60f
                while (x < pageW) {
                    drawCircle(line, radius = 2.6f, center = Offset(x, y))
                    x += 58f
                }
                y += 58f
            }
        }
        PaperStyle.MUSIC -> {
            var staffTop = 160f
            while (staffTop + 56f < pageH) {
                for (i in 0..4) {
                    val y = staffTop + i * 14f
                    drawLine(line, Offset(70f, y), Offset(pageW - 70f, y), strokeWidth = thin)
                }
                staffTop += 170f
            }
        }
    }
}

internal fun paperBackground(color: PaperColor): Color = when (color) {
    PaperColor.WHITE -> Color(0xFFFFFFFF)
    PaperColor.IVORY -> Color(0xFFFBF7EE)
    PaperColor.YELLOW -> Color(0xFFFFF6CC)
    PaperColor.GREEN -> Color(0xFFE8F4EA)
    PaperColor.DARK -> Color(0xFF1F2226)
}

internal fun DrawScope.drawInkStroke(stroke: InkStroke) {
    val pts = stroke.points
    if (pts.isEmpty()) return
    val color = parseColor(stroke.color).copy(alpha = stroke.opacity.toFloat().coerceIn(0f, 1f))
    val style = stroke.penStyle ?: PenStyle.FOUNTAIN
    val sensitivity = stroke.pressureSensitivity ?: 1.0
    val dash = lineDashPattern(stroke.lineStyle, stroke.width)
    val pathEffect = dash?.let { PathEffect.dashPathEffect(it.map { f -> f.toFloat() }.toFloatArray(), 0f) }
    val uniform = stroke.tool != "pen" || style == PenStyle.BALLPOINT || sensitivity == 0.0 ||
        stroke.lineStyle == StrokeLineStyle.DASHED || stroke.lineStyle == StrokeLineStyle.DOTTED

    if (uniform) {
        val w = stroke.width.toFloat()
        if (pts.size == 1) {
            drawCircle(color, radius = w / 2f, center = Offset(pts[0].x.toFloat(), pts[0].y.toFloat()))
            return
        }
        val path = buildSmoothPath(pts)
        drawPath(
            path = path,
            color = color,
            style = Stroke(
                width = w,
                cap = if (dash != null && stroke.lineStyle == StrokeLineStyle.DOTTED) StrokeCap.Round else StrokeCap.Round,
                join = StrokeJoin.Round,
                pathEffect = pathEffect,
            ),
            blendMode = if (stroke.tool == "highlighter") BlendMode.Multiply else BlendMode.SrcOver,
        )
        return
    }

    // Pressure-sensitive fountain / brush: smooth curve, width from pressure.
    if (pts.size == 1) {
        val w = stroke.width * penWidthFactor(style, pts[0].p, sensitivity)
        drawCircle(color, radius = (w / 2).toFloat(), center = Offset(pts[0].x.toFloat(), pts[0].y.toFloat()))
        return
    }
    val factors = pts.map { penWidthFactor(style, it.p, sensitivity) }
    val minFactor = factors.min()
    val maxFactor = factors.max()
    if (maxFactor - minFactor < 0.03) {
        // Finger strokes and steady pens have a nearly constant width: one smooth path.
        val w = stroke.width * (minFactor + maxFactor) / 2.0
        drawPath(
            path = buildSmoothPath(pts),
            color = color,
            style = Stroke(width = w.toFloat(), cap = StrokeCap.Round, join = StrokeJoin.Round),
        )
        return
    }
    for (seg in catmullRomSegments(pts)) {
        val avg = ((seg.start.p ?: 0.6) + (seg.end.p ?: 0.6)) / 2.0
        val w = stroke.width * penWidthFactor(style, avg, sensitivity)
        val segPath = Path().apply {
            moveTo(seg.start.x.toFloat(), seg.start.y.toFloat())
            cubicTo(
                seg.control1.x.toFloat(), seg.control1.y.toFloat(),
                seg.control2.x.toFloat(), seg.control2.y.toFloat(),
                seg.end.x.toFloat(), seg.end.y.toFloat(),
            )
        }
        drawPath(
            path = segPath,
            color = color,
            style = Stroke(width = w.toFloat(), cap = StrokeCap.Round, join = StrokeJoin.Round),
        )
    }
}

private fun buildSmoothPath(points: List<Point>): Path {
    val path = Path()
    val first = points.first()
    path.moveTo(first.x.toFloat(), first.y.toFloat())
    if (points.size == 1) {
        path.lineTo(first.x.toFloat() + 0.01f, first.y.toFloat())
        return path
    }
    // Catmull-Rom → cubic Bézier: the curve passes through every stored sample.
    for (seg in catmullRomSegments(points)) {
        path.cubicTo(
            seg.control1.x.toFloat(), seg.control1.y.toFloat(),
            seg.control2.x.toFloat(), seg.control2.y.toFloat(),
            seg.end.x.toFloat(), seg.end.y.toFloat(),
        )
    }
    return path
}

internal fun DrawScope.drawPageTexts(page: Page) {
    if (page.texts.isEmpty() && page.stickers.isEmpty()) return
    val canvas = drawContext.canvas.nativeCanvas
    for (item in page.texts) {
        val paint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = android.graphics.Color.parseColor(runCatching { item.color }.getOrDefault("#241C14"))
            textSize = item.fontSize.toFloat()
            textAlign = Paint.Align.LEFT
            val base = when (item.font) {
                "hand" -> Typeface.create(Typeface.SERIF, Typeface.BOLD_ITALIC)
                "serif" -> Typeface.create(Typeface.SERIF, Typeface.NORMAL)
                "mono" -> Typeface.MONOSPACE
                else -> Typeface.DEFAULT
            }
            typeface = Typeface.create(base, if (item.bold == true) Typeface.BOLD else Typeface.NORMAL)
            isFakeBoldText = item.bold == true
            textSkewX = if (item.italic == true) -0.18f else 0f
        }
        var y = item.y.toFloat()
        for (paragraph in item.text.split("\n")) {
            for (line in wrapLines(paragraph, paint, item.width.toFloat())) {
                canvas.drawText(line, item.x.toFloat(), y + paint.textSize, paint)
                y += paint.textSize * 1.32f
            }
        }
    }
    for (sticker in page.stickers) {
        val paint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            textSize = sticker.size.toFloat()
            color = android.graphics.Color.BLACK
        }
        drawContext.canvas.nativeCanvas.drawText(sticker.emoji, sticker.x.toFloat(), sticker.y.toFloat() + sticker.size.toFloat(), paint)
    }
}

private fun wrapLines(text: String, paint: Paint, maxWidth: Float): List<String> {
    if (maxWidth <= 0f || paint.measureText(text) <= maxWidth) return listOf(text)
    val out = mutableListOf<String>()
    var line = ""
    for (word in text.split(" ")) {
        val candidate = if (line.isEmpty()) word else "$line $word"
        if (line.isNotEmpty() && paint.measureText(candidate) > maxWidth) {
            out.add(line)
            line = word
        } else {
            line = candidate
        }
    }
    if (line.isNotEmpty()) out.add(line)
    return out
}

private fun DrawScope.drawLassoLoop(poly: List<Point>) {
    val path = Path()
    val first = poly.first()
    path.moveTo(first.x.toFloat(), first.y.toFloat())
    for (i in 1 until poly.size) path.lineTo(poly[i].x.toFloat(), poly[i].y.toFloat())
    path.close()
    drawPath(path, Color(0x22007AFF))
    drawPath(
        path = path,
        color = Color(0xFF007AFF),
        style = Stroke(width = 3f, pathEffect = PathEffect.dashPathEffect(floatArrayOf(14f, 10f), 0f)),
    )
}

private fun DrawScope.drawSelection(bounds: app.bestnotes.shared.ink.Bounds) {
    val topLeft = Offset(bounds.x.toFloat(), bounds.y.toFloat())
    val size = Size(bounds.w.toFloat(), bounds.h.toFloat())
    drawRect(Color(0x12007AFF), topLeft, size)
    drawRect(
        color = Color(0xFF007AFF),
        topLeft = topLeft,
        size = size,
        style = Stroke(width = 3f, pathEffect = PathEffect.dashPathEffect(floatArrayOf(14f, 10f), 0f)),
    )
}

private fun DrawScope.drawRuler(ruler: RulerGuide) {
    val cx = ruler.x.toFloat()
    val cy = ruler.y.toFloat()
    val halfL = (ruler.length / 2.0).toFloat()
    val halfT = (ruler.thickness / 2.0).toFloat()
    val deg = (ruler.angle * 180.0 / Math.PI).toFloat()
    rotate(degrees = deg, pivot = Offset(cx, cy)) {
        drawRoundRect(
            color = Color.White.copy(alpha = 0.76f),
            topLeft = Offset(cx - halfL, cy - halfT),
            size = Size(halfL * 2f, halfT * 2f),
            cornerRadius = CornerRadius(18f, 18f),
        )
        drawRoundRect(
            color = Color(0xFF9FB4D4),
            topLeft = Offset(cx - halfL, cy - halfT),
            size = Size(halfL * 2f, halfT * 2f),
            cornerRadius = CornerRadius(18f, 18f),
            style = Stroke(width = 2f),
        )
        // Guide edge highlight (top edge).
        drawLine(
            color = Color(0xFF6D9BFF),
            start = Offset(cx - halfL + 24f, cy - halfT),
            end = Offset(cx + halfL - 24f, cy - halfT),
            strokeWidth = 3f,
        )
        val pxPerUnit = rulerPxPerUnit(ruler.unit).toFloat()
        val totalUnits = ruler.length / pxPerUnit
        val paint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = android.graphics.Color.parseColor("#28364A")
            textSize = 24f
            typeface = Typeface.create(Typeface.DEFAULT, Typeface.BOLD)
        }
        val maxTick = floor(totalUnits).toInt()
        for (i in 0..maxTick * 2) {
            val units = i / 2f
            val x = cx - halfL + 20f + units * pxPerUnit
            if (x > cx + halfL - 20f) break
            val major = i % 2 == 0
            val tick = if (major) 28f else 15f
            drawLine(
                color = Color(0xFF566B88),
                start = Offset(x, cy - halfT),
                end = Offset(x, cy - halfT + tick),
                strokeWidth = if (major) 2.4f else 1.6f,
            )
            if (major) {
                val label = i / 2
                drawContext.canvas.nativeCanvas.drawText(label.toString(), x + 4f, cy - halfT + 60f, paint)
            }
        }
        val unitLabel = if (ruler.unit == RulerUnit.IN) "in" else "cm"
        paint.textSize = 20f
        drawContext.canvas.nativeCanvas.drawText(
            unitLabel,
            cx + halfL - 48f,
            cy - halfT + 38f,
            paint,
        )
        // Grip dots.
        val gripX = cx - halfL + 46f
        for (row in -1..1) {
            for (col in -1..1) {
                drawCircle(Color(0xFF566B88), radius = 3f, center = Offset(gripX + col * 10f, cy + row * 12f))
            }
        }
    }
}
