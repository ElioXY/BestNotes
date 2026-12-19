package app.bestnotes.shared.model

import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable
import kotlin.random.Random

const val PAGE_W = 1240.0
const val PAGE_H = 1754.0

@Serializable
enum class PenStyle {
    @SerialName("fountain") FOUNTAIN,
    @SerialName("ballpoint") BALLPOINT,
    @SerialName("brush") BRUSH,
}

@Serializable
enum class StrokeLineStyle {
    @SerialName("solid") SOLID,
    @SerialName("dashed") DASHED,
    @SerialName("dotted") DOTTED,
}

@Serializable
enum class RulerUnit {
    @SerialName("cm") CM,
    @SerialName("in") IN,
}

@Serializable
enum class Tool {
    @SerialName("pen") PEN,
    @SerialName("highlighter") HIGHLIGHTER,
    @SerialName("tape") TAPE,
    @SerialName("eraser") ERASER,
    @SerialName("select") SELECT,
    @SerialName("text") TEXT,
    @SerialName("lasso") LASSO,
    @SerialName("image") IMAGE,
    @SerialName("laser") LASER,
}

@Serializable
enum class PaperStyle {
    @SerialName("blank") BLANK,
    @SerialName("ruled") RULED,
    @SerialName("narrow") NARROW,
    @SerialName("grid") GRID,
    @SerialName("dots") DOTS,
    @SerialName("music") MUSIC,
    @SerialName("cornell") CORNELL,
    @SerialName("graph") GRAPH,
}

@Serializable
enum class PaperColor {
    @SerialName("white") WHITE,
    @SerialName("ivory") IVORY,
    @SerialName("yellow") YELLOW,
    @SerialName("green") GREEN,
    @SerialName("dark") DARK,
}

@Serializable
enum class Orientation {
    @SerialName("portrait") PORTRAIT,
    @SerialName("landscape") LANDSCAPE,
}

@Serializable
enum class EraserMode {
    @SerialName("stroke") STROKE,
    @SerialName("pixel") PIXEL,
}

@Serializable
enum class ScrollDirection {
    @SerialName("vertical") VERTICAL,
    @SerialName("horizontal") HORIZONTAL,
}

@Serializable
enum class HandwritingFont {
    @SerialName("system") SYSTEM,
    @SerialName("hand") HAND,
    @SerialName("serif") SERIF,
    @SerialName("mono") MONO,
}

@Serializable
enum class AIProvider {
    @SerialName("openai") OPENAI,
    @SerialName("anthropic") ANTHROPIC,
    @SerialName("google") GOOGLE,
    @SerialName("openrouter") OPENROUTER,
    @SerialName("custom") CUSTOM,
}

@Serializable
enum class ThemeMode {
    @SerialName("system") SYSTEM,
    @SerialName("light") LIGHT,
    @SerialName("dark") DARK,
}

@Serializable
data class Point(
    val x: Double,
    val y: Double,
    val p: Double? = null,
    /** Stylus tilt in radians from the surface normal (0 = upright, π/2 = flat). Optional. */
    val tilt: Double? = null,
    /** Sample timestamp in milliseconds from the same clock as the stroke. Optional. */
    val t: Long? = null,
)

@Serializable
data class InkStroke(
    val id: String,
    val tool: String = "pen",
    val color: String,
    val width: Double,
    val opacity: Double = 1.0,
    val points: List<Point> = emptyList(),
    val pressures: List<Double>? = null,
    val penStyle: PenStyle? = null,
    val pressureSensitivity: Double? = null,
    val lineStyle: StrokeLineStyle? = null,
    /** Platform origin of converted ink (for example "ios" for PencilKit strokes). */
    val source: String? = null,
)

@Serializable
data class TextItem(
    val id: String,
    val x: Double,
    val y: Double,
    val width: Double,
    val text: String,
    val fontSize: Double,
    val color: String,
    val font: String = "system",
    val bold: Boolean? = null,
    val italic: Boolean? = null,
)

@Serializable
data class ImageItem(
    val id: String,
    val x: Double,
    val y: Double,
    val width: Double,
    val height: Double,
    val src: String,
    val audio: String? = null,
)

