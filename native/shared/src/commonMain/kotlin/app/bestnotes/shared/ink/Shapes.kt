package app.bestnotes.shared.ink

import app.bestnotes.shared.model.Point
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.acos
import kotlin.math.atan2
import kotlin.math.cos
import kotlin.math.floor
import kotlin.math.hypot
import kotlin.math.max
import kotlin.math.min
import kotlin.math.pow
import kotlin.math.sign
import kotlin.math.sin
import kotlin.math.sqrt

/** Result of snapping a hand-drawn stroke to a clean geometric shape. */
data class RecognizedShape(val kind: String, val points: List<Point>)

private const val MIN_SIDE = 46.0
private const val MIN_PATH = 140.0
private const val MIN_LINE = 58.0
private const val PROFILE_SAMPLES = 72
private const val CLOSED_SAMPLES = 144

private data class ShapeBounds(val minX: Double, val minY: Double, val maxX: Double, val maxY: Double, val w: Double, val h: Double)

private fun bounds(points: List<Point>): ShapeBounds {
    var minX = Double.POSITIVE_INFINITY
    var minY = Double.POSITIVE_INFINITY
    var maxX = Double.NEGATIVE_INFINITY
    var maxY = Double.NEGATIVE_INFINITY
    for (p in points) {
        if (p.x < minX) minX = p.x
        if (p.y < minY) minY = p.y
        if (p.x > maxX) maxX = p.x
        if (p.y > maxY) maxY = p.y
    }
    return ShapeBounds(minX, minY, maxX, maxY, maxX - minX, maxY - minY)
}

private fun dist(a: Point, b: Point): Double = hypot(b.x - a.x, b.y - a.y)

private fun meanPoint(points: List<Point>): Point {
    var x = 0.0
    var y = 0.0
    for (p in points) {
        x += p.x
        y += p.y
    }
    val n = points.size.coerceAtLeast(1)
    return Point(x / n, y / n)
}

private fun dedupeConsecutive(points: List<Point>, eps: Double = 0.05): List<Point> {
    val out = mutableListOf<Point>()
    for (p in points) {
        val last = out.lastOrNull()
        if (last == null || hypot(p.x - last.x, p.y - last.y) > eps) out.add(p)
    }
    return out
}

private fun polygonPoints(corners: List<Point>): List<Point> =
    corners + listOf(Point(corners[0].x, corners[0].y))

private fun ellipsePoints(cx: Double, cy: Double, rx: Double, ry: Double, count: Int = 40, rotation: Double = 0.0): List<Point> {
    val cs = cos(rotation)
    val sn = sin(rotation)
    val pts = mutableListOf<Point>()
    for (i in 0..count) {
        val a = -PI / 2 + (PI * 2 * i) / count
        val x = cos(a) * rx
        val y = sin(a) * ry
        pts.add(Point(cx + x * cs - y * sn, cy + x * sn + y * cs))
    }
    return pts
}

private fun resampleClosed(ring: List<Point>, count: Int): List<Point> {
    val seq = ring + listOf(ring[0])
    val cumulative = DoubleArray(seq.size)
    for (i in 1 until seq.size) cumulative[i] = cumulative[i - 1] + dist(seq[i - 1], seq[i])
    val total = cumulative.last()
    if (total <= 0) return List(count) { ring[0] }
    val out = mutableListOf<Point>()
    var seg = 0
    for (i in 0 until count) {
        val target = (total * i) / count
        while (seg < seq.size - 2 && cumulative[seg + 1] < target) seg++
        val a = seq[seg]
        val b = seq[seg + 1]
        val span = cumulative[seg + 1] - cumulative[seg]
        val t = if (span > 0) min(1.0, max(0.0, (target - cumulative[seg]) / span)) else 0.0
        out.add(Point(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t))
    }
    return out
}

private fun distToSegment(p: Point, a: Point, b: Point): Double {
    val dx = b.x - a.x
    val dy = b.y - a.y
    val len2 = dx * dx + dy * dy
    if (len2 < 1e-12) return hypot(p.x - a.x, p.y - a.y)
    val t = min(1.0, max(0.0, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2))
    return hypot(p.x - (a.x + dx * t), p.y - (a.y + dy * t))
}

