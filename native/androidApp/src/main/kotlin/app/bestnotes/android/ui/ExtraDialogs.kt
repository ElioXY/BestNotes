package app.bestnotes.android.ui

import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.selection.SelectionContainer
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Close
import androidx.compose.material.icons.rounded.ContentCopy
import androidx.compose.material.icons.rounded.Delete
import androidx.compose.material.icons.rounded.Description
import androidx.compose.material.icons.rounded.Image
import androidx.compose.material.icons.rounded.PictureAsPdf
import androidx.compose.material3.Button
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import app.bestnotes.android.AiClient
import app.bestnotes.android.PdfStore
import app.bestnotes.android.ShareUtils
import app.bestnotes.shared.data.TaskRepository
import app.bestnotes.shared.model.Orientation
import app.bestnotes.shared.model.PaperColor
import app.bestnotes.shared.model.PaperStyle
import app.bestnotes.shared.model.Page
import app.bestnotes.shared.model.Settings
import app.bestnotes.shared.study.Pomodoro
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.io.File
import kotlin.math.max

@Composable
fun AiDialog(
    settings: Settings,
    pageText: String,
    onInsert: (String) -> Unit,
    onDismiss: () -> Unit,
) {
    var prompt by remember { mutableStateOf("") }
    var answer by remember { mutableStateOf("") }
    var busy by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }
    val scope = rememberCoroutineScope()

    fun run(label: String, action: () -> String) {
        if (busy) return
        busy = true
        error = null
        scope.launch {
            val res = withContext(Dispatchers.IO) { runCatching { action() } }
            busy = false
            res.onSuccess { answer = it.trim().ifEmpty { "(Sin respuesta)" } }
                .onFailure { error = it.message ?: "Error de conexión con la IA" }
        }
    }

    Dialog(onDismissRequest = onDismiss, properties = DialogProperties(usePlatformDefaultWidth = false)) {
        Surface(
            modifier = Modifier.fillMaxWidth().padding(14.dp).heightIn(max = 700.dp),
            shape = RoundedCornerShape(22.dp),
            color = MaterialTheme.colorScheme.surface,
        ) {
            Column(modifier = Modifier.padding(18.dp)) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Text("Asistente IA", modifier = Modifier.weight(1f), fontWeight = FontWeight.Bold, fontSize = 18.sp)
                    IconButton(onClick = onDismiss) { Icon(Icons.Rounded.Close, contentDescription = "Cerrar") }
                }
                Text(
                    "${AiClient.providerLabel(settings.ai.provider)} · ${settings.ai.model}" +
                        if (settings.ai.apiKey.isBlank() && settings.ai.provider != app.bestnotes.shared.model.AIProvider.CUSTOM) " · falta API key (Ajustes → IA)" else "",
                    fontSize = 11.5.sp,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
                Spacer(Modifier.height(10.dp))
                OutlinedTextField(
                    value = prompt,
                    onValueChange = { prompt = it },
                    modifier = Modifier.fillMaxWidth(),
                    label = { Text("Pregunta o instrucción") },
                    minLines = 2,
                    enabled = !busy,
                )
                Row(
                    modifier = Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()).padding(vertical = 8.dp),
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    ActionChip("Resumir") { run("resumir") { AiClient.summarize(settings.ai, pageText) } }
                    ActionChip("Corregir") { run("corregir") { AiClient.edit(settings.ai, pageText) } }
                    ActionChip("Traducir a inglés") { run("traducir") { AiClient.translate(settings.ai, pageText, "inglés") } }
                    ActionChip("Preguntar") {
                        if (prompt.isBlank()) error = "Escribe una pregunta" else run("preguntar") { AiClient.ask(settings.ai, prompt, pageText) }
                    }
                }
                if (pageText.isBlank()) {
                    Text("Esta página no tiene texto; la IA puede responder preguntas generales igualmente.", fontSize = 11.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                }
                if (busy) {
                    Spacer(Modifier.height(8.dp))
                    LinearProgressIndicator(modifier = Modifier.fillMaxWidth())
                }
                error?.let {
                    Text(it, color = MaterialTheme.colorScheme.error, fontSize = 12.5.sp, modifier = Modifier.padding(top = 8.dp))
                }
                if (answer.isNotBlank()) {
                    Spacer(Modifier.height(8.dp))
                    Surface(
                        modifier = Modifier.fillMaxWidth().heightIn(max = 260.dp),
                        shape = RoundedCornerShape(14.dp),
                        color = MaterialTheme.colorScheme.surfaceVariant,
                    ) {
                        SelectionContainer {
                            Text(
                                answer,
                                modifier = Modifier.padding(12.dp).verticalScroll(rememberScrollState()),
                                fontSize = 13.5.sp,
                            )
                        }
                    }
                    Row(modifier = Modifier.fillMaxWidth().padding(top = 10.dp), horizontalArrangement = Arrangement.End) {
                        TextButton(onClick = onDismiss) { Text("Cerrar") }
                        Button(onClick = { onInsert(answer); onDismiss() }) { Text("Insertar en la página") }
                    }
                }
            }
        }
    }
}

