package app.bestnotes.shared.ink

import app.bestnotes.shared.model.Point
import kotlin.math.pow
import kotlin.math.sqrt

/** One cubic Bézier span of a smoothed stroke. */
data class CubicSegment(
    val start: Point,
    val control1: Point,
    val control2: Point,
    val end: Point,
)

private const val KNOT_EPS = 1e-6

private fun knotIncrement(a: Point, b: Point, alpha: Double): Double {
    val dx = b.x - a.x
    val dy = b.y - a.y
    val d = sqrt(dx * dx + dy * dy)
    return d.pow(alpha).coerceAtLeast(KNOT_EPS)
}

/**
 * Converts the captured samples into centripetal Catmull-Rom spans expressed as cubic
 * Bézier curves. Every original point is the end of one span and the start of the next,
 * so smoothing never drops or moves stored samples.
 */
fun catmullRomSegments(points: List<Point>, alpha: Double = 0.5): List<CubicSegment> {
    if (points.size < 2) return emptyList()
    val n = points.size
    val first = points[0]
    val second = points[1]
    val last = points[n - 1]
    val beforeLast = points[n - 2]
    // Phantom endpoints: reflect the neighbour so the first and last spans get a tangent
    // without adding fake stored points.
    val ext = ArrayList<Point>(n + 2)
    ext.add(Point(2 * first.x - second.x, 2 * first.y - second.y))
    ext.addAll(points)
    ext.add(Point(2 * last.x - beforeLast.x, 2 * last.y - beforeLast.y))

    val out = ArrayList<CubicSegment>(n - 1)
    for (i in 0 until n - 1) {
        val p0 = ext[i]
        val p1 = ext[i + 1]
        val p2 = ext[i + 2]
        val p3 = ext[i + 3]
        val t0 = 0.0
        val t1 = t0 + knotIncrement(p0, p1, alpha)
        val t2 = t1 + knotIncrement(p1, p2, alpha)
        val t3 = t2 + knotIncrement(p2, p3, alpha)
        val span = t2 - t1
        val m1x = (p2.x - p0.x) / (t2 - t0)
        val m1y = (p2.y - p0.y) / (t2 - t0)
        val m2x = (p3.x - p1.x) / (t3 - t1)
        val m2y = (p3.y - p1.y) / (t3 - t1)
        val control1 = Point(p1.x + m1x * span / 3.0, p1.y + m1y * span / 3.0, p1.p, p1.tilt, p1.t)
        val control2 = Point(p2.x - m2x * span / 3.0, p2.y - m2y * span / 3.0, p2.p, p2.tilt, p2.t)
        out.add(CubicSegment(p1, control1, control2, p2))
    }
    return out
}

/** Point on a cubic Bézier at [t] (0..1). Used for hit tests and tests. */
fun pointOnCubic(segment: CubicSegment, t: Double): Point {
    val u = 1.0 - t
    val a = u * u * u
    val b = 3.0 * u * u * t
    val c = 3.0 * u * t * t
    val d = t * t * t
    return Point(
        a * segment.start.x + b * segment.control1.x + c * segment.control2.x + d * segment.end.x,
        a * segment.start.y + b * segment.control1.y + c * segment.control2.y + d * segment.end.y,
    )
}
