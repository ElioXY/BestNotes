package app.bestnotes.shared.ink

import app.bestnotes.shared.model.InkStroke
import app.bestnotes.shared.model.PenStyle
import app.bestnotes.shared.model.Point
import app.bestnotes.shared.model.StrokeLineStyle
import kotlin.math.PI
import kotlin.math.hypot

enum class InputKind { FINGER, STYLUS, ERASER }

/** One raw pointer sample from the platform (finger, stylus or eraser). */
data class InputSample(
    val x: Double,
    val y: Double,
    val kind: InputKind = InputKind.FINGER,
    /** Normalized 0..1. Real pressure on a stylus; ignored for fingers (see [syntheticFingerPressure]). */
    val pressure: Double? = null,
    /** Radians from the surface normal (0 = upright, π/2 = flat). Stylus only. */
    val tilt: Double? = null,
    /** Event timestamp in milliseconds. */
    val timeMs: Long = 0L,
    /** Contact size normalized by the screen (Android `MotionEvent.getSize`); a palm is 0.15+. */
    val size: Double = 0.0,
)

/** Finger pressure from drawing speed (page units per millisecond) so finger ink feels alive. */
fun syntheticFingerPressure(speed: Double): Double {
    if (!speed.isFinite() || speed <= 0.0) return 0.62
    val fast = ((speed - 0.25) / 1.75).coerceIn(0.0, 1.0)
    return (0.62 - 0.17 * fast).coerceIn(0.45, 0.62)
}

data class PalmThresholds(
    /** Touches at least this large (0..1 of the screen) are a palm when no stylus is near. */
    val palmSize: Double = 0.16,
    /** Smaller threshold right after using the stylus (the hand rests while the pen writes). */
    val palmSizeNearStylus: Double = 0.06,
    /** How long the stylus keeps priority after its last sample. */
    val stylusMemoryMs: Long = 1200L,
)

/**
 * Palm rejection heuristic. It never blocks a normal finger stroke: it only rejects very
 * large contacts (a resting palm) and any extra pointer that lands while a stroke is active.
 */
fun isPalmTouch(
    sample: InputSample,
    stylusSeenAtMs: Long? = null,
    strokeInProgress: Boolean = false,
    thresholds: PalmThresholds = PalmThresholds(),
): Boolean {
    if (sample.kind != InputKind.FINGER) return false
    if (strokeInProgress) return true
    val nearStylus = stylusSeenAtMs != null &&
        sample.timeMs >= stylusSeenAtMs &&
        sample.timeMs - stylusSeenAtMs <= thresholds.stylusMemoryMs
    return if (nearStylus) sample.size >= thresholds.palmSizeNearStylus else sample.size >= thresholds.palmSize
}

/**
 * Speed-aware palm guard: a finger stroke is fine at any size below the palm threshold, but a
 * big contact that is also slow (resting hand) is rejected even when it stays under that threshold.
 * Fast large contacts and normal finger writing keep working.
 */
class PalmGuard(
    private val thresholds: PalmThresholds = PalmThresholds(),
    private val restingSpeed: Double = 0.35,
) {
    private var lastX = 0.0
    private var lastY = 0.0
    private var lastTime = 0L
    private var lastSize = 0.0
    private var hasLast = false

    fun reject(sample: InputSample, stylusSeenAtMs: Long? = null, strokeInProgress: Boolean = false): Boolean {
        val speed = if (hasLast && sample.timeMs > lastTime) {
            hypot(sample.x - lastX, sample.y - lastY) / (sample.timeMs - lastTime).toDouble()
        } else 0.0
        // Both the previous and the new contact must be palm-sized and slow.
        val resting = hasLast && speed < restingSpeed && minOf(sample.size, lastSize) >= thresholds.palmSize * 0.65
        lastX = sample.x
        lastY = sample.y
        lastTime = sample.timeMs
        lastSize = sample.size
        hasLast = true
        if (isPalmTouch(sample, stylusSeenAtMs, strokeInProgress, thresholds)) return true
        return sample.kind == InputKind.FINGER && resting
    }

    fun reset() {
        hasLast = false
        lastSize = 0.0
    }
}

/**
 * Builds a vector stroke from finger or stylus samples. It keeps every accepted point with
 * its pressure, optional tilt and timestamp, and derives a pressure value for fingers from
 * speed so finger writing gets the same width modulation as a pen.
 */
class InkStrokeBuilder(
    private val id: String,
    private val color: String,
    private val width: Double,
    private val tool: String = "pen",
    private val opacity: Double = 1.0,
    private val penStyle: PenStyle? = PenStyle.FOUNTAIN,
    private val pressureSensitivity: Double? = 0.8,
    private val lineStyle: StrokeLineStyle? = StrokeLineStyle.SOLID,
    private val minDistance: Double = 0.6,
    private val fingerPressureFromSpeed: Boolean = true,
) {
    private val points = ArrayList<Point>()
    private var smoothedSpeed = 0.0
    private var lastX = 0.0
    private var lastY = 0.0
    private var lastTime = 0L
    private var hasLast = false

    val size: Int get() = points.size

    fun points(): List<Point> = points.toList()

    fun add(sample: InputSample): Boolean {
        if (sample.kind == InputKind.ERASER) return false
        if (hasLast) {
            val dx = sample.x - lastX
            val dy = sample.y - lastY
            val dist = hypot(dx, dy)
            if (dist < minDistance) return false
            val dt = (sample.timeMs - lastTime).coerceAtLeast(0L)
            if (dt > 0) {
                val speed = dist / dt.toDouble()
                smoothedSpeed = if (smoothedSpeed <= 0.0) speed else smoothedSpeed * 0.65 + speed * 0.35
            }
        }
        val pressure = when (sample.kind) {
            InputKind.STYLUS -> (sample.pressure ?: 0.6).coerceIn(0.0, 1.0)
            InputKind.FINGER ->
                if (fingerPressureFromSpeed) syntheticFingerPressure(smoothedSpeed)
                else (sample.pressure ?: 0.6).coerceIn(0.0, 1.0)
            InputKind.ERASER -> 0.6
        }
        val point = Point(
            x = sample.x,
            y = sample.y,
            p = pressure,
            tilt = if (sample.kind == InputKind.STYLUS) sample.tilt?.coerceIn(0.0, PI / 2.0) else null,
            t = if (sample.timeMs > 0L) sample.timeMs else null,
        )
        points.add(point)
        lastX = sample.x
        lastY = sample.y
        lastTime = sample.timeMs
        hasLast = true
        return true
    }

    fun build(): InkStroke = InkStroke(
        id = id,
        tool = tool,
        color = color,
        width = width,
        opacity = opacity,
        points = points.toList(),
        penStyle = penStyle,
        pressureSensitivity = pressureSensitivity,
        lineStyle = lineStyle,
    )
}