private fun pointLineDistance(p: Point, a: Point, b: Point): Double {
    val dx = b.x - a.x
    val dy = b.y - a.y
    val len = hypot(dx, dy)
    if (len < 1e-9) return hypot(p.x - a.x, p.y - a.y)
    return abs(dy * p.x - dx * p.y + b.x * a.y - b.y * a.x) / len
}

private fun rdp(points: List<Point>, eps: Double): List<Point> {
    if (points.size <= 2) return points
    val a = points.first()
    val b = points.last()
    var maxDist = -1.0
    var index = 0
    for (i in 1 until points.size - 1) {
        val d = pointLineDistance(points[i], a, b)
        if (d > maxDist) {
            maxDist = d
            index = i
        }
    }
    if (maxDist <= eps) return listOf(a, b)
    val left = rdp(points.subList(0, index + 1), eps)
    val right = rdp(points.subList(index, points.size), eps)
    return left.dropLast(1) + right
}

private fun cornerAngle(prev: Point, cur: Point, next: Point): Double {
    val ax = prev.x - cur.x
    val ay = prev.y - cur.y
    val bx = next.x - cur.x
    val by = next.y - cur.y
    val la = hypot(ax, ay)
    val lb = hypot(bx, by)
    if (la < 1e-9 || lb < 1e-9) return PI
    val cosV = max(-1.0, min(1.0, (ax * bx + ay * by) / (la * lb)))
    return acos(cosV)
}

private fun removeNearDuplicates(corners: List<Point>, eps: Double): List<Point> {
    val out = mutableListOf<Point>()
    for (c in corners) {
        if (out.isEmpty() || dist(out.last(), c) > eps) out.add(c)
    }
    if (out.size > 1 && dist(out[0], out.last()) <= eps) out.removeAt(out.size - 1)
    return out
}

private fun removeCollinear(corners: List<Point>): List<Point> {
    val result = corners.toMutableList()
    var changed = true
    while (changed && result.size > 3) {
        changed = false
        var i = 0
        while (i < result.size) {
            val n = result.size
            val angle = cornerAngle(result[(i - 1 + n) % n], result[i], result[(i + 1) % n])
            if (angle > PI - 0.32) {
                result.removeAt(i)
                changed = true
                break
            }
            i++
        }
    }
    return result
}

private fun mergeClustered(corners: List<Point>, eps: Double): List<Point> {
    val merged = corners.toMutableList()
    var changed = true
    while (changed && merged.size > 3) {
        changed = false
        val n = merged.size
        var total = 0.0
        var shortest = 0
        var shortestLen = Double.POSITIVE_INFINITY
        for (i in 0 until n) {
            val d = dist(merged[i], merged[(i + 1) % n])
            total += d
            if (d < shortestLen) {
                shortestLen = d
                shortest = i
            }
        }
        if (shortestLen < max(eps * 1.9, total * 0.035)) {
            val a = merged[shortest]
            val b = merged[(shortest + 1) % n]
            val mid = Point((a.x + b.x) / 2, (a.y + b.y) / 2)
            if (shortest == n - 1) {
                merged[0] = mid
                merged.removeAt(n - 1)
            } else {
                merged[shortest] = mid
                merged.removeAt(shortest + 1)
            }
            changed = true
        }
    }
    return merged
}

private fun simplifyClosed(ring: List<Point>, eps: Double): List<Point> {
    val n = ring.size
    var far = 1
    var maxD = -1.0
    for (i in 1 until n) {
        val d = dist(ring[0], ring[i])
        if (d > maxD) {
            maxD = d
            far = i
        }
    }
    val firstChain = ring.subList(0, far + 1)
    val secondChain = ring.subList(far, ring.size) + listOf(ring[0])
    val a = rdp(firstChain, eps)
    val b = rdp(secondChain, eps)
    var merged = a.dropLast(1) + b.dropLast(1)
    merged = removeNearDuplicates(merged, max(1.4, eps * 0.25))
    merged = removeCollinear(merged)
    return mergeClustered(merged, eps)
}

