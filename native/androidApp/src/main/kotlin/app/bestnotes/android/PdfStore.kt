package app.bestnotes.android

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Rect
import android.graphics.RectF
import android.graphics.Typeface
import android.graphics.pdf.PdfDocument
import android.graphics.pdf.PdfRenderer
import android.net.Uri
import android.os.ParcelFileDescriptor
import android.provider.OpenableColumns
import androidx.core.content.FileProvider
import app.bestnotes.shared.model.ImageItem
import app.bestnotes.shared.model.InkStroke
import app.bestnotes.shared.model.Page
import app.bestnotes.shared.model.Page as NotePage
import app.bestnotes.shared.model.PaperColor
import app.bestnotes.shared.model.PaperStyle
import app.bestnotes.shared.model.PenStyle
import app.bestnotes.shared.model.TextItem
import java.io.File
import java.io.FileOutputStream
import java.util.Base64
import kotlin.math.max

data class PdfImportInfo(val id: String, val name: String, val size: Long, val pageCount: Int)

class PdfStore(private val context: Context) {
    private val dir = File(context.filesDir, "pdfs").apply { mkdirs() }

    fun fileFor(id: String): File = File(dir, "$id.pdf")

    fun saveBytes(id: String, bytes: ByteArray) {
        dir.mkdirs()
        fileFor(id).writeBytes(bytes)
    }

    fun has(id: String): Boolean = fileFor(id).exists()

    fun readBytes(id: String): ByteArray? = runCatching { fileFor(id).takeIf { it.exists() }?.readBytes() }.getOrNull()

    fun countPages(id: String): Int {
        val file = fileFor(id)
        if (!file.exists()) return 0
        return runCatching {
            ParcelFileDescriptor.open(file, ParcelFileDescriptor.MODE_READ_ONLY).use { fd ->
                PdfRenderer(fd).use { it.pageCount }
            }
        }.getOrElse { 0 }
    }

