package app.bestnotes.shared.bridge

import app.bestnotes.shared.data.BestNotesJson
import app.bestnotes.shared.data.LibraryCodec
import app.bestnotes.shared.data.LibraryMerge
import app.bestnotes.shared.ink.recognizeShape
import app.bestnotes.shared.model.Point
import app.bestnotes.shared.model.newId
import kotlinx.serialization.Serializable
import kotlinx.serialization.encodeToString

/** Result returned to Swift: merged library JSON plus number of pulled rows. */
class MergeOutcome(val json: String, val pulled: Int)

@Serializable
private data class ShapePointJson(val x: Double, val y: Double)

@Serializable
private data class ShapeJson(val kind: String, val points: List<ShapePointJson>)

/**
 * Entry point for the iOS app. It lets Swift use the shared Kotlin module for IDs,
 * library merge and shape recognition with simple string/primitive parameters.
 */
object SharedBridge {
    fun generateId(): String = newId()

    fun mergeLibraries(localJson: String, remoteJson: String): MergeOutcome {
        val local = LibraryCodec.decode(localJson)
        val remote = LibraryCodec.decode(remoteJson)
        val merged = LibraryMerge.merge(local, remote)
        return MergeOutcome(LibraryCodec.encode(merged.library), merged.pulled)
    }

    fun recognizeShapeJson(pointsJson: String): String? {
        val points = runCatching { BestNotesJson.decodeFromString<List<Point>>(pointsJson) }.getOrNull() ?: return null
        val shape = recognizeShape(points) ?: return null
        return BestNotesJson.encodeToString(
            ShapeJson(shape.kind, shape.points.map { ShapePointJson(it.x, it.y) }),
        )
    }
}