private fun isConvex(corners: List<Point>): Boolean {
    val n = corners.size
    var signV = 0
    for (i in 0 until n) {
        val a = corners[i]
        val b = corners[(i + 1) % n]
        val c = corners[(i + 2) % n]
        val cross = (b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x)
        if (abs(cross) < 1e-6) continue
        val s = sign(cross).toInt()
        if (signV == 0) signV = s else if (s != signV) return false
    }
    return true
}

private fun meanDistanceToEdges(ring: List<Point>, corners: List<Point>): Double {
    var total = 0.0
    for (p in ring) {
        var best = Double.POSITIVE_INFINITY
        for (i in corners.indices) {
            val d = distToSegment(p, corners[i], corners[(i + 1) % corners.size])
            if (d < best) best = d
        }
        total += best
    }
    return total / ring.size.coerceAtLeast(1)
}

private fun recognizeLine(points: List<Point>): RecognizedShape? {
    if (points.size < 2) return null
    val first = points.first()
    val last = points.last()
    val chord = dist(first, last)
    if (chord < MIN_LINE) return null
    val dx = last.x - first.x
    val dy = last.y - first.y
    var path = 0.0
    var maxDev = 0.0
    var backwards = 0
    var prevT = Double.NEGATIVE_INFINITY
    for (i in points.indices) {
        val p = points[i]
        if (i > 0) path += dist(points[i - 1], p)
        val t = ((p.x - first.x) * dx + (p.y - first.y) * dy) / (chord * chord)
        maxDev = max(maxDev, pointLineDistance(p, first, last))
        if (t < prevT - 0.06) backwards++
        prevT = max(prevT, t)
    }
    if (path > chord * 1.04) return null
    if (maxDev > max(3.0, chord * 0.035)) return null
    if (backwards > 2) return null
    return RecognizedShape("line", listOf(Point(first.x, first.y), Point(last.x, last.y)))
}

private data class RadialProfile(val center: Point, val rms: Double, val values: List<Double>)

private fun radialProfile(ring: List<Point>, samples: Int = PROFILE_SAMPLES): RadialProfile? {
    val center = meanPoint(ring)
    val n = ring.size
    val raw = DoubleArray(samples)
    for (j in 0 until samples) {
        val angle = -PI + (PI * 2 * j) / samples
        val dirX = cos(angle)
        val dirY = sin(angle)
        var best = Double.POSITIVE_INFINITY
        for (i in 0 until n) {
            val a = ring[i]
            val b = ring[(i + 1) % n]
            val ax = a.x - center.x
            val ay = a.y - center.y
            val ex = b.x - a.x
            val ey = b.y - a.y
            val denom = dirX * ey - dirY * ex
            if (abs(denom) < 1e-12) continue
            val t = (ax * ey - ay * ex) / denom
            val u = (ax * dirY - ay * dirX) / denom
            if (t > 1e-4 && u >= -1e-4 && u <= 1 + 1e-4 && t < best) best = t
        }
        if (!best.isFinite()) return null
        raw[j] = best
    }
    var sum = 0.0
    for (r in raw) sum += r * r
    val rms = sqrt(sum / samples)
    if (!rms.isFinite() || rms < 1e-9) return null
    return RadialProfile(center, rms, raw.map { it / rms })
}

private const val STAR_RATIO = 0.42
private const val SPARKLE_RATIO = 0.36

private fun starVertices(points: Int, outer: Double, inner: Double): List<Point> {
    val total = points * 2
    val out = mutableListOf<Point>()
    for (i in 0 until total) {
        val angle = -PI / 2 + (PI * i) / points
        val r = if (i % 2 == 0) outer else inner
        out.add(Point(cos(angle) * r, sin(angle) * r))
    }
    return out
}