    fun importFromUri(uri: Uri, id: String): PdfImportInfo? {
        val resolver = context.contentResolver
        var name = "Documento.pdf"
        var size = 0L
        runCatching {
            resolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE), null, null, null)?.use { c ->
                if (c.moveToFirst()) {
                    val ni = c.getColumnIndex(OpenableColumns.DISPLAY_NAME)
                    val si = c.getColumnIndex(OpenableColumns.SIZE)
                    if (ni >= 0) name = c.getString(ni) ?: name
                    if (si >= 0) size = c.getLong(si)
                }
            }
        }
        val bytes = runCatching { resolver.openInputStream(uri)?.use { it.readBytes() } }.getOrNull() ?: return null
        if (bytes.isEmpty()) return null
        saveBytes(id, bytes)
        val pages = countPages(id)
        if (pages <= 0) {
            fileFor(id).delete()
            return null
        }
        return PdfImportInfo(id, name, if (size > 0) size else bytes.size.toLong(), pages)
    }

    fun renderPage(id: String, pageIndex: Int, maxWidth: Int = 1600): Bitmap? {
        val file = fileFor(id)
        if (!file.exists()) return null
        return runCatching {
            ParcelFileDescriptor.open(file, ParcelFileDescriptor.MODE_READ_ONLY).use { fd ->
                PdfRenderer(fd).use { renderer ->
                    if (pageIndex !in 0 until renderer.pageCount) return null
                    renderer.openPage(pageIndex).use { page ->
                        val ratio = page.height.toFloat() / page.width.toFloat().coerceAtLeast(1f)
                        val w = maxWidth.coerceAtLeast(200)
                        val h = max(1, (w * ratio).toInt())
                        val bitmap = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888)
                        Canvas(bitmap).drawColor(Color.WHITE)
                        page.render(bitmap, null, null, PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY)
                        bitmap
                    }
                }
            }
        }.getOrNull()
    }

    /** Export a notebook to a real PDF file in cache/exports. */
    fun exportNotebookPdf(title: String, pages: List<NotePage>, includePdfBackground: Boolean = true): File {
        val outDir = File(context.cacheDir, "exports").apply { mkdirs() }
        val safe = title.replace(Regex("[\\\\/:*?\"<>|]+"), "-").trim().take(80).ifEmpty { "Cuaderno" }
        val outFile = File(outDir, "$safe.pdf")
        val document = PdfDocument()
        val pageW = 595.28f
        val pageH = 841.89f
        pages.forEachIndexed { index, page ->
            val landscape = page.orientation == app.bestnotes.shared.model.Orientation.LANDSCAPE
            val w = if (landscape) pageH else pageW
            val h = if (landscape) pageW else pageH
            val info = PdfDocument.PageInfo.Builder(w.toInt(), h.toInt(), index + 1).create()
            val pdfPage = document.startPage(info)
            drawExportedPage(pdfPage.canvas, page, w, h, includePdfBackground)
            document.finishPage(pdfPage)
        }
        document.writeTo(outFile.outputStream())
        document.close()
        return outFile
    }

    /** Export one page as a PNG image in cache/exports (same drawing as the PDF export). */
    fun exportPagePng(title: String, page: NotePage, pageIndex: Int = 0): File {
        val spec = app.bestnotes.shared.data.ExportFormat.pngSpec(
            title,
            pageIndex,
            landscape = page.orientation == app.bestnotes.shared.model.Orientation.LANDSCAPE,
        )
        val bitmap = Bitmap.createBitmap(spec.width, spec.height, Bitmap.Config.ARGB_8888)
        val canvas = Canvas(bitmap)
        drawExportedPage(canvas, page, spec.width.toFloat(), spec.height.toFloat(), true)
        val outDir = File(context.cacheDir, "exports").apply { mkdirs() }
        val file = File(outDir, spec.fileName)
        FileOutputStream(file).use { bitmap.compress(Bitmap.CompressFormat.PNG, 100, it) }
        bitmap.recycle()
        return file
    }

    private fun drawExportedPage(canvas: Canvas, page: NotePage, w: Float, h: Float, includePdf: Boolean) {
        val landscape = page.orientation == app.bestnotes.shared.model.Orientation.LANDSCAPE
        val sourceW = if (landscape) 1754f else 1240f
        val scale = w / sourceW
        val pdfDrawn = page.kind == "pdf" && includePdf && page.pdfId != null
        if (pdfDrawn) {
            val bmp = renderPage(page.pdfId!!, page.pdfPage ?: 0, 1600)
            if (bmp != null) {
                canvas.drawBitmap(bmp, null, RectF(0f, 0f, w, h), Paint(Paint.ANTI_ALIAS_FLAG or Paint.FILTER_BITMAP_FLAG))
            } else {
                canvas.drawColor(Color.WHITE)
            }
        } else {
            canvas.drawColor(paperBg(page.background))
            if (page.kind != "pdf") drawPaperLines(canvas, page.paper, w, h, scale)
        }
        drawStrokes(canvas, page.strokes, scale, h)
        drawImages(canvas, page.images, scale, h)
        drawTexts(canvas, page.texts, scale, h)
        if (page.kind == "text") drawTypedText(canvas, page.typed.orEmpty(), w, h, scale)
        val stickerPaint = Paint(Paint.ANTI_ALIAS_FLAG)
        for (s in page.stickers) {
            stickerPaint.textSize = (s.size * scale).toFloat()
            canvas.drawText(s.emoji, (s.x * scale).toFloat(), ((s.y + s.size) * scale).toFloat(), stickerPaint)
        }
    }

    private fun paperBg(color: PaperColor): Int = when (color) {
        PaperColor.WHITE -> Color.WHITE
        PaperColor.IVORY -> Color.rgb(251, 247, 238)
        PaperColor.YELLOW -> Color.rgb(255, 246, 204)
        PaperColor.GREEN -> Color.rgb(232, 244, 234)
        PaperColor.DARK -> Color.rgb(31, 34, 38)
    }

    private fun drawPaperLines(canvas: Canvas, paper: PaperStyle, w: Float, h: Float, scale: Float) {
        val paint = Paint(Paint.ANTI_ALIAS_FLAG).apply { strokeWidth = max(0.6f, 1.6f * scale) }
        paint.color = Color.rgb(201, 217, 238)
        val margin = Paint(paint).apply { color = Color.rgb(229, 115, 115) }
        when (paper) {
            PaperStyle.BLANK -> Unit
            PaperStyle.RULED, PaperStyle.NARROW, PaperStyle.CORNELL -> {
                val step = if (paper == PaperStyle.NARROW) 40f else 58f
                var y = 190f
                while (y < 1754f) {
                    canvas.drawLine(0f, y * scale, 1240f * scale, y * scale, paint)
                    y += step
                }
                canvas.drawLine(86f * scale, 0f, 86f * scale, h, margin)
                if (paper == PaperStyle.CORNELL) {
                    canvas.drawLine(92f * scale, 0f, 92f * scale, h, margin)
                    canvas.drawLine(455f * scale, 230f * scale, 455f * scale, h, paint)
                }
            }
            PaperStyle.GRID, PaperStyle.GRAPH -> {
                val step = if (paper == PaperStyle.GRAPH) 36f else 58f
                var x = 0f
                while (x < 1240f) { canvas.drawLine(x * scale, 0f, x * scale, h, paint); x += step }
                var y = 0f
                while (y < 1754f) { canvas.drawLine(0f, y * scale, w, y * scale, paint); y += step }
            }
            PaperStyle.DOTS -> {
                val dot = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = paint.color }
                var y = 60f
                while (y < 1754f) {
                    var x = 60f
                    while (x < 1240f) { canvas.drawCircle(x * scale, y * scale, 2.6f * scale, dot); x += 58f }
                    y += 58f
                }
            }
            PaperStyle.MUSIC -> {
                var top = 160f
                while (top + 56f < 1754f) {
                    for (i in 0..4) {
                        val y = top + i * 14f
                        canvas.drawLine(70f * scale, y * scale, w - 70f * scale, y * scale, paint)
                    }
                    top += 170f
                }
            }
        }
    }

    private fun drawStrokes(canvas: Canvas, strokes: List<InkStroke>, scale: Float, h: Float) {
        for (stroke in strokes) {
            val pts = stroke.points
            if (pts.isEmpty()) continue
            val paint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                color = parseHex(stroke.color)
                alpha = (stroke.opacity.coerceIn(0.0, 1.0) * 255).toInt()
                strokeWidth = max(0.5f, (stroke.width * scale).toFloat())
                style = Paint.Style.STROKE
                strokeCap = Paint.Cap.ROUND
                strokeJoin = Paint.Join.ROUND
                if (stroke.tool == "highlighter") alpha = 96
            }
            if (pts.size == 1) {
                val dot = Paint(paint).apply { style = Paint.Style.FILL }
                canvas.drawCircle((pts[0].x * scale).toFloat(), (pts[0].y * scale).toFloat(), paint.strokeWidth / 2f, dot)
                continue
            }
            val path = android.graphics.Path()
            path.moveTo((pts[0].x * scale).toFloat(), (pts[0].y * scale).toFloat())
            for (i in 1 until pts.size) path.lineTo((pts[i].x * scale).toFloat(), (pts[i].y * scale).toFloat())
            canvas.drawPath(path, paint)
        }
        if (h <= 0) return
    }

    private fun drawImages(canvas: Canvas, images: List<ImageItem>, scale: Float, h: Float) {
        for (img in images) {
            val bmp = MediaUtils.dataUrlToBitmap(img.src) ?: continue
            canvas.drawBitmap(
                bmp,
                null,
                RectF((img.x * scale).toFloat(), (img.y * scale).toFloat(), ((img.x + img.width) * scale).toFloat(), ((img.y + img.height) * scale).toFloat()),
                Paint(Paint.ANTI_ALIAS_FLAG or Paint.FILTER_BITMAP_FLAG),
            )
        }
        if (h <= 0) return
    }

    private fun drawTexts(canvas: Canvas, texts: List<TextItem>, scale: Float, h: Float) {
        for (item in texts) {
            val paint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                color = parseHex(item.color)
                textSize = (item.fontSize * scale).toFloat()
                typeface = when (item.font) {
                    "hand" -> Typeface.create(Typeface.SERIF, if (item.bold == true) Typeface.BOLD else Typeface.NORMAL)
                    "mono" -> Typeface.MONOSPACE
                    "serif" -> Typeface.SERIF
                    else -> Typeface.DEFAULT
                }
            }
            var y = (item.y * scale).toFloat()
            val maxWidth = (item.width * scale).toFloat()
            for (paragraph in item.text.split("\n")) {
                for (line in wrap(paragraph, paint, maxWidth)) {
                    canvas.drawText(line, (item.x * scale).toFloat(), y + paint.textSize, paint)
                    y += paint.textSize * 1.32f
                }
            }
        }
        if (h <= 0) return
    }

    /** Body of a text document (page kind `text`), laid out with the same margins as iOS. */
    private fun drawTypedText(canvas: Canvas, text: String, w: Float, h: Float, scale: Float) {
        if (text.isEmpty()) return
        val paint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.rgb(36, 28, 20)
            textSize = 34f * scale
        }
        val left = 136f * scale
        val maxWidth = (w - 272f * scale).coerceAtLeast(40f)
        val lineHeight = paint.textSize * 1.45f
        val bottom = h - 70f * scale
        var y = 150f * scale + paint.textSize
        for (paragraph in text.split("\n")) {
            val lines = if (paragraph.isEmpty()) listOf("") else wrap(paragraph, paint, maxWidth)
            for (line in lines) {
                if (y > bottom) return
                canvas.drawText(line, left, y, paint)
                y += lineHeight
            }
        }
    }

    private fun wrap(text: String, paint: Paint, maxWidth: Float): List<String> {
        if (maxWidth <= 0f || paint.measureText(text) <= maxWidth) return listOf(text)
        val out = mutableListOf<String>()
        var line = ""
        for (word in text.split(" ")) {
            val candidate = if (line.isEmpty()) word else "$line $word"
            if (line.isNotEmpty() && paint.measureText(candidate) > maxWidth) {
                out.add(line)
                line = word
            } else {
                line = candidate
            }
        }
        if (line.isNotEmpty()) out.add(line)
        return out
    }

    private fun parseHex(hex: String): Int = runCatching { Color.parseColor(hex) }.getOrElse { Color.BLACK }
}