@Composable
private fun ActionChip(label: String, onClick: () -> Unit) {
    Surface(
        shape = RoundedCornerShape(12.dp),
        color = MaterialTheme.colorScheme.surfaceVariant,
        modifier = Modifier.clickable { onClick() },
    ) {
        Text(label, modifier = Modifier.padding(horizontal = 11.dp, vertical = 7.dp), fontSize = 12.sp, fontWeight = FontWeight.SemiBold)
    }
}

@Composable
fun StickerDialog(onPick: (String) -> Unit, onDismiss: () -> Unit) {
    val emojis = listOf(
        "⭐", "📌", "✅", "❗", "❓", "💡", "📚", "✏️", "🔥", "🎯", "📝", "🧠",
        "🔖", "⚠️", "❤️", "👍", "📎", "🗂️", "📅", "🕒", "🔍", "🧪", "🌍", "🎓",
    )
    Dialog(onDismissRequest = onDismiss) {
        Surface(shape = RoundedCornerShape(22.dp), color = MaterialTheme.colorScheme.surface) {
            Column(modifier = Modifier.padding(18.dp)) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Text("Añadir sticker", modifier = Modifier.weight(1f), fontWeight = FontWeight.Bold, fontSize = 17.sp)
                    IconButton(onClick = onDismiss) { Icon(Icons.Rounded.Close, contentDescription = "Cerrar") }
                }
                Spacer(Modifier.height(8.dp))
                emojis.chunked(6).forEach { row ->
                    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceEvenly) {
                        for (emoji in row) {
                            Box(
                                modifier = Modifier
                                    .size(46.dp)
                                    .clip(CircleShape)
                                    .background(MaterialTheme.colorScheme.surfaceVariant)
                                    .clickable { onPick(emoji); onDismiss() },
                                contentAlignment = Alignment.Center,
                            ) {
                                Text(emoji, fontSize = 23.sp)
                            }
                        }
                    }
                    Spacer(Modifier.height(6.dp))
                }
            }
        }
    }
}

