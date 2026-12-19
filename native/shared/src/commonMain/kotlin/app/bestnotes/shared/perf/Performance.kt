package app.bestnotes.shared.perf

enum class DeviceTier { LOW, MEDIUM, HIGH }

/**
 * Rendering budget derived from the device. When the hardware is tight the app drops
 * decorative effects (shadows, extra paper detail, animations) before touching ink latency.
 */
data class QualityProfile(
    val tier: DeviceTier,
    val animations: Boolean,
    val shadows: Boolean,
    val paperTexture: Boolean,
    val maxUndo: Int,
    val tileSize: Double,
    val shapeRecognition: Boolean,
    /** Raster tile cache for the infinite canvas background; off on low-end devices. */
    val tileCache: Boolean,
)

fun qualityFor(ramMb: Int, lowRamDevice: Boolean, cpuCores: Int, refreshHz: Int = 60): QualityProfile {
    val tier = when {
        lowRamDevice || (ramMb in 1..2999) || cpuCores <= 4 -> DeviceTier.LOW
        ramMb < 6144 || refreshHz < 90 -> DeviceTier.MEDIUM
        else -> DeviceTier.HIGH
    }
    return when (tier) {
        DeviceTier.LOW -> QualityProfile(
            tier = tier,
            animations = false,
            shadows = false,
            paperTexture = false,
            maxUndo = 20,
            tileSize = 512.0,
            shapeRecognition = false,
            tileCache = false,
        )
        DeviceTier.MEDIUM -> QualityProfile(
            tier = tier,
            animations = true,
            shadows = true,
            paperTexture = false,
            maxUndo = 40,
            tileSize = 512.0,
            shapeRecognition = true,
            tileCache = true,
        )
        DeviceTier.HIGH -> QualityProfile(
            tier = tier,
            animations = true,
            shadows = true,
            paperTexture = true,
            maxUndo = 80,
            tileSize = 768.0,
            shapeRecognition = true,
            tileCache = true,
        )
    }
}
