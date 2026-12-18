package app.bestnotes.shared.ink

import app.bestnotes.shared.model.Point
import app.bestnotes.shared.model.RulerUnit
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.cos
import kotlin.math.max
import kotlin.math.min
import kotlin.math.round
import kotlin.math.sin

const val RULER_LENGTH = 900.0
const val RULER_THICKNESS = 104.0
const val RULER_PX_PER_MM = 1240.0 / 210.0
const val RULER_PX_PER_CM = RULER_PX_PER_MM * 10.0
const val RULER_PX_PER_IN = RULER_PX_PER_MM * 25.4

data class RulerGuide(
    val x: Double,
    val y: Double,
    val angle: Double = 0.0,
    val length: Double = RULER_LENGTH,
    val thickness: Double = RULER_THICKNESS,
    val unit: RulerUnit = RulerUnit.CM,
)

data class RulerAxes(val ux: Double, val uy: Double, val nx: Double, val ny: Double)

fun defaultRuler(pageW: Double, pageH: Double, unit: RulerUnit = RulerUnit.CM) = RulerGuide(
    x = pageW / 2.0,
    y = pageH * 0.34,
    angle = 0.0,
    length = min(RULER_LENGTH, pageW * 0.74),
    thickness = RULER_THICKNESS,
    unit = unit,
)

fun rulerAxes(ruler: RulerGuide) = RulerAxes(
    ux = cos(ruler.angle),
    uy = sin(ruler.angle),
    nx = sin(ruler.angle),
    ny = -cos(ruler.angle),
)

fun rulerContains(ruler: RulerGuide, p: Point, pad: Double = 0.0): Boolean {
    val a = rulerAxes(ruler)
    val dx = p.x - ruler.x
    val dy = p.y - ruler.y
    val along = dx * a.ux + dy * a.uy
    val normal = dx * a.nx + dy * a.ny
    return abs(along) <= ruler.length / 2.0 + pad && abs(normal) <= ruler.thickness / 2.0 + pad
}

fun rulerNearestEdge(ruler: RulerGuide, p: Point): String {
    val a = rulerAxes(ruler)
    val normal = (p.x - ruler.x) * a.nx + (p.y - ruler.y) * a.ny
    return if (normal >= 0) "top" else "bottom"
}

fun rulerEdgePoint(ruler: RulerGuide, p: Point, edge: String = "top", clampToLength: Boolean = true): Point {
    val a = rulerAxes(ruler)
    val dx = p.x - ruler.x
    val dy = p.y - ruler.y
    var along = dx * a.ux + dy * a.uy
    if (clampToLength) {
        val half = ruler.length / 2.0
        along = max(-half, min(half, along))
    }
    val side = (if (edge == "top") 1.0 else -1.0) * (ruler.thickness / 2.0)
    return Point(ruler.x + a.ux * along + a.nx * side, ruler.y + a.uy * along + a.ny * side)
}

/** Point on the ruler edge where a pen stroke is drawn, just outside the body. */
fun rulerSnapPoint(ruler: RulerGuide, p: Point, edge: String, brush: Boolean, width: Double): Point {
    val q = rulerEdgePoint(ruler, p, edge)
    val a = rulerAxes(ruler)
    val offset = (if (brush) 0.65 else 0.5) * width + 7.0
    val side = if (edge == "top") 1.0 else -1.0
    return Point(q.x + a.nx * offset * side, q.y + a.ny * offset * side)
}

fun clampRuler(ruler: RulerGuide, pageW: Double, pageH: Double): RulerGuide {
    val c = abs(cos(ruler.angle))
    val s = abs(sin(ruler.angle))
    val margin = 16.0
    val halfW = ruler.length / 2.0 * c + ruler.thickness / 2.0 * s + margin
    val halfH = ruler.length / 2.0 * s + ruler.thickness / 2.0 * c + margin
    val minX = min(halfW, pageW / 2.0)
    val maxX = max(pageW - halfW, pageW / 2.0)
    val minY = min(halfH, pageH / 2.0)
    val maxY = max(pageH - halfH, pageH / 2.0)
    return ruler.copy(x = max(minX, min(maxX, ruler.x)), y = max(minY, min(maxY, ruler.y)))
}

fun snapRulerAngle(angle: Double, tolerance: Double = 0.08): Double {
    val step = PI / 12.0
    val nearest = round(angle / step) * step
    return if (abs(angle - nearest) <= tolerance) nearest else angle
}

fun rulerAngleDegrees(ruler: RulerGuide): Double {
    val deg = (ruler.angle * 180.0 / PI) % 180.0
    val folded = if (deg < 0) deg + 180.0 else deg
    return round(folded * 10.0) / 10.0
}

fun rulerPxPerUnit(unit: RulerUnit): Double =
    if (unit == RulerUnit.IN) RULER_PX_PER_IN else RULER_PX_PER_CM