@Composable
fun SearchDialog(pages: List<Page>, onSelect: (Int) -> Unit, onDismiss: () -> Unit) {
    var query by remember { mutableStateOf("") }
    val results = remember(pages, query) {
        val q = query.trim()
        if (q.isEmpty()) emptyList()
        else pages.mapIndexedNotNull { index, page ->
            val texts = page.texts.filter { it.text.contains(q, ignoreCase = true) }.map { it.text } +
                listOfNotNull(page.typed?.takeIf { it.contains(q, ignoreCase = true) })
            if (texts.isEmpty()) null else Triple(index, texts.size, texts.first().replace("\n", " ").take(120))
        }
    }
    Dialog(onDismissRequest = onDismiss, properties = DialogProperties(usePlatformDefaultWidth = false)) {
        Surface(
            modifier = Modifier.fillMaxWidth().padding(14.dp).heightIn(max = 560.dp),
            shape = RoundedCornerShape(22.dp),
            color = MaterialTheme.colorScheme.surface,
        ) {
            Column(modifier = Modifier.padding(18.dp)) {
                Text("Buscar en el cuaderno", fontWeight = FontWeight.Bold, fontSize = 18.sp)
                Spacer(Modifier.height(10.dp))
                OutlinedTextField(
                    value = query,
                    onValueChange = { query = it },
                    modifier = Modifier.fillMaxWidth(),
                    placeholder = { Text("Palabra o frase") },
                    singleLine = true,
                )
                Spacer(Modifier.height(8.dp))
                Column(modifier = Modifier.verticalScroll(rememberScrollState())) {
                    if (query.isBlank()) {
                        Text("Escribe para buscar en los textos de todas las páginas.", fontSize = 12.5.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    } else if (results.isEmpty()) {
                        Text("Sin resultados.", fontSize = 13.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    } else {
                        results.forEach { (index, count, snippet) ->
                            Column(
                                modifier = Modifier.fillMaxWidth().clickable {
                                    onSelect(index)
                                    onDismiss()
                                }.padding(vertical = 8.dp),
                            ) {
                                Text("Página ${index + 1} · $count ${if (count == 1) "coincidencia" else "coincidencias"}", fontWeight = FontWeight.SemiBold, fontSize = 13.sp)
                                Text(snippet, fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant, maxLines = 2, overflow = TextOverflow.Ellipsis)
                            }
                        }
                    }
                }
            }
        }
    }
}

@Composable
fun ShareDialog(
    notebookTitle: String,
    pages: List<Page>,
    pdfStore: PdfStore,
    currentPageIndex: Int = 0,
    onDismiss: () -> Unit,
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    var busy by remember { mutableStateOf(false) }
    var status by remember { mutableStateOf<String?>(null) }

    fun sanitize(name: String) = name.replace(Regex("[\\\\/:*?\"<>|]+"), "-").trim().take(80).ifEmpty { "Cuaderno" }

    Dialog(onDismissRequest = onDismiss) {
        Surface(shape = RoundedCornerShape(22.dp), color = MaterialTheme.colorScheme.surface) {
            Column(modifier = Modifier.padding(18.dp)) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Text("Compartir y exportar", modifier = Modifier.weight(1f), fontWeight = FontWeight.Bold, fontSize = 17.sp)
                    IconButton(onClick = onDismiss) { Icon(Icons.Rounded.Close, contentDescription = "Cerrar") }
                }
                Spacer(Modifier.height(8.dp))
                ShareOption(Icons.Rounded.PictureAsPdf, "Exportar a PDF", "Con trazos, textos e imágenes") {
                    if (!busy) {
                        busy = true
                        status = "Generando PDF…"
                        scope.launch {
                            val res = withContext(Dispatchers.IO) {
                                runCatching { pdfStore.exportNotebookPdf(notebookTitle, pages) }
                            }
                            busy = false
                            res.onSuccess { file ->
                                status = "PDF exportado"
                                runCatching { ShareUtils.shareFile(context, file, "application/pdf", "${sanitize(notebookTitle)}.pdf") }
                            }.onFailure { status = it.message ?: "No se pudo exportar" }
                        }
                    }
                }
                ShareOption(Icons.Rounded.Image, "Exportar página a PNG", "Imagen de la página actual") {
                    if (!busy) {
                        val target = pages.getOrNull(currentPageIndex) ?: pages.firstOrNull()
                        if (target == null) {
                            status = "No hay páginas para exportar"
                        } else {
                            busy = true
                            status = "Generando PNG…"
                            scope.launch {
                                val res = withContext(Dispatchers.IO) {
                                    runCatching { pdfStore.exportPagePng(notebookTitle, target, currentPageIndex) }
                                }
                                busy = false
                                res.onSuccess { file ->
                                    status = "PNG exportado"
                                    runCatching { ShareUtils.shareFile(context, file, "image/png", file.name) }
                                }.onFailure { status = it.message ?: "No se pudo exportar" }
                            }
                        }
                    }
                }
                ShareOption(Icons.Rounded.Description, "Exportar texto (Markdown)", "Ideal para Obsidian, Notion o IA") {
                    if (!busy) {
                        busy = true
                        scope.launch {
                            val res = withContext(Dispatchers.IO) {
                                runCatching {
                                    val md = buildString {
                                        append("# ").append(notebookTitle).append("\n\n")
                                        pages.forEachIndexed { i, p ->
                                            append("\n---\n\n## Página ").append(i + 1).append("\n\n")
                                            if (p.kind == "pdf") append("_Documento PDF · página ").append((p.pdfPage ?: 0) + 1).append("_\n\n")
                                            p.texts.forEach { append(it.text).append("\n\n") }
                                            p.typed?.let { append(it).append("\n\n") }
                                            if (p.strokes.isNotEmpty()) append("> ${p.strokes.size} trazos de tinta\n\n")
                                        }
                                    }
                                    val outDir = File(context.cacheDir, "exports").apply { mkdirs() }
                                    val file = File(outDir, "${sanitize(notebookTitle)}.md")
                                    file.writeText(md)
                                    file
                                }
                            }
                            busy = false
                            res.onSuccess { file ->
                                status = "Markdown exportado"
                                runCatching { ShareUtils.shareFile(context, file, "text/markdown", "${sanitize(notebookTitle)}.md") }
                            }.onFailure { status = it.message ?: "No se pudo exportar" }
                        }
                    }
                }
                ShareOption(Icons.Rounded.ContentCopy, "Copiar referencia", "Para pegar en otras apps") {
                    val cm = context.getSystemService(Context.CLIPBOARD_SERVICE) as? ClipboardManager
                    cm?.setPrimaryClip(ClipData.newPlainText("BestNotes", "BestNotes · $notebookTitle"))
                    status = "Copiado al portapapeles"
                }
                status?.let {
                    Text(it, modifier = Modifier.padding(top = 8.dp), fontSize = 12.5.sp, color = GnBlueDeep)
                }
                Row(modifier = Modifier.fillMaxWidth().padding(top = 8.dp), horizontalArrangement = Arrangement.End) {
                    TextButton(onClick = onDismiss) { Text("Cerrar") }
                }
            }
        }
    }
}

