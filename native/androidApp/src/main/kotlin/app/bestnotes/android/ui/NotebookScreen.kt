package app.bestnotes.android.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Add
import androidx.compose.material.icons.rounded.ArrowBack
import androidx.compose.material.icons.rounded.Backspace
import androidx.compose.material.icons.rounded.Brush
import androidx.compose.material.icons.rounded.Check
import androidx.compose.material.icons.rounded.Close
import androidx.compose.material.icons.rounded.Delete
import androidx.compose.material.icons.rounded.Edit
import androidx.compose.material.icons.rounded.Gesture
import androidx.compose.material.icons.rounded.Highlight
import androidx.compose.material.icons.rounded.Redo
import androidx.compose.material.icons.rounded.Straighten
import androidx.compose.material.icons.rounded.TextFields
import androidx.compose.material.icons.rounded.Tune
import androidx.compose.material.icons.rounded.Undo
import androidx.compose.material.icons.rounded.ZoomIn
import androidx.compose.material.icons.rounded.ZoomOut
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Slider
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.RectangleShape
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.window.Dialog
import app.bestnotes.shared.data.LibraryRepository
import app.bestnotes.shared.ink.RulerGuide
import app.bestnotes.shared.ink.clampRuler
import app.bestnotes.shared.ink.defaultRuler
import app.bestnotes.shared.model.HIGHLIGHTERS
import app.bestnotes.shared.model.InkStroke
import app.bestnotes.shared.model.PEN_COLORS
import app.bestnotes.shared.model.PaperColor
import app.bestnotes.shared.model.PenStyle
import app.bestnotes.shared.model.Point
import app.bestnotes.shared.model.Settings
import app.bestnotes.shared.model.StrokeLineStyle
import app.bestnotes.shared.model.TextItem
import app.bestnotes.shared.model.Tool
import app.bestnotes.shared.model.newId
import app.bestnotes.shared.model.pageSize
import kotlin.math.min