private fun heartRing(count: Int = 96): List<Point> {
    val pts = mutableListOf<Point>()
    for (i in 0 until count) {
        val t = (PI * 2 * i) / count
        val x = 16 * sin(t).pow(3)
        val y = -(13 * cos(t) - 5 * cos(2 * t) - 2 * cos(3 * t) - cos(4 * t))
        pts.add(Point(x, y))
    }
    return pts
}

private data class SpecialTemplate(
    val kind: String,
    val profile: List<Double>,
    val rms: Double,
    val corners: List<Point>? = null,
    val unitRing: List<Point>? = null,
    val ratio: Double? = null,
)

private fun buildTemplate(kind: String): SpecialTemplate {
    if (kind == "heart") {
        val dense = resampleClosed(heartRing(128), 240)
        val prof = radialProfile(dense)!!
        val unitRing = dense.map { Point((it.x - prof.center.x) / prof.rms, (it.y - prof.center.y) / prof.rms) }
        return SpecialTemplate(kind, prof.values, prof.rms, unitRing = unitRing)
    }
    val points = if (kind == "star") 5 else 4
    val ratio = if (kind == "star") STAR_RATIO else SPARKLE_RATIO
    val corners = starVertices(points, 1.0, ratio)
    val dense = resampleClosed(corners, 240)
    val prof = radialProfile(dense)!!
    return SpecialTemplate(kind, prof.values, prof.rms, corners = corners, ratio = ratio)
}

private val SPECIAL_TEMPLATES = listOf(buildTemplate("star"), buildTemplate("sparkle"), buildTemplate("heart"))
private val SPECIAL_THRESHOLDS = mapOf("star" to 0.15, "sparkle" to 0.17, "heart" to 0.135)

private fun bestShiftError(input: List<Double>, template: List<Double>): Pair<Double, Int> {
    val k = input.size
    var bestError = Double.POSITIVE_INFINITY
    var bestShift = 0
    for (shift in 0 until k) {
        var sum = 0.0
        for (j in 0 until k) {
            val d = input[j] - template[(j - shift + k) % k]
            sum += d * d
        }
        val error = sqrt(sum / k)
        if (error < bestError) {
            bestError = error
            bestShift = shift
        }
    }
    return bestError to bestShift
}

private fun rotatePoint(p: Point, angle: Double): Point {
    val c = cos(angle)
    val s = sin(angle)
    return Point(p.x * c - p.y * s, p.x * s + p.y * c)
}

private fun recognizeSpecial(ring: List<Point>): RecognizedShape? {
    val profile = radialProfile(ring) ?: return null
    var bestTemplate: SpecialTemplate? = null
    var bestError = Double.POSITIVE_INFINITY
    var bestShift = 0
    for (template in SPECIAL_TEMPLATES) {
        val (error, shift) = bestShiftError(profile.values, template.profile)
        if (error < bestError) {
            bestError = error
            bestShift = shift
            bestTemplate = template
        }
    }
    val template = bestTemplate ?: return null
    val threshold = SPECIAL_THRESHOLDS[template.kind] ?: return null
    if (bestError > threshold) return null
    val rotation = (bestShift * PI * 2) / PROFILE_SAMPLES
    if (template.kind == "heart" && template.unitRing != null) {
        val scale = profile.rms
        val pts = template.unitRing.map {
            val r = rotatePoint(it, rotation)
            Point(profile.center.x + r.x * scale, profile.center.y + r.y * scale)
        }
        return RecognizedShape("heart", polygonPoints(pts))
    }
    if (template.corners != null) {
        val scale = profile.rms / template.rms
        val ratio = template.ratio ?: 0.42
        val outer = template.corners.filterIndexed { index, _ -> index % 2 == 0 }
        val count = outer.size
        val pts = mutableListOf<Point>()
        for (i in 0 until count) {
            val baseAngle = atan2(template.corners[i * 2].y, template.corners[i * 2].x) + rotation
            pts.add(Point(profile.center.x + cos(baseAngle) * scale, profile.center.y + sin(baseAngle) * scale))
            val innerAngle = baseAngle + PI / count
            pts.add(Point(profile.center.x + cos(innerAngle) * scale * ratio, profile.center.y + sin(innerAngle) * scale * ratio))
        }
        return RecognizedShape(template.kind, polygonPoints(pts))
    }
    return null
}

