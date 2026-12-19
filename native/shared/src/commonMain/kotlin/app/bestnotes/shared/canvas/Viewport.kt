package app.bestnotes.shared.canvas

import app.bestnotes.shared.ink.Bounds
import app.bestnotes.shared.ink.strokeBounds
import app.bestnotes.shared.model.InkStroke
import kotlin.math.floor

/**
 * Viewport of the infinite canvas. World units are page units (same coordinates as
 * paged notebooks), screen units are pixels of the canvas view.
 */
data class CanvasViewport(
    val offsetX: Double = 0.0,
    val offsetY: Double = 0.0,
    val zoom: Double = 1.0,
) {
    fun screenToWorld(sx: Double, sy: Double): Pair<Double, Double> =
        ((sx - offsetX) / zoom) to ((sy - offsetY) / zoom)

    fun worldToScreen(wx: Double, wy: Double): Pair<Double, Double> =
        (wx * zoom + offsetX) to (wy * zoom + offsetY)

    fun panBy(dxScreen: Double, dyScreen: Double): CanvasViewport =
        copy(offsetX = offsetX + dxScreen, offsetY = offsetY + dyScreen)

    /** Zooms keeping the world point under (pivotX, pivotY) fixed on screen. */
    fun zoomAt(
        pivotX: Double,
        pivotY: Double,
        factor: Double,
        minZoom: Double = 0.25,
        maxZoom: Double = 5.0,
    ): CanvasViewport {
        val next = (zoom * factor).coerceIn(minZoom, maxZoom)
        val (wx, wy) = screenToWorld(pivotX, pivotY)
        return copy(zoom = next, offsetX = pivotX - wx * next, offsetY = pivotY - wy * next)
    }

    /** World rectangle visible in a screen of [width] x [height] pixels, padded in world units. */
    fun visibleWorld(width: Double, height: Double, padWorld: Double = 0.0): Bounds {
        val (x0, y0) = screenToWorld(0.0, 0.0)
        val (x1, y1) = screenToWorld(width, height)
        return Bounds(x0 - padWorld, y0 - padWorld, (x1 - x0) + padWorld * 2, (y1 - y0) + padWorld * 2)
    }

    /** Zooms and pans so the world rectangle [worldW] x [worldH] fits centered in the screen. */
    fun fit(worldW: Double, worldH: Double, width: Double, height: Double, margin: Double = 0.92): CanvasViewport {
        if (worldW <= 0.0 || worldH <= 0.0 || width <= 0.0 || height <= 0.0) return this
        val z = (minOf(width / worldW, height / worldH) * margin).coerceIn(0.25, 5.0)
        return CanvasViewport(
            offsetX = (width - worldW * z) / 2.0,
            offsetY = (height - worldH * z) / 2.0,
            zoom = z,
        )
    }
}

/** Tile indices that cover a world rectangle; used for culling and raster cache keys. */
data class TileRange(val fromX: Int, val toX: Int, val fromY: Int, val toY: Int) {
    val count: Int get() = (toX - fromX + 1).coerceAtLeast(0) * (toY - fromY + 1).coerceAtLeast(0)
}

fun tileRangeFor(rect: Bounds, tileSize: Double): TileRange {
    val ts = tileSize.coerceAtLeast(1.0)
    return TileRange(
        fromX = floor(rect.x / ts).toInt(),
        fromY = floor(rect.y / ts).toInt(),
        toX = floor((rect.x + rect.w) / ts).toInt(),
        toY = floor((rect.y + rect.h) / ts).toInt(),
    )
}

/** Strokes whose bounds intersect [rect]; everything else is skipped while drawing. */
fun visibleStrokes(strokes: List<InkStroke>, rect: Bounds, activeId: String? = null): List<InkStroke> =
    strokes.filter { stroke ->
        if (stroke.id == activeId) {
            true
        } else {
            val b = strokeBounds(stroke)
            b.x <= rect.x + rect.w && b.x + b.w >= rect.x && b.y <= rect.y + rect.h && b.y + b.h >= rect.y
        }
    }