@Composable
fun NotebookScreen(
    notebookId: String,
    repository: LibraryRepository,
    settings: Settings,
    onSettingsChange: (Settings) -> Unit,
    onBack: () -> Unit,
    onLibraryChanged: () -> Unit,
) {
    var notebook by remember(notebookId) { mutableStateOf(repository.library.notebooks[notebookId]) }
    var pages by remember(notebookId) {
        mutableStateOf(notebook?.pageIds?.mapNotNull { repository.library.pages[it] }.orEmpty())
    }
    var pageIndex by remember(notebookId) { mutableIntStateOf(0) }
    var tool by remember(notebookId) {
        mutableStateOf(
            settings.tool.takeIf { it in setOf(Tool.PEN, Tool.HIGHLIGHTER, Tool.ERASER, Tool.LASSO, Tool.TEXT) } ?: Tool.PEN,
        )
    }
    var zoom by remember(notebookId) { mutableStateOf(1f) }
    var ruler by remember(notebookId) { mutableStateOf<RulerGuide?>(null) }
    var selectionIds by remember(notebookId) { mutableStateOf<Set<String>>(emptySet()) }
    var showPenDialog by remember { mutableStateOf(false) }
    var showRename by remember { mutableStateOf(false) }
    var pendingTextPoint by remember { mutableStateOf<Point?>(null) }
    var textDraft by remember { mutableStateOf("") }

    val page = pages.getOrNull(pageIndex)
    val pageId = page?.id ?: "none"
    var undoStack by remember(pageId) { mutableStateOf<List<List<InkStroke>>>(emptyList()) }
    var redoStack by remember(pageId) { mutableStateOf<List<List<InkStroke>>>(emptyList()) }

    LaunchedEffect(notebookId) {
        if (notebook == null) onBack()
    }

    val nb = notebook ?: return

    fun savePage(updated: app.bestnotes.shared.model.Page) {
        pages = pages.toMutableList().also { if (pageIndex in it.indices) it[pageIndex] = updated }
        repository.updatePage(updated)
        onLibraryChanged()
    }

    fun commitStrokes(next: List<InkStroke>, undoable: Boolean = true) {
        val current = pages.getOrNull(pageIndex) ?: return
        if (undoable) {
            undoStack = undoStack + listOf(current.strokes)
            redoStack = emptyList()
        }
        savePage(current.copy(strokes = next))
    }

    fun undo() {
        val current = pages.getOrNull(pageIndex) ?: return
        val prev = undoStack.lastOrNull() ?: return
        redoStack = redoStack + listOf(current.strokes)
        undoStack = undoStack.dropLast(1)
        savePage(current.copy(strokes = prev))
    }

    fun redo() {
        val current = pages.getOrNull(pageIndex) ?: return
        val next = redoStack.lastOrNull() ?: return
        undoStack = undoStack + listOf(current.strokes)
        redoStack = redoStack.dropLast(1)
        savePage(current.copy(strokes = next))
    }

    fun chooseTool(next: Tool) {
        tool = next
        if (next != Tool.LASSO) selectionIds = emptySet()
        onSettingsChange(settings.copy(tool = next))
    }

    fun refreshPages(selectLast: Boolean = false) {
        val fresh = repository.library.notebooks[notebookId]
        notebook = fresh
        pages = fresh?.pageIds?.mapNotNull { repository.library.pages[it] }.orEmpty()
        if (selectLast) pageIndex = (pages.size - 1).coerceAtLeast(0)
        onLibraryChanged()
    }

    Column(modifier = Modifier.fillMaxSize().background(GnCanvasDarkness())) {
        // ── GoodNotes blue header ──────────────────────────────────────────
        Surface(color = GnBlueDeep, contentColor = Color.White) {
            Row(
                modifier = Modifier.fillMaxWidth().height(52.dp).padding(horizontal = 4.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                IconButton(onClick = onBack) {
                    Icon(Icons.Rounded.ArrowBack, contentDescription = "Volver")
                }
                Column(modifier = Modifier.weight(1f).clickable { showRename = true }) {
                    Text(
                        nb.title,
                        fontSize = 16.sp,
                        fontWeight = FontWeight.SemiBold,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                    )
                    Text(
                        "${pages.size} ${if (pages.size == 1) "página" else "páginas"} · ${if (tool == Tool.PEN) "Pluma" else "Nativo"}",
                        fontSize = 10.5.sp,
                        color = Color.White.copy(alpha = 0.75f),
                    )
                }
                IconButton(onClick = { showRename = true }) {
                    Icon(Icons.Rounded.Edit, contentDescription = "Renombrar cuaderno")
                }
                IconButton(onClick = {
                    repository.addPage(notebookId)
                    refreshPages(selectLast = true)
                    selectionIds = emptySet()
                }) {
                    Icon(Icons.Rounded.Add, contentDescription = "Añadir página")
                }
            }
        }

        // ── Tool row ───────────────────────────────────────────────────────
        Surface(color = MaterialTheme.colorScheme.surface, tonalElevation = 2.dp) {
            Row(
                modifier = Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()).padding(horizontal = 6.dp, vertical = 4.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                ToolButton(Icons.Rounded.Brush, "Bolígrafo", tool == Tool.PEN) { chooseTool(Tool.PEN) }
                ToolButton(Icons.Rounded.Highlight, "Subrayador", tool == Tool.HIGHLIGHTER) { chooseTool(Tool.HIGHLIGHTER) }
                ToolButton(Icons.Rounded.Backspace, "Borrador", tool == Tool.ERASER) { chooseTool(Tool.ERASER) }
                ToolButton(Icons.Rounded.Gesture, "Lazo", tool == Tool.LASSO) { chooseTool(Tool.LASSO) }
                ToolButton(Icons.Rounded.TextFields, "Texto", tool == Tool.TEXT) { chooseTool(Tool.TEXT) }
                ToolButton(Icons.Rounded.Straighten, if (ruler == null) "Regla" else "Ocultar regla", ruler != null) {
                    ruler = if (ruler == null) {
                        val p = pages.getOrNull(pageIndex)
                        val (w, h) = if (p != null) pageSize(p.orientation) else pageSize(app.bestnotes.shared.model.Orientation.PORTRAIT)
                        defaultRuler(w, h, settings.rulerUnit)
                    } else null
                }
                ToolButton(Icons.Rounded.Undo, "Deshacer", false, enabled = undoStack.isNotEmpty()) { undo() }
                ToolButton(Icons.Rounded.Redo, "Rehacer", false, enabled = redoStack.isNotEmpty()) { redo() }
                if (selectionIds.isNotEmpty()) {
                    ToolButton(Icons.Rounded.Delete, "Eliminar selección", true, tint = Color(0xFFD92D20)) {
                        val current = pages.getOrNull(pageIndex)
                        if (current != null) {
                            commitStrokes(current.strokes.filterNot { it.id in selectionIds })
                            selectionIds = emptySet()
                        }
                    }
                }
                ToolButton(Icons.Rounded.Tune, "Ajustes del bolígrafo", false) { showPenDialog = true }
            }
        }

        // ── Colors row ─────────────────────────────────────────────────────
        val swatches = if (tool == Tool.HIGHLIGHTER) HIGHLIGHTERS else PEN_COLORS
        val activeColor = if (tool == Tool.HIGHLIGHTER) settings.highlighterColor else settings.penColor
        Surface(color = MaterialTheme.colorScheme.surface) {
            Row(
                modifier = Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()).padding(horizontal = 10.dp, vertical = 6.dp),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                for (hex in swatches) {
                    val selected = hex.equals(activeColor, ignoreCase = true)
                    Box(
                        modifier = Modifier
                            .size(28.dp)
                            .clip(CircleShape)
                            .background(parseColor(hex))
                            .border(1.dp, MaterialTheme.colorScheme.outline.copy(alpha = 0.5f), CircleShape)
                            .then(if (selected) Modifier.border(3.dp, GnBlue, CircleShape) else Modifier)
                            .clickable {
                                if (tool == Tool.HIGHLIGHTER) {
                                    onSettingsChange(settings.copy(highlighterColor = hex))
                                } else {
                                    onSettingsChange(settings.copy(penColor = hex))
                                }
                            },
                    )
                }
            }
        }

        // ── Page canvas ────────────────────────────────────────────────────
        if (page == null) {
            Box(modifier = Modifier.weight(1f).fillMaxWidth(), contentAlignment = Alignment.Center) {
                Text("Esta página no está disponible.")
            }
        } else {
            val (pw, ph) = pageSize(page.orientation)
            BoxWithConstraints(
                modifier = Modifier.weight(1f).fillMaxWidth().background(MaterialTheme.colorScheme.background),
            ) {
                val fit = min(
                    (maxWidth.value - 24f) / pw.toFloat(),
                    (maxHeight.value - 24f) / ph.toFloat(),
                ).coerceAtLeast(0.05f)
                val pageWidth = (pw * fit * zoom).dp
                val pageHeight = (ph * fit * zoom).dp
                val vScroll = rememberScrollState()
                val hScroll = rememberScrollState()
                Box(
                    modifier = Modifier.fillMaxSize().verticalScroll(vScroll).horizontalScroll(hScroll),
                    contentAlignment = Alignment.Center,
                ) {
                    Box(
                        modifier = Modifier
                            .size(pageWidth, pageHeight)
                            .shadow(6.dp, RectangleShape)
                            .clip(RectangleShape),
                    ) {
                        InkCanvas(
                            page = page,
                            tool = tool,
                            penColor = settings.penColor,
                            penWidth = settings.penWidth,
                            penStyle = settings.penStyle,
                            pressureSensitivity = settings.penPressure,
                            stabilization = settings.penStabilization,
                            lineStyle = settings.penLineStyle,
                            highlighterColor = settings.highlighterColor,
                            highlighterWidth = settings.highlighterWidth,
                            ruler = ruler?.let { clampRuler(it, pw, ph) },
                            selectionIds = selectionIds,
                            palmRejection = settings.palmRejection,
                            modifier = Modifier.fillMaxSize(),
                            onStrokesCommit = { next -> commitStrokes(next) },
                            onSelectionChange = { selectionIds = it },
                            onRulerMove = { ruler = it },
                            onTextTap = { p ->
                                pendingTextPoint = p
                                textDraft = ""
                            },
                        )
                    }
                }

                // Zoom dock.
                Row(
                    modifier = Modifier.align(Alignment.BottomStart).padding(12.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Surface(shape = RoundedCornerShape(18.dp), color = MaterialTheme.colorScheme.surface, shadowElevation = 5.dp) {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            IconButton(
                                onClick = { zoom = (zoom - 0.25f).coerceAtLeast(0.75f) },
                                enabled = zoom > 0.75f,
                            ) { Icon(Icons.Rounded.ZoomOut, contentDescription = "Alejar") }
                            Text(
                                "${(zoom * 100).toInt()}%",
                                modifier = Modifier.clickable { zoom = 1f }.padding(horizontal = 4.dp),
                                fontSize = 12.sp,
                                fontWeight = FontWeight.SemiBold,
                            )
                            IconButton(
                                onClick = { zoom = (zoom + 0.25f).coerceAtMost(3f) },
                                enabled = zoom < 3f,
                            ) { Icon(Icons.Rounded.ZoomIn, contentDescription = "Acercar") }
                        }
                    }
                }

                // Page navigator.
                if (pages.size > 1) {
                    Row(
                        modifier = Modifier.align(Alignment.BottomEnd).padding(12.dp),
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Surface(shape = RoundedCornerShape(18.dp), color = MaterialTheme.colorScheme.surface, shadowElevation = 4.dp) {
                            Row(verticalAlignment = Alignment.CenterVertically) {
                                TextButton(
                                    onClick = { pageIndex = (pageIndex - 1).coerceAtLeast(0) },
                                    enabled = pageIndex > 0,
                                ) { Text("‹") }
                                Text(
                                    "${pageIndex + 1} / ${pages.size}",
                                    fontSize = 12.sp,
                                    fontWeight = FontWeight.SemiBold,
                                )
                                TextButton(
                                    onClick = { pageIndex = (pageIndex + 1).coerceAtMost(pages.size - 1) },
                                    enabled = pageIndex < pages.size - 1,
                                ) { Text("›") }
                            }
                        }
                    }
                }
            }
        }
    }

    if (showPenDialog) {
        PenSettingsDialog(
            settings = settings,
            onChange = onSettingsChange,
            onDismiss = { showPenDialog = false },
        )
    }

    if (showRename) {
        var titleDraft by remember { mutableStateOf(nb.title) }
        Dialog(onDismissRequest = { showRename = false }) {
            Surface(shape = RoundedCornerShape(20.dp), color = MaterialTheme.colorScheme.surface) {
                Column(modifier = Modifier.padding(18.dp)) {
                    Text("Renombrar cuaderno", fontWeight = FontWeight.Bold, fontSize = 17.sp)
                    Spacer(Modifier.height(12.dp))
                    OutlinedTextField(
                        value = titleDraft,
                        onValueChange = { titleDraft = it },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth(),
                        label = { Text("Título") },
                    )
                    Spacer(Modifier.height(12.dp))
                    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.End) {
                        TextButton(onClick = { showRename = false }) { Text("Cancelar") }
                        TextButton(onClick = {
                            repository.renameNotebook(nb.id, titleDraft)
                            notebook = repository.library.notebooks[nb.id]
                            onLibraryChanged()
                            showRename = false
                        }) { Text("Guardar") }
                    }
                }
            }
        }
    }

    pendingTextPoint?.let { point ->
        val (pw, _) = pageSize(page?.orientation ?: app.bestnotes.shared.model.Orientation.PORTRAIT)
        Dialog(onDismissRequest = { pendingTextPoint = null }) {
            Surface(shape = RoundedCornerShape(20.dp), color = MaterialTheme.colorScheme.surface) {
                Column(modifier = Modifier.padding(18.dp)) {
                    Text("Añadir texto", fontWeight = FontWeight.Bold, fontSize = 17.sp)
                    Spacer(Modifier.height(10.dp))
                    OutlinedTextField(
                        value = textDraft,
                        onValueChange = { textDraft = it },
                        modifier = Modifier.fillMaxWidth(),
                        label = { Text("Texto") },
                        minLines = 2,
                    )
                    Spacer(Modifier.height(12.dp))
                    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.End) {
                        TextButton(onClick = { pendingTextPoint = null }) { Text("Cancelar") }
                        TextButton(
                            enabled = textDraft.isNotBlank(),
                            onClick = {
                                val current = pages.getOrNull(pageIndex)
                                if (current != null) {
                                    val item = TextItem(
                                        id = newId(),
                                        x = point.x,
                                        y = point.y,
                                        width = min(900.0, (pw - point.x - 40.0).coerceAtLeast(220.0)),
                                        text = textDraft.trim(),
                                        fontSize = 42.0,
                                        color = settings.penColor,
                                        font = "hand",
                                    )
                                    savePage(current.copy(texts = current.texts + item))
                                }
                                pendingTextPoint = null
                            },
                        ) { Text("Añadir") }
                    }
                }
            }
        }
    }
}

