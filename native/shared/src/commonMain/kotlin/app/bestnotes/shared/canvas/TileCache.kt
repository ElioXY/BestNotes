package app.bestnotes.shared.canvas

import kotlin.math.floor
import kotlin.math.log2
import kotlin.math.pow

/** Key of a cached paper/PDF tile: position in the tile grid, zoom bucket and background identity. */
data class TileKey(val x: Int, val y: Int, val zoomBucket: Int, val backgroundKey: String)

/** A tile to rasterize or reuse: world rectangle plus the zoom bucket it was drawn for. */
data class TileSpec(
    val key: TileKey,
    val worldX: Double,
    val worldY: Double,
    val worldSize: Double,
    val scale: Double,
)

/** Quantizes zoom so small pinch changes reuse the same raster tiles. */
fun zoomBucket(zoom: Double, bucketsPerOctave: Int = 2): Int {
    val b = bucketsPerOctave.coerceAtLeast(1)
    return floor(log2(zoom.coerceAtLeast(0.01)) * b).toInt()
}

fun bucketZoom(bucket: Int, bucketsPerOctave: Int = 2): Double {
    val b = bucketsPerOctave.coerceAtLeast(1)
    return 2.0.pow(bucket.toDouble() / b)
}

/**
 * Tiles covering the visible part of the infinite canvas. Keys carry the zoom bucket and the
 * background key (paper, colour, PDF page...), so zooming or changing the template invalidates
 * them, while panning reuses cached tiles.
 */
fun planTiles(
    viewport: CanvasViewport,
    screenW: Double,
    screenH: Double,
    tileSize: Double,
    backgroundKey: String,
    maxTiles: Int = 24,
    bucketsPerOctave: Int = 2,
): List<TileSpec> {
    val ts = tileSize.coerceAtLeast(1.0)
    val bucket = zoomBucket(viewport.zoom, bucketsPerOctave)
    val scale = bucketZoom(bucket, bucketsPerOctave)
    val range = tileRangeFor(viewport.visibleWorld(screenW, screenH, padWorld = ts * 0.25), ts)
    val (cx, cy) = viewport.screenToWorld(screenW / 2.0, screenH / 2.0)
    val specs = ArrayList<TileSpec>()
    for (ty in range.fromY..range.toY) {
        for (tx in range.fromX..range.toX) {
            specs.add(TileSpec(TileKey(tx, ty, bucket, backgroundKey), tx * ts, ty * ts, ts, scale))
        }
    }
    return specs.sortedBy { spec ->
        val dx = spec.worldX + ts / 2.0 - cx
        val dy = spec.worldY + ts / 2.0 - cy
        dx * dx + dy * dy
    }.take(maxTiles.coerceAtLeast(1))
}

/**
 * Small LRU cache of rasterized tiles. Shared policy; each platform stores its own bitmap type.
 */
class TileCache<T>(maxEntries: Int = 24) {
    private val capacity = maxEntries.coerceAtLeast(1)
    private val values = HashMap<TileKey, T>()
    private val order = ArrayDeque<TileKey>()

    var hits: Int = 0
        private set
    var misses: Int = 0
        private set
    val size: Int get() = values.size

    fun get(key: TileKey): T? {
        val value = values[key]
        if (value != null) {
            hits++
            order.remove(key)
            order.addLast(key)
        } else {
            misses++
        }
        return value
    }

    fun put(key: TileKey, value: T) {
        if (key in values) order.remove(key)
        values[key] = value
        order.addLast(key)
        while (values.size > capacity && order.isNotEmpty()) {
            val oldest = order.removeFirst()
            values.remove(oldest)
        }
    }

    fun clear() {
        values.clear()
        order.clear()
    }
}
