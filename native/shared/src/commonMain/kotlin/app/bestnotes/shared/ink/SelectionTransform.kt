package app.bestnotes.shared.ink

import app.bestnotes.shared.model.InkStroke
import app.bestnotes.shared.model.Point
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.cos
import kotlin.math.sin

/**
 * Affine transform around ([pivotX], [pivotY]): scale, then rotate, then translate.
 * Pressure, tilt and timestamps are kept; stroke width scales with [scale].
 */
data class StrokeTransform(
    val translateX: Double = 0.0,
    val translateY: Double = 0.0,
    val scale: Double = 1.0,
    val rotationRadians: Double = 0.0,
    val pivotX: Double = 0.0,
    val pivotY: Double = 0.0,
) {
    fun apply(p: Point): Point {
        val dx = (p.x - pivotX) * scale
        val dy = (p.y - pivotY) * scale
        val c = cos(rotationRadians)
        val s = sin(rotationRadians)
        return Point(
            x = pivotX + dx * c - dy * s + translateX,
            y = pivotY + dx * s + dy * c + translateY,
            p = p.p,
            tilt = p.tilt,
            t = p.t,
        )
    }
}

/** Applies [transform] to the selected strokes only. */
fun transformStrokes(
    strokes: List<InkStroke>,
    ids: Set<String>,
    transform: StrokeTransform,
    minWidth: Double = 0.75,
): List<InkStroke> = strokes.map { stroke ->
    if (stroke.id !in ids) {
        stroke
    } else {
        stroke.copy(
            points = stroke.points.map(transform::apply),
            width = (stroke.width * abs(transform.scale)).coerceAtLeast(minWidth),
        )
    }
}

fun translateStrokes(strokes: List<InkStroke>, ids: Set<String>, dx: Double, dy: Double): List<InkStroke> =
    transformStrokes(strokes, ids, StrokeTransform(translateX = dx, translateY = dy))

fun rotateStrokes(
    strokes: List<InkStroke>,
    ids: Set<String>,
    radians: Double,
    pivotX: Double,
    pivotY: Double,
): List<InkStroke> = transformStrokes(
    strokes,
    ids,
    StrokeTransform(rotationRadians = radians, pivotX = pivotX, pivotY = pivotY),
)

fun scaleStrokes(
    strokes: List<InkStroke>,
    ids: Set<String>,
    factor: Double,
    pivotX: Double,
    pivotY: Double,
): List<InkStroke> = transformStrokes(
    strokes,
    ids,
    StrokeTransform(scale = factor.coerceAtLeast(0.05), pivotX = pivotX, pivotY = pivotY),
)

val QUARTER_TURN = PI / 2.0