@Composable
private fun GnCanvasDarkness(): Color = androidx.compose.material3.MaterialTheme.colorScheme.background

@Composable
private fun ToolButton(
    icon: ImageVector,
    label: String,
    selected: Boolean,
    enabled: Boolean = true,
    tint: Color? = null,
    onClick: () -> Unit,
) {
    val bg = if (selected) GnBlue else Color.Transparent
    val fg = when {
        !enabled -> androidx.compose.material3.MaterialTheme.colorScheme.onSurface.copy(alpha = 0.3f)
        tint != null -> tint
        selected -> Color.White
        else -> androidx.compose.material3.MaterialTheme.colorScheme.onSurface
    }
    IconButton(
        onClick = onClick,
        enabled = enabled,
        modifier = Modifier.clip(RoundedCornerShape(10.dp)).background(bg),
    ) {
        Icon(icon, contentDescription = label, tint = fg)
    }
}

@Composable
private fun PenSettingsDialog(
    settings: Settings,
    onChange: (Settings) -> Unit,
    onDismiss: () -> Unit,
) {
    Dialog(onDismissRequest = onDismiss) {
        Surface(shape = RoundedCornerShape(22.dp), color = androidx.compose.material3.MaterialTheme.colorScheme.surface) {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .verticalScroll(rememberScrollState())
                    .padding(18.dp),
            ) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Text(
                        "Ajustes del bolígrafo",
                        modifier = Modifier.weight(1f),
                        fontWeight = FontWeight.Bold,
                        fontSize = 17.sp,
                    )
                    IconButton(onClick = onDismiss) {
                        Icon(Icons.Rounded.Close, contentDescription = "Cerrar ajustes")
                    }
                }

                Text("Punta", fontSize = 12.sp, fontWeight = FontWeight.Bold, color = androidx.compose.material3.MaterialTheme.colorScheme.onSurfaceVariant)
                Spacer(Modifier.height(6.dp))
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    PenChip("Pluma", settings.penStyle == PenStyle.FOUNTAIN) {
                        onChange(settings.copy(penStyle = PenStyle.FOUNTAIN))
                    }
                    PenChip("Bolígrafo", settings.penStyle == PenStyle.BALLPOINT) {
                        onChange(settings.copy(penStyle = PenStyle.BALLPOINT))
                    }
                    PenChip("Pincel", settings.penStyle == PenStyle.BRUSH) {
                        onChange(settings.copy(penStyle = PenStyle.BRUSH))
                    }
                }

                Spacer(Modifier.height(12.dp))
                Text("Grosor · ${"%.1f".format(settings.penWidth)}", fontSize = 12.sp, fontWeight = FontWeight.Bold)
                Slider(
                    value = settings.penWidth.toFloat(),
                    onValueChange = { onChange(settings.copy(penWidth = it.toDouble())) },
                    valueRange = 0.8f..10f,
                )

                Text("Presión · ${(settings.penPressure * 100).toInt()}%", fontSize = 12.sp, fontWeight = FontWeight.Bold)
                Slider(
                    value = settings.penPressure.toFloat(),
                    onValueChange = { onChange(settings.copy(penPressure = it.toDouble())) },
                    valueRange = 0f..1f,
                    enabled = settings.penStyle != PenStyle.BALLPOINT,
                )

                Text("Estabilización · ${(settings.penStabilization * 100).toInt()}%", fontSize = 12.sp, fontWeight = FontWeight.Bold)
                Slider(
                    value = settings.penStabilization.toFloat(),
                    onValueChange = { onChange(settings.copy(penStabilization = it.toDouble())) },
                    valueRange = 0f..1f,
                )

                Spacer(Modifier.height(6.dp))
                Text("Trazo", fontSize = 12.sp, fontWeight = FontWeight.Bold)
                Spacer(Modifier.height(6.dp))
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    PenChip("Sólido", settings.penLineStyle == StrokeLineStyle.SOLID) {
                        onChange(settings.copy(penLineStyle = StrokeLineStyle.SOLID))
                    }
                    PenChip("Guiones", settings.penLineStyle == StrokeLineStyle.DASHED) {
                        onChange(settings.copy(penLineStyle = StrokeLineStyle.DASHED))
                    }
                    PenChip("Puntos", settings.penLineStyle == StrokeLineStyle.DOTTED) {
                        onChange(settings.copy(penLineStyle = StrokeLineStyle.DOTTED))
                    }
                }

                Spacer(Modifier.height(14.dp))
                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.End) {
                    TextButton(onClick = onDismiss) {
                        Icon(Icons.Rounded.Check, contentDescription = null, modifier = Modifier.size(16.dp))
                        Spacer(Modifier.width(4.dp))
                        Text("Listo")
                    }
                }
            }
        }
    }
}

@Composable
private fun PenChip(label: String, selected: Boolean, onClick: () -> Unit) {
    Surface(
        shape = RoundedCornerShape(12.dp),
        color = if (selected) GnBlue else androidx.compose.material3.MaterialTheme.colorScheme.surfaceVariant,
        contentColor = if (selected) Color.White else androidx.compose.material3.MaterialTheme.colorScheme.onSurfaceVariant,
        modifier = Modifier.clickable { onClick() },
    ) {
        Text(label, modifier = Modifier.padding(horizontal = 12.dp, vertical = 8.dp), fontSize = 12.5.sp, fontWeight = FontWeight.SemiBold)
    }
}
