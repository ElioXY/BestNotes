package app.bestnotes.shared.ink

import app.bestnotes.shared.model.InkStroke
import app.bestnotes.shared.model.Point
import app.bestnotes.shared.model.PenStyle
import app.bestnotes.shared.model.StrokeLineStyle
import kotlin.math.hypot
import kotlin.math.max
import kotlin.math.min
import kotlin.math.sqrt

private fun clamp01(v: Double) = max(0.0, min(1.0, v))

/** Width multiplier for a pressure sample (same rules as the original app). */
fun penWidthFactor(style: PenStyle?, pressure: Double?, sensitivity: Double?): Double {
    val s = clamp01(sensitivity ?: 1.0)
    if (style == PenStyle.BALLPOINT || s == 0.0) return 1.0
    val p = clamp01(pressure ?: 0.6)
    if (style == PenStyle.BRUSH) {
        val factor = 0.15 + 1.05 * p
        return 1.0 + (factor - 1.0) * s
    }
    val factor = 0.4 + 0.6 * max(0.15, p)
    return 1.0 + (factor - 1.0) * s
}

fun lineDashPattern(style: StrokeLineStyle?, width: Double): DoubleArray? = when (style) {
    StrokeLineStyle.DASHED -> doubleArrayOf(max(4.0, width * 2.6), max(3.0, width * 2.1))
    StrokeLineStyle.DOTTED -> doubleArrayOf(0.01, max(2.5, width * 2.2))
    else -> null
}

fun stabilizePoint(prev: Point, raw: Point, amount: Double): Point {
    val s = clamp01(amount)
    if (s <= 0.0) return raw
    val dx = raw.x - prev.x
    val dy = raw.y - prev.y
    val dist = hypot(dx, dy)
    var alpha = 1.0 - 0.82 * s
    if (dist > 48.0) alpha = max(alpha, 0.55)
    return Point(prev.x + dx * alpha, prev.y + dy * alpha, raw.p)
}

data class Bounds(val x: Double, val y: Double, val w: Double, val h: Double) {
    fun union(other: Bounds): Bounds {
        val left = min(x, other.x)
        val top = min(y, other.y)
        val right = max(x + w, other.x + other.w)
        val bottom = max(y + h, other.y + other.h)
        return Bounds(left, top, right - left, bottom - top)
    }

    fun translated(dx: Double, dy: Double) = Bounds(x + dx, y + dy, w, h)

    fun contains(p: Point, pad: Double = 0.0) =
        p.x >= x - pad && p.x <= x + w + pad && p.y >= y - pad && p.y <= y + h + pad
}

/** Axis-aligned bounds of a stroke in page units, including its brush width. */
fun strokeBounds(stroke: InkStroke): Bounds {
    if (stroke.points.isEmpty()) return Bounds(0.0, 0.0, 0.0, 0.0)
    var minX = Double.MAX_VALUE
    var minY = Double.MAX_VALUE
    var maxX = -Double.MAX_VALUE
    var maxY = -Double.MAX_VALUE
    for (p in stroke.points) {
        if (p.x < minX) minX = p.x
        if (p.x > maxX) maxX = p.x
        if (p.y < minY) minY = p.y
        if (p.y > maxY) maxY = p.y
    }
    val pad = stroke.width / 2.0 + 2.0
    return Bounds(minX - pad, minY - pad, maxX - minX + pad * 2, maxY - minY + pad * 2)
}

fun distanceToSegment(p: Point, a: Point, b: Point): Double {
    val dx = b.x - a.x
    val dy = b.y - a.y
    val len2 = dx * dx + dy * dy
    if (len2 == 0.0) return hypot(p.x - a.x, p.y - a.y)
    val t = clamp01(((p.x - a.x) * dx + (p.y - a.y) * dy) / len2)
    return hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy))
}

/** Distance from a point to a stroke, used for native stroke erasing. */
fun distanceToStroke(p: Point, stroke: InkStroke): Double {
    if (stroke.points.isEmpty()) return Double.MAX_VALUE
    if (stroke.points.size == 1) return hypot(p.x - stroke.points[0].x, p.y - stroke.points[0].y)
    var best = Double.MAX_VALUE
    for (i in 1 until stroke.points.size) {
        val d = distanceToSegment(p, stroke.points[i - 1], stroke.points[i])
        if (d < best) best = d
    }
    return best
}

fun length(a: Point, b: Point) = sqrt((b.x - a.x) * (b.x - a.x) + (b.y - a.y) * (b.y - a.y))