private fun polygonRotation(corners: List<Point>, center: Point, sides: Int): Double {
    var cosSum = 0.0
    var sinSum = 0.0
    for (p in corners) {
        val angle = atan2(p.y - center.y, p.x - center.x)
        cosSum += cos(sides * angle)
        sinSum += sin(sides * angle)
    }
    return atan2(sinSum, cosSum) / sides
}

private fun regularPolygon(center: Point, radius: Double, sides: Int, rotation: Double): List<Point> {
    val pts = mutableListOf<Point>()
    for (i in 0 until sides) {
        val angle = rotation + (PI * 2 * i) / sides
        pts.add(Point(center.x + cos(angle) * radius, center.y + sin(angle) * radius))
    }
    return pts
}

private fun classifyQuad(corners: List<Point>): RecognizedShape? {
    if (corners.size < 4) return null
    val p0 = corners[0]
    val p1 = corners[1]
    val p2 = corners[2]
    val p3 = corners[3]
    val center = meanPoint(corners)
    val s0 = Point(p1.x - p0.x, p1.y - p0.y)
    val s1 = Point(p2.x - p1.x, p2.y - p1.y)
    val s2 = Point(p2.x - p3.x, p2.y - p3.y)
    val s3 = Point(p3.x - p0.x, p3.y - p0.y)
    val l0 = hypot(s0.x, s0.y)
    val l1 = hypot(s1.x, s1.y)
    val l2 = hypot(s2.x, s2.y)
    val l3 = hypot(s3.x, s3.y)
    if (min(min(l0, l1), min(l2, l3)) < 1e-6) return null
    val angles = listOf(cornerAngle(p3, p0, p1), cornerAngle(p0, p1, p2), cornerAngle(p1, p2, p3), cornerAngle(p2, p3, p0))
    val rightTol = (16 * PI) / 180

    if (angles.all { abs(it - PI / 2) <= rightTol }) {
        fun unit(v: Point): Point {
            val l = hypot(v.x, v.y).let { if (it == 0.0) 1.0 else it }
            return Point(v.x / l, v.y / l)
        }
        val u0 = unit(s0)
        val u2 = unit(s2)
        val u = unit(Point(u0.x + u2.x, u0.y + u2.y))
        val v0 = unit(s1)
        val v3 = unit(s3)
        var vx = v0.x + v3.x
        var vy = v0.y + v3.y
        val alongU = vx * u.x + vy * u.y
        vx -= u.x * alongU
        vy -= u.y * alongU
        val v = unit(Point(vx, vy))
        val sideU = (l0 + l2) / 2
        val sideV = (l1 + l3) / 2
        val ratio = sideU / sideV
        val isSquare = ratio >= 0.8 && ratio <= 1.25
        val a = if (isSquare) (sideU + sideV) / 2 else sideU
        val b = if (isSquare) (sideU + sideV) / 2 else sideV
        val hu = Point((u.x * a) / 2, (u.y * a) / 2)
        val hv = Point((v.x * b) / 2, (v.y * b) / 2)
        val pts = listOf(
            Point(center.x - hu.x - hv.x, center.y - hu.y - hv.y),
            Point(center.x + hu.x - hv.x, center.y + hu.y - hv.y),
            Point(center.x + hu.x + hv.x, center.y + hu.y + hv.y),
            Point(center.x - hu.x + hv.x, center.y - hu.y + hv.y),
        )
        return RecognizedShape(if (isSquare) "square" else "rect", polygonPoints(pts))
    }

    val maxL = max(max(l0, l1), max(l2, l3))
    val minL = min(min(l0, l1), min(l2, l3))
    val rhombusAngles = angles.all { it > (50 * PI) / 180 && it < (130 * PI) / 180 }
    if (maxL / minL <= 1.32 && rhombusAngles) {
        val axes = listOf(Point(0.0, -1.0), Point(1.0, 0.0), Point(0.0, 1.0), Point(-1.0, 0.0))
        val used = mutableSetOf<Int>()
        var axisAligned = true
        for (c in corners) {
            val dx = c.x - center.x
            val dy = c.y - center.y
            val len = hypot(dx, dy).let { if (it == 0.0) 1.0 else it }
            var bestAxis = -1
            var bestDot = -2.0
            for (k in axes.indices) {
                val dot = (dx / len) * axes[k].x + (dy / len) * axes[k].y
                if (dot > bestDot) {
                    bestDot = dot
                    bestAxis = k
                }
            }
            if (bestDot < cos((26 * PI) / 180) || bestAxis in used) {
                axisAligned = false
                break
            }
            used.add(bestAxis)
        }
        if (axisAligned) {
            val b = bounds(corners)
            val cx = (b.minX + b.maxX) / 2
            val cy = (b.minY + b.maxY) / 2
            return RecognizedShape(
                "diamond",
                polygonPoints(listOf(Point(cx, b.minY), Point(b.maxX, cy), Point(cx, b.maxY), Point(b.minX, cy))),
            )
        }
        return RecognizedShape("diamond", polygonPoints(corners))
    }

    fun parallel(a: Point, b: Point): Boolean {
        val la = hypot(a.x, a.y).let { if (it == 0.0) 1.0 else it }
        val lb = hypot(b.x, b.y).let { if (it == 0.0) 1.0 else it }
        return abs((a.x * b.x + a.y * b.y) / (la * lb)) >= cos((12 * PI) / 180)
    }
    val parallelA = parallel(s0, s2)
    val parallelB = parallel(s1, s3)
    if (parallelA && parallelB) {
        val e1 = Point((s0.x + s2.x) / 2, (s0.y + s2.y) / 2)
        val e2 = Point((s1.x + s3.x) / 2, (s1.y + s3.y) / 2)
        val a = Point(center.x - (e1.x + e2.x) / 2, center.y - (e1.y + e2.y) / 2)
        val b = Point(a.x + e1.x, a.y + e1.y)
        val c = Point(b.x + e2.x, b.y + e2.y)
        val d = Point(a.x + e2.x, a.y + e2.y)
        return RecognizedShape("parallelogram", polygonPoints(listOf(a, b, c, d)))
    }
    if (parallelA || parallelB) return RecognizedShape("trapezoid", polygonPoints(corners))
    return null
}