@Composable
private fun ShareOption(icon: androidx.compose.ui.graphics.vector.ImageVector, title: String, subtitle: String, onClick: () -> Unit) {
    Row(
        modifier = Modifier.fillMaxWidth().clickable { onClick() }.padding(vertical = 10.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Icon(icon, contentDescription = null, modifier = Modifier.size(22.dp), tint = GnBlueDeep)
        Spacer(Modifier.width(12.dp))
        Column {
            Text(title, fontWeight = FontWeight.SemiBold, fontSize = 14.5.sp)
            Text(subtitle, fontSize = 11.5.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
        }
    }
}

@Composable
fun PagesDialog(
    pages: List<Page>,
    pageIndex: Int,
    onSelect: (Int) -> Unit,
    onAdd: () -> Unit,
    onDuplicate: (Int) -> Unit,
    onDelete: (Int) -> Unit,
    onChangePaper: (PaperStyle, PaperColor, Orientation) -> Unit,
    onDismiss: () -> Unit,
) {
    val page = pages.getOrNull(pageIndex)
    Dialog(onDismissRequest = onDismiss, properties = DialogProperties(usePlatformDefaultWidth = false)) {
        Surface(
            modifier = Modifier.fillMaxWidth().padding(14.dp).heightIn(max = 680.dp),
            shape = RoundedCornerShape(22.dp),
            color = MaterialTheme.colorScheme.surface,
        ) {
            Column(modifier = Modifier.padding(18.dp)) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Text("Páginas y papel", modifier = Modifier.weight(1f), fontWeight = FontWeight.Bold, fontSize = 18.sp)
                    IconButton(onClick = onDismiss) { Icon(Icons.Rounded.Close, contentDescription = "Cerrar") }
                }
                Column(modifier = Modifier.verticalScroll(rememberScrollState())) {
                    if (page != null) {
                        Text("PAPEL DE ESTA PÁGINA", fontSize = 11.sp, fontWeight = FontWeight.Bold, color = MaterialTheme.colorScheme.onSurfaceVariant, modifier = Modifier.padding(top = 6.dp, bottom = 6.dp))
                        Row(modifier = Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            listOf(
                                PaperStyle.BLANK to "Liso",
                                PaperStyle.RULED to "Rayas",
                                PaperStyle.NARROW to "Estrecho",
                                PaperStyle.GRID to "Cuadrícula",
                                PaperStyle.DOTS to "Puntos",
                                PaperStyle.GRAPH to "Milimétrico",
                                PaperStyle.MUSIC to "Música",
                                PaperStyle.CORNELL to "Cornell",
                            ).forEach { (paper, label) ->
                                SmallChip(label, page.paper == paper) { onChangePaper(paper, page.background, page.orientation) }
                            }
                        }
                        Spacer(Modifier.height(8.dp))
                        Row(horizontalArrangement = Arrangement.spacedBy(10.dp), verticalAlignment = Alignment.CenterVertically) {
                            listOf(
                                PaperColor.WHITE to "#FFFFFF",
                                PaperColor.IVORY to "#FBF7EE",
                                PaperColor.YELLOW to "#FFF6CC",
                                PaperColor.GREEN to "#E8F4EA",
                                PaperColor.DARK to "#1F2226",
                            ).forEach { (color, hex) ->
                                Box(
                                    modifier = Modifier.size(30.dp).clip(CircleShape).background(parseColor(hex)).clickable {
                                        onChangePaper(page.paper, color, page.orientation)
                                    },
                                    contentAlignment = Alignment.Center,
                                ) {
                                    if (page.background == color) Text("✓", color = if (color == PaperColor.DARK) Color.White else Color.Black, fontWeight = FontWeight.Bold, fontSize = 13.sp)
                                }
                            }
                            SmallChip("Vertical", page.orientation == Orientation.PORTRAIT) {
                                onChangePaper(page.paper, page.background, Orientation.PORTRAIT)
                            }
                            SmallChip("Horizontal", page.orientation == Orientation.LANDSCAPE) {
                                onChangePaper(page.paper, page.background, Orientation.LANDSCAPE)
                            }
                        }
                    }
                    Spacer(Modifier.height(12.dp))
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Text("PÁGINAS (${pages.size})", modifier = Modifier.weight(1f), fontSize = 11.sp, fontWeight = FontWeight.Bold, color = MaterialTheme.colorScheme.onSurfaceVariant)
                        TextButton(onClick = onAdd) { Text("+ Añadir página") }
                    }
                    pages.forEachIndexed { index, item ->
                        val active = index == pageIndex
                        Row(
                            modifier = Modifier.fillMaxWidth().clip(RoundedCornerShape(10.dp)).background(if (active) GnBlue.copy(alpha = 0.12f) else Color.Transparent).clickable {
                                onSelect(index)
                                onDismiss()
                            }.padding(vertical = 6.dp, horizontal = 6.dp),
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            Text("Página ${index + 1}", modifier = Modifier.weight(1f), fontWeight = if (active) FontWeight.Bold else FontWeight.Normal, fontSize = 14.sp)
                            if (item.kind == "pdf") Text("PDF", fontSize = 10.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                            IconButton(onClick = { onDuplicate(index) }, modifier = Modifier.size(34.dp)) {
                                Icon(Icons.Rounded.ContentCopy, contentDescription = "Duplicar página", modifier = Modifier.size(17.dp))
                            }
                            IconButton(onClick = { onDelete(index) }, modifier = Modifier.size(34.dp)) {
                                Icon(Icons.Rounded.Delete, contentDescription = "Eliminar página", modifier = Modifier.size(17.dp), tint = MaterialTheme.colorScheme.error)
                            }
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun SmallChip(label: String, selected: Boolean, onClick: () -> Unit) {
    Surface(
        shape = RoundedCornerShape(11.dp),
        color = if (selected) GnBlue else MaterialTheme.colorScheme.surfaceVariant,
        contentColor = if (selected) Color.White else MaterialTheme.colorScheme.onSurfaceVariant,
        modifier = Modifier.clickable { onClick() },
    ) {
        Text(label, modifier = Modifier.padding(horizontal = 10.dp, vertical = 7.dp), fontSize = 12.sp, fontWeight = FontWeight.SemiBold)
    }
}

@Composable
fun StudyToolsDialog(
    taskRepository: TaskRepository,
    otherNotebooks: List<Pair<String, String>> = emptyList(),
    onOpenSplit: (String) -> Unit = {},
    onCreateAndSplit: () -> Unit = {},
    onOpenUrl: (String, String) -> Unit = { _, _ -> },
    pomodoroMinutes: Int = Pomodoro.DEFAULT_MINUTES,
    pomodoroLeft: Int = Pomodoro.DEFAULT_MINUTES * 60,
    pomodoroRunning: Boolean = false,
    onPomodoroMinutes: (Int) -> Unit = {},
    onPomodoroToggle: () -> Unit = {},
    onPomodoroReset: () -> Unit = {},
    onDismiss: () -> Unit,
) {
    var tasks by remember { mutableStateOf(taskRepository.tasks) }
    var newTask by remember { mutableStateOf("") }
    var urlDraft by remember { mutableStateOf("") }
    var note by remember { mutableStateOf<String?>(null) }

    fun openWeb() {
        val raw = urlDraft.trim()
        val url = when {
            raw.isBlank() -> null
            Regex("^https?://", RegexOption.IGNORE_CASE).containsMatchIn(raw) -> raw
            Regex("^[\\w-]+(\\.[\\w-]+)+(:\\d+)?([/?#].*)?$").matches(raw) -> "https://$raw"
            else -> null
        }
        if (url == null) {
            note = "Escribe una dirección web válida, por ejemplo example.com"
        } else {
            val host = Regex("^https?://([^/:?#]+)", RegexOption.IGNORE_CASE).find(url)?.groupValues?.getOrNull(1) ?: "Navegador"
            onOpenUrl(url, host)
            note = null
        }
    }

    fun openYouTube() {
        val raw = urlDraft.trim()
        val id = Regex("(?:youtu\\.be/|v=|/embed/|/shorts/|/live/)([A-Za-z0-9_-]{11})").find(raw)?.groupValues?.getOrNull(1)
            ?: raw.takeIf { Regex("^[A-Za-z0-9_-]{11}$").matches(it) }
        if (id == null) {
            note = "Pega un enlace de YouTube o un ID de 11 caracteres"
        } else {
            onOpenUrl("https://www.youtube.com/embed/$id?playsinline=1&rel=0", "YouTube")
            note = null
        }
    }

    Dialog(onDismissRequest = onDismiss, properties = DialogProperties(usePlatformDefaultWidth = false)) {
        Surface(
            modifier = Modifier.fillMaxWidth().padding(14.dp).heightIn(max = 700.dp),
            shape = RoundedCornerShape(22.dp),
            color = MaterialTheme.colorScheme.surface,
        ) {
            Column(modifier = Modifier.padding(18.dp)) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Text("Herramientas de estudio", modifier = Modifier.weight(1f), fontWeight = FontWeight.Bold, fontSize = 18.sp)
                    IconButton(onClick = onDismiss) { Icon(Icons.Rounded.Close, contentDescription = "Cerrar") }
                }
                Column(modifier = Modifier.verticalScroll(rememberScrollState())) {
                    Text("DOS NOTAS A LA VEZ", fontSize = 11.sp, fontWeight = FontWeight.Bold, color = MaterialTheme.colorScheme.onSurfaceVariant, modifier = Modifier.padding(top = 8.dp, bottom = 4.dp))
                    if (otherNotebooks.isEmpty()) {
                        Text("Crea un cuaderno nuevo para estudiar dos notas en paralelo.", fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    } else {
                        otherNotebooks.take(6).forEach { (id, title) ->
                            Row(modifier = Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                                Text(title, modifier = Modifier.weight(1f), fontSize = 13.5.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                TextButton(onClick = { onOpenSplit(id) }) { Text("Abrir al lado") }
                            }
                        }
                    }
                    TextButton(onClick = { onCreateAndSplit() }) { Text("+ Cuaderno nuevo y dividir") }

                    Text("POMODORO", fontSize = 11.sp, fontWeight = FontWeight.Bold, color = MaterialTheme.colorScheme.onSurfaceVariant, modifier = Modifier.padding(top = 8.dp, bottom = 4.dp))
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Text(
                            Pomodoro.formatClock(pomodoroLeft),
                            modifier = Modifier.weight(1f),
                            fontSize = 34.sp,
                            fontWeight = FontWeight.Bold,
                        )
                        if (pomodoroLeft <= 0 && !pomodoroRunning) {
                            Text("¡Tiempo!", color = Color(0xFFD92D20), fontWeight = FontWeight.Bold, fontSize = 13.sp)
                        }
                    }
                    Row(
                        modifier = Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()),
                        horizontalArrangement = Arrangement.spacedBy(6.dp),
                    ) {
                        Pomodoro.presets.forEach { minutes ->
                            SmallChip("$minutes min", pomodoroMinutes == minutes) { onPomodoroMinutes(minutes) }
                        }
                    }
                    Row(
                        modifier = Modifier.fillMaxWidth().padding(top = 4.dp),
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Text("Personalizar tiempo", modifier = Modifier.weight(1f), fontSize = 13.sp)
                        TextButton(
                            onClick = { onPomodoroMinutes(Pomodoro.step(pomodoroMinutes, -Pomodoro.STEP_MINUTES)) },
                            enabled = pomodoroMinutes > Pomodoro.MIN_MINUTES,
                        ) { Text("−") }
                        Text("$pomodoroMinutes min", fontSize = 13.sp, fontWeight = FontWeight.SemiBold)
                        TextButton(
                            onClick = { onPomodoroMinutes(Pomodoro.step(pomodoroMinutes, Pomodoro.STEP_MINUTES)) },
                            enabled = pomodoroMinutes < Pomodoro.MAX_MINUTES,
                        ) { Text("+") }
                    }
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.padding(top = 2.dp)) {
                        Button(onClick = onPomodoroToggle) {
                            Text(if (pomodoroRunning) "Pausar" else "Iniciar")
                        }
                        TextButton(onClick = onPomodoroReset) { Text("Reiniciar") }
                    }
                    Text(
                        "El temporizador sigue en una ventana flotante mientras escribes.",
                        fontSize = 11.sp,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        modifier = Modifier.padding(top = 4.dp),
                    )

                    Text("TAREAS", fontSize = 11.sp, fontWeight = FontWeight.Bold, color = MaterialTheme.colorScheme.onSurfaceVariant, modifier = Modifier.padding(top = 16.dp, bottom = 4.dp))
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        OutlinedTextField(
                            value = newTask,
                            onValueChange = { newTask = it },
                            modifier = Modifier.weight(1f),
                            placeholder = { Text("Nueva tarea") },
                            singleLine = true,
                        )
                        TextButton(
                            enabled = newTask.isNotBlank(),
                            onClick = {
                                taskRepository.add(newTask)
                                tasks = taskRepository.tasks
                                newTask = ""
                            },
                        ) { Text("Añadir") }
                    }
                    if (tasks.isEmpty()) {
                        Text("No hay tareas. Añade una para tu próxima sesión de estudio.", fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    } else {
                        tasks.forEach { task ->
                            Row(modifier = Modifier.fillMaxWidth().padding(vertical = 2.dp), verticalAlignment = Alignment.CenterVertically) {
                                SmallChip(if (task.done) "✓" else "○", task.done) {
                                    taskRepository.toggle(task.id)
                                    tasks = taskRepository.tasks
                                }
                                Spacer(Modifier.width(8.dp))
                                Text(
                                    task.title,
                                    modifier = Modifier.weight(1f),
                                    fontSize = 13.5.sp,
                                    color = if (task.done) MaterialTheme.colorScheme.onSurfaceVariant else MaterialTheme.colorScheme.onSurface,
                                )
                                IconButton(onClick = {
                                    taskRepository.remove(task.id)
                                    tasks = taskRepository.tasks
                                }, modifier = Modifier.size(32.dp)) {
                                    Icon(Icons.Rounded.Delete, contentDescription = "Eliminar tarea", modifier = Modifier.size(16.dp), tint = MaterialTheme.colorScheme.error)
                                }
                            }
                        }
                    }

                    Text("NAVEGADOR Y YOUTUBE", fontSize = 11.sp, fontWeight = FontWeight.Bold, color = MaterialTheme.colorScheme.onSurfaceVariant, modifier = Modifier.padding(top = 16.dp, bottom = 4.dp))
                    OutlinedTextField(
                        value = urlDraft,
                        onValueChange = { urlDraft = it },
                        modifier = Modifier.fillMaxWidth(),
                        placeholder = { Text("example.com o enlace de YouTube") },
                        singleLine = true,
                    )
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.padding(top = 6.dp)) {
                        TextButton(onClick = { openWeb() }) { Text("Ventana web") }
                        TextButton(onClick = { openYouTube() }) { Text("Ventana YouTube") }
                    }
                    Text(
                        "Se abren en una ventana flotante dentro de BestNotes. Puedes moverla y cambiar su tamaño.",
                        fontSize = 11.sp,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                    note?.let { Text(it, fontSize = 12.sp, color = GnBlueDeep, modifier = Modifier.padding(top = 6.dp)) }
                    Spacer(Modifier.height(8.dp))
                }
            }
        }
    }
}
