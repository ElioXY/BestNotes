package app.bestnotes.shared.ink

import app.bestnotes.shared.model.InkStroke
import app.bestnotes.shared.model.Point

/**
 * Vector pixel eraser. It removes the samples that fall inside the eraser capsule
 * (segment [from] → [to], radius [radius]) and splits each remaining run into its own
 * stroke. Strokes stay as vectors and untouched points keep their original values;
 * the first remaining run keeps the original stroke id so sync and selection stay stable.
 * Returns the same list instance when nothing was touched.
 */
fun eraseStrokesBySegment(
    strokes: List<InkStroke>,
    from: Point,
    to: Point,
    radius: Double,
    newId: () -> String,
): List<InkStroke> {
    val r = radius.coerceAtLeast(0.5)
    var changedAny = false
    val out = ArrayList<InkStroke>(strokes.size)
    for (stroke in strokes) {
        val pts = stroke.points
        if (pts.isEmpty()) {
            out.add(stroke)
            continue
        }
        val runs = ArrayList<List<Point>>()
        var current = ArrayList<Point>()
        var removed = false
        for (p in pts) {
            if (distanceToSegment(p, from, to) <= r) {
                removed = true
                if (current.isNotEmpty()) {
                    runs.add(current)
                    current = ArrayList()
                }
            } else {
                current.add(p)
            }
        }
        if (current.isNotEmpty()) runs.add(current)
        if (!removed) {
            out.add(stroke)
            continue
        }
        changedAny = true
        runs.forEachIndexed { index, run ->
            out.add(stroke.copy(id = if (index == 0) stroke.id else newId(), points = run))
        }
    }
    return if (changedAny) out else strokes
}
