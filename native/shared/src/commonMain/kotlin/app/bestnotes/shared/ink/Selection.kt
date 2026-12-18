package app.bestnotes.shared.ink

import app.bestnotes.shared.model.InkStroke
import app.bestnotes.shared.model.Point
import kotlin.math.abs
import kotlin.math.max
import kotlin.math.min

/** Lasso selection: a stroke is picked when any point is inside the loop or crosses its border. */
fun pointInPolygon(p: Point, poly: List<Point>): Boolean {
    var inside = false
    var j = poly.size - 1
    for (i in poly.indices) {
        val xi = poly[i].x
        val yi = poly[i].y
        val xj = poly[j].x
        val yj = poly[j].y
        val intersect = (yi > p.y) != (yj > p.y) && p.x < (xj - xi) * (p.y - yi) / (yj - yi) + xi
        if (intersect) inside = !inside
        j = i
    }
    return inside
}

private fun cross(o: Point, a: Point, b: Point) = (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x)

private fun onSegment(a: Point, b: Point, p: Point): Boolean =
    p.x >= min(a.x, b.x) - 1e-9 && p.x <= max(a.x, b.x) + 1e-9 &&
        p.y >= min(a.y, b.y) - 1e-9 && p.y <= max(a.y, b.y) + 1e-9

fun segmentsIntersect(a: Point, b: Point, c: Point, d: Point): Boolean {
    val d1 = cross(c, d, a)
    val d2 = cross(c, d, b)
    val d3 = cross(a, b, c)
    val d4 = cross(a, b, d)
    if (((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0))) return true
    if (abs(d1) < 1e-9 && onSegment(c, d, a)) return true
    if (abs(d2) < 1e-9 && onSegment(c, d, b)) return true
    if (abs(d3) < 1e-9 && onSegment(a, b, c)) return true
    if (abs(d4) < 1e-9 && onSegment(a, b, d)) return true
    return false
}

fun strokeInPolygon(stroke: InkStroke, poly: List<Point>): Boolean {
    if (stroke.points.isEmpty() || poly.size < 3) return false
    for (p in stroke.points) if (pointInPolygon(p, poly)) return true
    for (i in 1 until stroke.points.size) {
        val a = stroke.points[i - 1]
        val b = stroke.points[i]
        for (j in poly.indices) {
            val c = poly[j]
            val d = poly[(j + 1) % poly.size]
            if (segmentsIntersect(a, b, c, d)) return true
        }
    }
    return false
}

fun polygonSelect(poly: List<Point>, strokes: List<InkStroke>): List<String> {
    if (poly.size < 4) return emptyList()
    return strokes.filter { strokeInPolygon(it, poly) }.map { it.id }
}

fun selectionBounds(strokes: List<InkStroke>, ids: Collection<String>): Bounds? {
    val set = ids.toSet()
    var out: Bounds? = null
    for (s in strokes) {
        if (s.id in set) {
            val b = strokeBounds(s)
            out = out?.union(b) ?: b
        }
    }
    return out?.let { Bounds(it.x - 14.0, it.y - 14.0, it.w + 28.0, it.h + 28.0) }
}