@Serializable
data class StickerItem(
    val id: String,
    val x: Double,
    val y: Double,
    val emoji: String,
    val size: Double,
)

@Serializable
data class AudioRecording(
    val id: String,
    val title: String,
    val dataUrl: String,
    val duration: Double,
    val createdAt: Long,
)

@Serializable
data class RemovedStroke(val stroke: InkStroke, val index: Int)

@Serializable
data class MoveEntry(val id: String, val before: List<Point>, val after: List<Point>)

@Serializable
data class StrokeHistoryEntry(
    val add: List<InkStroke>? = null,
    val remove: List<RemovedStroke>? = null,
    val move: List<MoveEntry>? = null,
)

@Serializable
sealed interface CoverStyle {
    @Serializable
    @SerialName("solid")
    data class Solid(val color: String) : CoverStyle

    @Serializable
    @SerialName("gradient")
    data class Gradient(val from: String, val to: String) : CoverStyle

    @Serializable
    @SerialName("pattern")
    data class Pattern(val color: String, val pattern: String) : CoverStyle

    @Serializable
    @SerialName("image")
    data class Image(val src: String) : CoverStyle
}

@Serializable
data class Page(
    val id: String,
    val kind: String = "note",
    val paper: PaperStyle = PaperStyle.RULED,
    val background: PaperColor = PaperColor.WHITE,
    val orientation: Orientation = Orientation.PORTRAIT,
    val strokes: List<InkStroke> = emptyList(),
    val texts: List<TextItem> = emptyList(),
    val images: List<ImageItem> = emptyList(),
    val stickers: List<StickerItem> = emptyList(),
    val recordings: List<AudioRecording>? = null,
    val history: List<StrokeHistoryEntry>? = null,
    val future: List<StrokeHistoryEntry>? = null,
    val typed: String? = null,
    val pdfId: String? = null,
    val pdfPage: Int? = null,
    val rotation: Int? = null,
    val extended: Boolean? = null,
    val createdAt: Long = 0L,
    val updatedAt: Long = 0L,
    /** Native PencilKit drawing (base64) used by the iOS app. */
    val pencilData: String? = null,
    val pencilWidth: Double? = null,
    val pencilHeight: Double? = null,
)

@Serializable
data class Notebook(
    val id: String,
    val title: String,
    val cover: CoverStyle = CoverStyle.Solid("#F2C94C"),
    val favorite: Boolean = false,
    val folderId: String? = null,
    val createdAt: Long = 0L,
    val updatedAt: Long = 0L,
    val lastOpenedAt: Long = 0L,
    val pageIds: List<String> = emptyList(),
    val pdfOutline: List<PdfOutlineEntry>? = null,
    /** Free infinite canvas per notebook instead of fixed pages (paged mode is the default). */
    val infiniteCanvas: Boolean = false,
)

@Serializable
data class PdfOutlineEntry(val title: String, val page: Int)

@Serializable
data class Folder(
    val id: String,
    val name: String,
    val parentId: String? = null,
    val createdAt: Long = 0L,
    val updatedAt: Long = 0L,
)

@Serializable
data class PdfFile(
    val id: String,
    val name: String,
    val size: Long,
    val pageCount: Int,
    val updatedAt: Long = 0L,
)

@Serializable
data class StudyTask(
    val id: String,
    val title: String,
    val dueAt: Long? = null,
    val done: Boolean = false,
    val createdAt: Long = 0L,
    val doneAt: Long? = null,
)

@Serializable
data class Tombstones(
    val notebooks: Map<String, Long> = emptyMap(),
    val pages: Map<String, Long> = emptyMap(),
    val folders: Map<String, Long> = emptyMap(),
    val pdfs: Map<String, Long> = emptyMap(),
)

@Serializable
data class Library(
    val notebooks: Map<String, Notebook> = emptyMap(),
    val pages: Map<String, Page> = emptyMap(),
    val folders: Map<String, Folder> = emptyMap(),
    val pdfs: Map<String, PdfFile> = emptyMap(),
    val deleted: Tombstones = Tombstones(),
)

@Serializable
data class ToolbarSettings(
    val tools: List<String> = listOf(
        "pen", "highlighter", "eraser", "laser", "ruler", "text",
        "lasso", "select", "tape", "image", "sticker", "camera",
    ),
)