private val POLYGON_KINDS = mapOf(5 to "pentagon", 6 to "hexagon", 7 to "heptagon", 8 to "octagon")

private fun recognizePolygon(ring: List<Point>, diag: Double): RecognizedShape? {
    val epsilon = max(2.2, diag * 0.026)
    val corners = simplifyClosed(ring, epsilon)
    val n = corners.size
    if (n < 3 || n > 8) return null
    if (!isConvex(corners)) return null
    val angles = corners.mapIndexed { i, c -> cornerAngle(corners[(i + n - 1) % n], c, corners[(i + 1) % n]) }
    if (angles.any { it < 0.24 || it > PI - 0.12 }) return null
    val fit = meanDistanceToEdges(ring, corners)
    if (fit > diag * 0.05) return null

    if (n == 3) return RecognizedShape("triangle", polygonPoints(corners))
    if (n == 4) return classifyQuad(corners)

    val center = meanPoint(corners)
    val radii = corners.map { dist(it, center) }
    val avgRadius = radii.sum() / radii.size
    val spread = sqrt(radii.sumOf { (it - avgRadius) * (it - avgRadius) } / radii.size) / avgRadius
    val kind = POLYGON_KINDS[n] ?: return null
    if (spread < 0.14) {
        return RecognizedShape(kind, polygonPoints(regularPolygon(center, avgRadius, n, polygonRotation(corners, center, n))))
    }
    return RecognizedShape(kind, polygonPoints(corners))
}

