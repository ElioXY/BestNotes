package app.bestnotes.shared.study

/**
 * Shared Pomodoro rules for Android, iOS and tests: customizable focus duration,
 * quick presets, clock formatting and the remaining-time progress bar.
 */
object Pomodoro {
    const val MIN_MINUTES = 5
    const val MAX_MINUTES = 180
    const val DEFAULT_MINUTES = 25
    const val STEP_MINUTES = 5

    /** Quick presets in minutes. Any other value between MIN and MAX can be chosen with the stepper. */
    val presets: List<Int> = listOf(5, 15, 25, 45, 60)

    fun clampMinutes(minutes: Int): Int = minutes.coerceIn(MIN_MINUTES, MAX_MINUTES)

    fun step(current: Int, delta: Int): Int = clampMinutes(current + delta)

    /** Formats seconds as MM:SS; durations of 100 minutes or more keep all their digits. */
    fun formatClock(seconds: Int): String {
        val safe = seconds.coerceAtLeast(0)
        val minutes = safe / 60
        val secs = safe % 60
        val mm = if (minutes < 10) "0$minutes" else minutes.toString()
        val ss = if (secs < 10) "0$secs" else secs.toString()
        return "$mm:$ss"
    }

    /** Remaining fraction (0..1) for the floating timer's progress bar. */
    fun remainingFraction(secondsLeft: Int, totalMinutes: Int): Float {
        val total = (clampMinutes(totalMinutes) * 60).coerceAtLeast(1)
        return secondsLeft.coerceIn(0, total).toFloat() / total.toFloat()
    }
}