@Serializable
data class CustomColors(
    val pen: List<String> = emptyList(),
    val highlighter: List<String> = emptyList(),
)

@Serializable
data class AiSettings(
    val provider: AIProvider = AIProvider.OPENAI,
    val apiKey: String = "",
    val model: String = "gpt-4o-mini",
    val baseUrl: String = "",
    val systemPrompt: String = "",
    val language: String = "es",
)

@Serializable
data class SyncSettings(
    val enabled: Boolean = false,
    val serverUrl: String = "",
    val email: String = "",
    val sessionToken: String = "",
    val deviceId: String = "",
    val deviceName: String = "Este dispositivo",
    val lastSyncedAt: Long = 0L,
    val autoSync: Boolean = true,
)

@Serializable
data class Settings(
    val theme: ThemeMode = ThemeMode.SYSTEM,
    val penColor: String = "#241C14",
    val penWidth: Double = 2.4,
    val penStyle: PenStyle = PenStyle.FOUNTAIN,
    val penPressure: Double = 0.8,
    val penStabilization: Double = 0.2,
    val penLineStyle: StrokeLineStyle = StrokeLineStyle.SOLID,
    val rulerUnit: RulerUnit = RulerUnit.CM,
    val highlighterColor: String = "#FFE45C",
    val highlighterWidth: Double = 18.0,
    val paper: PaperStyle = PaperStyle.RULED,
    val paperColor: PaperColor = PaperColor.WHITE,
    val tool: Tool = Tool.PEN,
    val eraserMode: EraserMode = EraserMode.STROKE,
    val palmRejection: Boolean = true,
    val laserPointer: Boolean = false,
    val autoAdvance: Boolean = false,
    val scrollDirection: ScrollDirection = ScrollDirection.VERTICAL,
    val showPageNumbers: Boolean = true,
    val shapeRecognition: Boolean = true,
    val enableTape: Boolean = true,
    val enableLasso: Boolean = true,
    val handwritingFont: HandwritingFont = HandwritingFont.HAND,
    val toolbar: ToolbarSettings = ToolbarSettings(),
    val customColors: CustomColors = CustomColors(),
    val ai: AiSettings = AiSettings(),
    val sync: SyncSettings = SyncSettings(),
    /** High contrast theme (pure black/white with a strong accent). */
    val highContrast: Boolean = false,
    /** UI language code: "es" or "en". */
    val language: String = "es",
    /** First-run tutorial already shown. */
    val onboardingSeen: Boolean = false,
)

val DEFAULT_SETTINGS = Settings()

val PALETTE = listOf(
    "#1C1C1E", "#FFFFFF", "#FF3B30", "#FF9500", "#FFCC00", "#34C759", "#00C7BE",
    "#007AFF", "#5856D6", "#AF52DE", "#FF2D55", "#A2845E", "#8E8E93",
)

val HIGHLIGHTERS = listOf("#FFE45C", "#A8F0A0", "#9EE6FF", "#FFB3D1", "#FFC58A", "#D3B8FF")

val PEN_COLORS = listOf("#241C14") + PALETTE.filter { it != "#1C1C1E" } +
    listOf("#FFD60A", "#64D2FF", "#BF5AF2", "#30D158")

val INK_COLOR = "#241C14"

/** UUID v4 string without platform dependencies. */
fun newId(): String {
    val bytes = ByteArray(16)
    Random.nextBytes(bytes)
    bytes[6] = ((bytes[6].toInt() and 0x0f) or 0x40).toByte()
    bytes[8] = ((bytes[8].toInt() and 0x3f) or 0x80).toByte()
    val hex = "0123456789abcdef"
    val out = StringBuilder(36)
    for (i in bytes.indices) {
        if (i == 4 || i == 6 || i == 8 || i == 10) out.append('-')
        val v = bytes[i].toInt() and 0xff
        out.append(hex[v ushr 4]).append(hex[v and 0x0f])
    }
    return out.toString()
}

fun pageSize(orientation: Orientation): Pair<Double, Double> =
    if (orientation == Orientation.LANDSCAPE) PAGE_H to PAGE_W else PAGE_W to PAGE_H