private fun recognizeRotatedEllipse(ring: List<Point>): RecognizedShape? {
    val center = meanPoint(ring)
    var xx = 0.0
    var xy = 0.0
    var yy = 0.0
    for (p in ring) {
        val dx = p.x - center.x
        val dy = p.y - center.y
        xx += dx * dx
        xy += dx * dy
        yy += dy * dy
    }
    val angle = 0.5 * atan2(2 * xy, xx - yy)
    val cosA = cos(angle)
    val sinA = sin(angle)
    var minU = Double.POSITIVE_INFINITY
    var maxU = Double.NEGATIVE_INFINITY
    var minV = Double.POSITIVE_INFINITY
    var maxV = Double.NEGATIVE_INFINITY
    val local = ring.map { p ->
        val dx = p.x - center.x
        val dy = p.y - center.y
        val u = dx * cosA + dy * sinA
        val v = -dx * sinA + dy * cosA
        if (u < minU) minU = u
        if (u > maxU) maxU = u
        if (v < minV) minV = v
        if (v > maxV) maxV = v
        u to v
    }
    val cu = (minU + maxU) / 2
    val cv = (minV + maxV) / 2
    val ru = (maxU - minU) / 2
    val rv = (maxV - minV) / 2
    if (min(ru, rv) < MIN_SIDE / 2) return null
    var error = 0.0
    for ((u, v) in local) error += abs(hypot((u - cu) / ru, (v - cv) / rv) - 1)
    error /= local.size
    if (error > 0.11) return null
    val cx = center.x + cu * cosA - cv * sinA
    val cy = center.y + cu * sinA + cv * cosA
    val aspect = ru / rv
    if (aspect >= 0.8 && aspect <= 1.25) {
        val r = (ru + rv) / 2
        return RecognizedShape("circle", ellipsePoints(cx, cy, r, r))
    }
    return RecognizedShape("ellipse", ellipsePoints(cx, cy, ru, rv, 40, angle))
}

/**
 * Returns a clean shape when the stroke clearly looks like a line, polygon, circle,
 * ellipse, star or heart. Open curves, tiny marks and scribbles return null.
 */
fun recognizeShape(input: List<Point>): RecognizedShape? {
    val points = dedupeConsecutive(input.filter { it.x.isFinite() && it.y.isFinite() })
    if (points.size < 2) return null

    val line = recognizeLine(points)
    if (line != null) return line
    if (points.size < 6) return null

    var path = 0.0
    for (i in 1 until points.size) path += dist(points[i - 1], points[i])
    val b = bounds(points)
    if (min(b.w, b.h) < MIN_SIDE || path < MIN_PATH) return null

    val first = points.first()
    val last = points.last()
    val closure = dist(last, first)
    if (closure > 0.3 * min(b.w, b.h)) return null

    val cx = (b.minX + b.maxX) / 2
    val cy = (b.minY + b.maxY) / 2
    val rx = b.w / 2
    val ry = b.h / 2
    val diag = hypot(b.w, b.h)

    var radialError = 0.0
    val quadrants = mutableSetOf<Int>()
    for (p in points) {
        val dx = (p.x - cx) / rx
        val dy = (p.y - cy) / ry
        radialError += abs(hypot(dx, dy) - 1)
        val angle = atan2(dy, dx)
        quadrants.add(floor(((angle + PI) / (PI * 2)) * 4).toInt().mod(4))
    }
    radialError /= points.size

    val ring = resampleClosed(points, CLOSED_SAMPLES)

    val special = recognizeSpecial(ring)
    if (special != null) return special

    val polygon = recognizePolygon(ring, diag)
    if (polygon != null) return polygon

    if (radialError < 0.11 && quadrants.size >= 4) {
        val aspect = b.w / b.h
        if (aspect >= 0.8 && aspect <= 1.25) {
            val r = (rx + ry) / 2
            return RecognizedShape("circle", ellipsePoints(cx, cy, r, r))
        }
        return RecognizedShape("ellipse", ellipsePoints(cx, cy, rx, ry))
    }
    return recognizeRotatedEllipse(ring)
}