object MediaUtils {
    fun decodeDataUrl(dataUrl: String): ByteArray? {
        val idx = dataUrl.indexOf(',')
        if (idx < 0) return null
        return runCatching { Base64.getDecoder().decode(dataUrl.substring(idx + 1)) }.getOrNull()
    }

    fun dataUrlToBitmap(dataUrl: String, maxWidth: Int? = null): Bitmap? {
        val bytes = decodeDataUrl(dataUrl) ?: return null
        if (maxWidth == null) return runCatching { BitmapFactory.decodeByteArray(bytes, 0, bytes.size) }.getOrNull()
        val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
        BitmapFactory.decodeByteArray(bytes, 0, bytes.size, bounds)
        var sample = 1
        while (bounds.outWidth / sample > maxWidth * 2) sample *= 2
        return runCatching {
            BitmapFactory.decodeByteArray(bytes, 0, bytes.size, BitmapFactory.Options().apply { inSampleSize = sample })
        }.getOrNull()
    }

    fun bytesToDataUrl(bytes: ByteArray, mime: String): String =
        "data:$mime;base64," + Base64.getEncoder().encodeToString(bytes)

    fun compressBitmap(bitmap: Bitmap, maxSide: Int = 1800): String {
        val scale = minOf(1f, maxSide.toFloat() / max(bitmap.width, bitmap.height).coerceAtLeast(1))
        val out = if (scale < 1f) Bitmap.createScaledBitmap(bitmap, max(1, (bitmap.width * scale).toInt()), max(1, (bitmap.height * scale).toInt()), true) else bitmap
        val stream = java.io.ByteArrayOutputStream()
        out.compress(Bitmap.CompressFormat.JPEG, 86, stream)
        return bytesToDataUrl(stream.toByteArray(), "image/jpeg")
    }
}

object ShareUtils {
    fun shareFile(context: Context, file: File, mime: String, title: String) {
        val uri = FileProvider.getUriForFile(context, "${context.packageName}.fileprovider", file)
        val send = android.content.Intent(android.content.Intent.ACTION_SEND).apply {
            type = mime
            putExtra(android.content.Intent.EXTRA_STREAM, uri)
            putExtra(android.content.Intent.EXTRA_SUBJECT, title)
            addFlags(android.content.Intent.FLAG_GRANT_READ_URI_PERMISSION)
        }
        context.startActivity(android.content.Intent.createChooser(send, title))
    }

    fun openUrl(context: Context, url: String) {
        val intent = android.content.Intent(android.content.Intent.ACTION_VIEW, Uri.parse(url))
        runCatching { context.startActivity(intent) }
    }
}
