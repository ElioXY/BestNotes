package app.bestnotes.android.ui

import android.Manifest
import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.focusable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Add
import androidx.compose.material.icons.rounded.ArrowBack
import androidx.compose.material.icons.rounded.AutoAwesome
import androidx.compose.material.icons.rounded.Backspace
import androidx.compose.material.icons.rounded.Brush
import androidx.compose.material.icons.rounded.CameraAlt
import androidx.compose.material.icons.rounded.Check
import androidx.compose.material.icons.rounded.Close
import androidx.compose.material.icons.rounded.Delete
import androidx.compose.material.icons.rounded.Description
import androidx.compose.material.icons.rounded.Edit
import androidx.compose.material.icons.rounded.EmojiEmotions
import androidx.compose.material.icons.rounded.FlashOn
import androidx.compose.material.icons.rounded.Gesture
import androidx.compose.material.icons.rounded.Highlight
import androidx.compose.material.icons.rounded.Image
import androidx.compose.material.icons.rounded.Language
import androidx.compose.material.icons.rounded.Layers
import androidx.compose.material.icons.rounded.Mic
import androidx.compose.material.icons.rounded.PlayArrow
import androidx.compose.material.icons.rounded.PlayCircle
import androidx.compose.material.icons.rounded.Redo
import androidx.compose.material.icons.rounded.RotateRight
import androidx.compose.material.icons.rounded.Search
import androidx.compose.material.icons.rounded.Share
import androidx.compose.material.icons.rounded.Stop
import androidx.compose.material.icons.rounded.Straighten
import androidx.compose.material.icons.rounded.TextFields
import androidx.compose.material.icons.rounded.Timer
import androidx.compose.material.icons.rounded.Tune
import androidx.compose.material.icons.rounded.Undo
import androidx.compose.material.icons.rounded.ExpandLess
import androidx.compose.material.icons.rounded.ExpandMore
import androidx.compose.material.icons.rounded.SwapVert
import androidx.compose.material.icons.rounded.ZoomIn
import androidx.compose.material.icons.rounded.ZoomOut
import androidx.compose.material.icons.rounded.ZoomOutMap
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Slider
import androidx.compose.material3.Surface
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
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
import androidx.compose.ui.draw.clipToBounds
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.RectangleShape
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.input.key.Key
import androidx.compose.ui.input.key.KeyEventType
import androidx.compose.ui.input.key.isCtrlPressed
import androidx.compose.ui.input.key.isShiftPressed
import androidx.compose.ui.input.key.key
import androidx.compose.ui.input.key.onPreviewKeyEvent
import androidx.compose.ui.input.key.type
import androidx.compose.ui.layout.onGloballyPositioned
import androidx.compose.ui.layout.positionInRoot
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.window.Dialog
import app.bestnotes.android.AudioPlayer
import app.bestnotes.android.MediaUtils
import app.bestnotes.android.PdfStore
import app.bestnotes.android.Recorder
import app.bestnotes.shared.a11y.pageAccessibilitySummary
import app.bestnotes.shared.data.LibraryRepository
import app.bestnotes.shared.data.TaskRepository
import app.bestnotes.shared.i18n.AppStrings
import app.bestnotes.shared.study.Pomodoro
import app.bestnotes.shared.ink.RulerGuide
import app.bestnotes.shared.ink.clampRuler
import app.bestnotes.shared.ink.QUARTER_TURN
import app.bestnotes.shared.ink.defaultRuler
import app.bestnotes.shared.ink.rotateStrokes
import app.bestnotes.shared.ink.scaleStrokes
import app.bestnotes.shared.ink.selectionBounds
import app.bestnotes.shared.model.AudioRecording
import app.bestnotes.shared.model.EraserMode
import app.bestnotes.shared.model.HIGHLIGHTERS
import app.bestnotes.shared.model.HandwritingFont
import app.bestnotes.shared.model.ImageItem
import app.bestnotes.shared.model.InkStroke
import app.bestnotes.shared.model.Orientation
import app.bestnotes.shared.model.PEN_COLORS
import app.bestnotes.shared.model.Page
import app.bestnotes.shared.model.PaperColor
import app.bestnotes.shared.model.PaperStyle
import app.bestnotes.shared.model.PenStyle
import app.bestnotes.shared.model.Point
import app.bestnotes.shared.model.Settings
import app.bestnotes.shared.model.StickerItem
import app.bestnotes.shared.model.StrokeLineStyle
import app.bestnotes.shared.model.TextItem
import app.bestnotes.shared.model.Tool
import app.bestnotes.shared.model.newId
import app.bestnotes.shared.model.pageSize
import kotlinx.coroutines.delay
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt

/** Snapshot of the two-finger pan/zoom gesture on the paged canvas. */
private class PagedNav {
    var screenX = 0f
    var screenY = 0f
    var startZoom = 1f
    var fracX = 0.5f
    var fracY = 0.5f
}

@Composable
fun NotebookScreen(
    notebookId: String,
    repository: LibraryRepository,
    settings: Settings,
    pdfStore: PdfStore,
    taskRepository: TaskRepository,
    onSettingsChange: (Settings) -> Unit,
    onBack: () -> Unit,
    onLibraryChanged: () -> Unit,
    modifier: Modifier = Modifier,
    compact: Boolean = false,
    onOpenSplit: (String) -> Unit = {},
) {
    val context = LocalContext.current
    var notebook by remember(notebookId) { mutableStateOf(repository.library.notebooks[notebookId]) }
    var pages by remember(notebookId) {
        mutableStateOf(notebook?.pageIds?.mapNotNull { repository.library.pages[it] }.orEmpty())
    }
    var pageIndex by remember(notebookId) { mutableIntStateOf(0) }
    var tool by remember(notebookId) {
        mutableStateOf(
            settings.tool.takeIf {
                it in setOf(Tool.PEN, Tool.HIGHLIGHTER, Tool.ERASER, Tool.LASSO, Tool.TEXT, Tool.TAPE, Tool.LASER)
            } ?: Tool.PEN,
        )
    }
    var zoom by remember(notebookId) { mutableStateOf(1f) }
    var ruler by remember(notebookId) { mutableStateOf<RulerGuide?>(null) }
    var selectionIds by remember(notebookId) { mutableStateOf<Set<String>>(emptySet()) }
    var showPenDialog by remember { mutableStateOf(false) }
    var showRename by remember { mutableStateOf(false) }
    var showTopBar by remember { mutableStateOf(false) }
    val topBarPrefs = remember { context.getSharedPreferences(TopBarShortcut.PREFS, Context.MODE_PRIVATE) }
    var topBarShortcuts by remember { mutableStateOf(loadTopBarShortcuts(topBarPrefs)) }
    var showAi by remember { mutableStateOf(false) }
    val aiSession = remember { AiSession() }
    val aiScope = rememberCoroutineScope()
    var showSticker by remember { mutableStateOf(false) }
    var showStudy by remember { mutableStateOf(false) }
    var showSearch by remember { mutableStateOf(false) }
    var showShare by remember { mutableStateOf(false) }
    var showPages by remember { mutableStateOf(false) }
    var pendingTextPoint by remember { mutableStateOf<Point?>(null) }
    var textDraft by remember { mutableStateOf("") }
    var notice by remember { mutableStateOf<String?>(null) }
    var recording by remember { mutableStateOf(false) }
    var recElapsed by remember { mutableIntStateOf(0) }
    var playingId by remember { mutableStateOf<String?>(null) }
    var floating by remember { mutableStateOf<FloatingTarget?>(null) }
    val haptics = LocalHapticFeedback.current
    val pomodoroPrefs = remember { context.getSharedPreferences("bestnotes.pomodoro", Context.MODE_PRIVATE) }
    var pomodoroMinutes by remember { mutableIntStateOf(Pomodoro.clampMinutes(pomodoroPrefs.getInt("minutes", Pomodoro.DEFAULT_MINUTES))) }
    var pomodoroLeft by remember { mutableIntStateOf(pomodoroMinutes * 60) }
    var pomodoroRunning by remember { mutableStateOf(false) }
    var pomodoroDeadline by remember { mutableStateOf(0L) }
    var pomodoroVisible by remember { mutableStateOf(false) }
    var toolbarExpanded by remember { mutableStateOf(true) }
    var toolbarBottom by remember { mutableStateOf(false) }
    var infinite by remember(notebookId) { mutableStateOf(repository.library.notebooks[notebookId]?.infiniteCanvas == true) }
    val language = settings.language
    val quality = LocalQuality.current
    val focusRequester = remember { FocusRequester() }
    LaunchedEffect(Unit) { runCatching { focusRequester.requestFocus() } }
    val recorder = remember { Recorder(context) }

    val page = pages.getOrNull(pageIndex)
    val isTextDocument = page?.kind == "text"
    val pageId = page?.id ?: "none"
    var undoStack by remember(pageId) { mutableStateOf<List<Page>>(emptyList()) }
    var redoStack by remember(pageId) { mutableStateOf<List<Page>>(emptyList()) }

    val pdfBitmap = remember(pageId, page?.pdfId, page?.pdfPage) {
        val p = page
        val pdfId = p?.pdfId
        if (p != null && p.kind == "pdf" && pdfId != null) {
            pdfStore.renderPage(pdfId, p.pdfPage ?: 0, 1400)?.asImageBitmap()
        } else null
    }

    LaunchedEffect(notebookId) {
        if (notebook == null) onBack()
    }
    LaunchedEffect(pageId) {
        AudioPlayer.stop()
        playingId = null
        recorder.cancel()
        recording = false
    }
    LaunchedEffect(recording) {
        while (recording) {
            delay(1000)
            recElapsed++
        }
    }
    DisposableEffect(Unit) {
        onDispose {
            recorder.cancel()
            AudioPlayer.stop()
        }
    }
    LaunchedEffect(pomodoroRunning) {
        while (pomodoroRunning) {
            val remaining = ((pomodoroDeadline - System.currentTimeMillis() + 999L) / 1000L).toInt().coerceAtLeast(0)
            pomodoroLeft = remaining
            if (remaining <= 0) {
                pomodoroRunning = false
                haptics.performHapticFeedback(HapticFeedbackType.LongPress)
                break
            }
            delay(200)
        }
    }

    val nb = notebook ?: return
    val headerShortcuts = if (isTextDocument) listOf(TopBarShortcut.RENAME, TopBarShortcut.SHARE) else topBarShortcuts

    fun setPomodoroMinutes(minutes: Int) {
        val next = Pomodoro.clampMinutes(minutes)
        pomodoroMinutes = next
        pomodoroPrefs.edit().putInt("minutes", next).apply()
        if (!pomodoroRunning) pomodoroLeft = next * 60
    }

    fun togglePomodoro() {
        if (pomodoroRunning) {
            pomodoroRunning = false
        } else {
            val base = if (pomodoroLeft <= 0) pomodoroMinutes * 60 else pomodoroLeft
            pomodoroLeft = base
            pomodoroDeadline = System.currentTimeMillis() + base * 1000L
            pomodoroRunning = true
            pomodoroVisible = true
        }
    }

    fun resetPomodoro() {
        pomodoroRunning = false
        pomodoroLeft = pomodoroMinutes * 60
    }

    fun closePomodoroFloating() {
        if (pomodoroRunning) pomodoroRunning = false
        pomodoroVisible = false
    }

    fun savePage(updated: Page) {
        pages = pages.toMutableList().also { if (pageIndex in it.indices) it[pageIndex] = updated }
        repository.updatePage(updated)
        onLibraryChanged()
    }

    fun refreshPages(targetIndex: Int? = null) {
        val fresh = repository.library.notebooks[notebookId]
        notebook = fresh
        val freshPages = fresh?.pageIds?.mapNotNull { repository.library.pages[it] }.orEmpty()
        pages = freshPages
        pageIndex = (targetIndex ?: pageIndex).coerceIn(0, max(0, freshPages.lastIndex))
        onLibraryChanged()
    }

    val undoLimit = 40

    /** Saves a page and records the previous snapshot, so every page edit can be undone. */
    fun commitPage(next: Page, undoable: Boolean = true) {
        val current = pages.getOrNull(pageIndex) ?: return
        if (undoable) {
            undoStack = (undoStack + listOf(current)).takeLast(undoLimit)
            redoStack = emptyList()
        }
        savePage(next)
    }

    fun commitStrokes(next: List<InkStroke>, undoable: Boolean = true) {
        val current = pages.getOrNull(pageIndex) ?: return
        commitPage(current.copy(strokes = next), undoable)
    }

    fun undo() {
        val current = pages.getOrNull(pageIndex) ?: return
        val prev = undoStack.lastOrNull() ?: return
        redoStack = (redoStack + listOf(current)).takeLast(undoLimit)
        undoStack = undoStack.dropLast(1)
        savePage(prev)
    }

    fun redo() {
        val current = pages.getOrNull(pageIndex) ?: return
        val next = redoStack.lastOrNull() ?: return
        undoStack = (undoStack + listOf(current)).takeLast(undoLimit)
        redoStack = redoStack.dropLast(1)
        savePage(next)
    }

    fun chooseTool(next: Tool) {
        tool = next
        if (next != Tool.LASSO) selectionIds = emptySet()
        onSettingsChange(settings.copy(tool = next))
    }

    fun insertBitmap(bitmap: Bitmap, fraction: Float) {
        val current = pages.getOrNull(pageIndex) ?: return
        val (pw, ph) = pageSize(current.orientation)
        val dataUrl = MediaUtils.compressBitmap(bitmap, 1600)
        val bw = bitmap.width.coerceAtLeast(1).toDouble()
        val bh = bitmap.height.coerceAtLeast(1).toDouble()
        val scale = min(pw * fraction / bw, ph * fraction / bh)
        val w = max(60.0, bw * scale)
        val h = max(60.0, bh * scale)
        val item = ImageItem(
            id = newId(),
            x = (pw - w) / 2.0,
            y = (ph - h) / 2.0,
            width = w,
            height = h,
            src = dataUrl,
        )
        commitPage(current.copy(images = current.images + item))
    }

    fun addSticker(emoji: String) {
        val current = pages.getOrNull(pageIndex) ?: return
        val (pw, ph) = pageSize(current.orientation)
        val item = StickerItem(id = newId(), x = pw / 2 - 55, y = ph / 2 - 55, emoji = emoji, size = 110.0)
        commitPage(current.copy(stickers = current.stickers + item))
    }

    fun toggleRecording() {
        if (recorder.isRecording) {
            val result = recorder.stop()
            recording = false
            if (result != null) {
                val current = pages.getOrNull(pageIndex) ?: return
                val rec = AudioRecording(
                    id = newId(),
                    title = "Grabación ${(current.recordings?.size ?: 0) + 1}",
                    dataUrl = result.first,
                    duration = result.second,
                    createdAt = System.currentTimeMillis(),
                )
                commitPage(current.copy(recordings = (current.recordings ?: emptyList()) + rec))
            }
        } else {
            if (recorder.start()) {
                recording = true
                recElapsed = 0
            } else {
                notice = "No se pudo iniciar la grabación de audio."
            }
        }
    }

    fun deleteRecording(id: String) {
        val current = pages.getOrNull(pageIndex) ?: return
        if (playingId == id) {
            AudioPlayer.stop()
            playingId = null
        }
        commitPage(current.copy(recordings = current.recordings?.filterNot { it.id == id }))
    }

    fun pageText(target: Page?): String {
        if (target == null) return ""
        return (target.texts.map { it.text } + listOfNotNull(target.typed))
            .filter { it.isNotBlank() }
            .joinToString("\n\n")
    }

    fun fontKey(font: HandwritingFont): String = when (font) {
        HandwritingFont.HAND -> "hand"
        HandwritingFont.SYSTEM -> "system"
        HandwritingFont.SERIF -> "serif"
        HandwritingFont.MONO -> "mono"
    }

    fun insertAiText(text: String) {
        val current = pages.getOrNull(pageIndex) ?: return
        val (pw, _) = pageSize(current.orientation)
        val item = TextItem(
            id = newId(),
            x = 136.0,
            y = 220.0,
            width = min(960.0, pw - 220.0).coerceAtLeast(220.0),
            text = text.trim(),
            fontSize = 30.0,
            color = settings.penColor,
            font = fontKey(settings.handwritingFont),
        )
        commitPage(current.copy(texts = current.texts + item))
    }

    val imagePicker = rememberLauncherForActivityResult(ActivityResultContracts.GetContent()) { uri ->
        if (uri != null) {
            val bmp = runCatching {
                context.contentResolver.openInputStream(uri)?.use { BitmapFactory.decodeStream(it) }
            }.getOrNull()
            if (bmp != null) insertBitmap(bmp, 0.62f) else notice = "No se pudo abrir la imagen."
        }
    }
    val cameraLauncher = rememberLauncherForActivityResult(ActivityResultContracts.TakePicturePreview()) { bmp ->
        if (bmp != null) insertBitmap(bmp, 0.55f)
    }
    val recordPermission = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
        if (granted) toggleRecording() else notice = "Activa el permiso de micrófono para grabar audio."
    }

    fun toggleInfiniteCanvas() {
        val next = !infinite
        repository.setInfiniteCanvas(notebookId, next)
        notebook = repository.library.notebooks[notebookId]
        infinite = next
        selectionIds = emptySet()
        onLibraryChanged()
    }

    fun runTopBarShortcut(shortcut: TopBarShortcut) {
        when (shortcut) {
            TopBarShortcut.SEARCH -> showSearch = true
            TopBarShortcut.CANVAS -> if (!isTextDocument) toggleInfiniteCanvas()
            TopBarShortcut.PAGES -> showPages = true
            TopBarShortcut.SHARE -> showShare = true
            TopBarShortcut.RENAME -> showRename = true
            TopBarShortcut.ADD_PAGE -> if (!isTextDocument) {
                repository.addPage(notebookId)
                refreshPages(pages.size)
            }
            TopBarShortcut.AI -> showAi = true
            TopBarShortcut.STUDY -> showStudy = true
            TopBarShortcut.STICKER -> showSticker = true
            TopBarShortcut.RECORD -> if (recording) toggleRecording() else recordPermission.launch(Manifest.permission.RECORD_AUDIO)
            TopBarShortcut.BROWSER -> floating = FloatingTarget("https://www.google.com", "Navegador")
            TopBarShortcut.YOUTUBE -> floating = FloatingTarget("https://www.youtube.com", "YouTube")
        }
    }

    Box(
        modifier = modifier
            .fillMaxSize()
            .background(MaterialTheme.colorScheme.background)
            .focusRequester(focusRequester)
            .focusable()
            .onPreviewKeyEvent { event ->
                if (event.type != KeyEventType.KeyDown) return@onPreviewKeyEvent false
                val ctrl = event.isCtrlPressed
                if (!ctrl) return@onPreviewKeyEvent false
                when {
                    event.key == Key.Z && event.isShiftPressed -> { redo(); true }
                    event.key == Key.Z -> { undo(); true }
                    event.key == Key.Y -> { redo(); true }
                    event.key == Key.P -> { chooseTool(Tool.PEN); true }
                    event.key == Key.H -> { chooseTool(Tool.HIGHLIGHTER); true }
                    event.key == Key.E -> { chooseTool(Tool.ERASER); true }
                    event.key == Key.L -> { if (settings.enableLasso) chooseTool(Tool.LASSO); true }
                    event.key == Key.T -> { chooseTool(Tool.TEXT); true }
                    event.key == Key.Equals -> { zoom = (zoom + 0.25f).coerceAtMost(3f); true }
                    event.key == Key.Minus -> { zoom = (zoom - 0.25f).coerceAtLeast(0.75f); true }
                    event.key == Key.DirectionLeft -> { pageIndex = (pageIndex - 1).coerceAtLeast(0); true }
                    event.key == Key.DirectionRight -> { pageIndex = (pageIndex + 1).coerceAtMost(max(0, pages.lastIndex)); true }
                    else -> false
                }
            },
    ) {
    Column(modifier = Modifier.fillMaxSize()) {
        // ── Header ──────────────────────────────────────────────────────────
        Surface(color = GnBlueDeep, contentColor = Color.White) {
            Row(
                modifier = Modifier.fillMaxWidth().height(if (compact) 46.dp else 52.dp).padding(horizontal = 2.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                IconButton(onClick = onBack) { Icon(Icons.Rounded.ArrowBack, contentDescription = "Volver") }
                Column(modifier = Modifier.weight(1f).clickable { showRename = true }) {
                    Text(nb.title, fontSize = if (compact) 13.5.sp else 16.sp, fontWeight = FontWeight.SemiBold, maxLines = 1, overflow = TextOverflow.Ellipsis)
                    Text(
                        if (isTextDocument) "Documento de texto"
                        else "${pages.size} ${if (pages.size == 1) "página" else "páginas"} · ${pageIndex + 1}",
                        fontSize = 10.5.sp,
                        color = Color.White.copy(alpha = 0.75f),
                    )
                }
                if (compact) {
                    if (isTextDocument) {
                        IconButton(onClick = { showRename = true }) { Icon(Icons.Rounded.Edit, contentDescription = "Renombrar cuaderno") }
                        IconButton(onClick = { showShare = true }) { Icon(Icons.Rounded.Share, contentDescription = "Compartir") }
                    } else {
                        IconButton(onClick = { toggleInfiniteCanvas() }) { Icon(Icons.Rounded.ZoomOutMap, contentDescription = AppStrings.t(if (infinite) "canvas.paged" else "canvas.infinite", language)) }
                        IconButton(onClick = { showPages = true }) { Icon(Icons.Rounded.Description, contentDescription = "Páginas y papel") }
                    }
                } else {
                    for (shortcut in headerShortcuts) {
                        val label = when (shortcut) {
                            TopBarShortcut.CANVAS -> AppStrings.t(if (infinite) "canvas.paged" else "canvas.infinite", language)
                            TopBarShortcut.RECORD -> if (recording) "Detener grabación" else "Grabar audio"
                            else -> shortcut.title
                        }
                        IconButton(onClick = { runTopBarShortcut(shortcut) }) {
                            Icon(
                                if (shortcut == TopBarShortcut.RECORD && recording) Icons.Rounded.Stop else shortcut.icon,
                                contentDescription = label,
                            )
                        }
                    }
                    IconButton(onClick = { showTopBar = true }) { Icon(Icons.Rounded.Tune, contentDescription = "Personalizar barra") }
                }
            }
        }

        // ── Tools row (collapsible, dockable top or bottom) ─────────────────
        val toolsBlock: @Composable () -> Unit = {
        if (!toolbarExpanded) {
            Surface(color = MaterialTheme.colorScheme.surface, tonalElevation = 2.dp) {
                Row(
                    modifier = Modifier.fillMaxWidth().padding(horizontal = 6.dp, vertical = 2.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    ToolButton(Icons.Rounded.ExpandMore, AppStrings.t("toolbar.expand", language), false) { toolbarExpanded = true }
                    Text(
                        AppStrings.t("toolbar.expand", language),
                        fontSize = 11.5.sp,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        modifier = Modifier.clickable { toolbarExpanded = true },
                    )
                }
            }
        }
        if (toolbarExpanded) {
        Surface(color = MaterialTheme.colorScheme.surface, tonalElevation = 2.dp) {
            Row(
                modifier = Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()).padding(horizontal = 6.dp, vertical = 4.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                ToolButton(Icons.Rounded.ExpandLess, AppStrings.t("toolbar.collapse", language), false) { toolbarExpanded = false }
                ToolButton(Icons.Rounded.SwapVert, AppStrings.t(if (toolbarBottom) "toolbar.dockTop" else "toolbar.dockBottom", language), toolbarBottom) { toolbarBottom = !toolbarBottom }
                ToolButton(Icons.Rounded.Brush, AppStrings.t("tool.pen", language), tool == Tool.PEN) { chooseTool(Tool.PEN) }
                ToolButton(Icons.Rounded.Highlight, AppStrings.t("tool.highlighter", language), tool == Tool.HIGHLIGHTER) { chooseTool(Tool.HIGHLIGHTER) }
                ToolButton(Icons.Rounded.Backspace, AppStrings.t("tool.eraser", language), tool == Tool.ERASER) { chooseTool(Tool.ERASER) }
                if (settings.enableLasso) ToolButton(Icons.Rounded.Gesture, AppStrings.t("tool.lasso", language), tool == Tool.LASSO) { chooseTool(Tool.LASSO) }
                ToolButton(Icons.Rounded.TextFields, AppStrings.t("tool.text", language), tool == Tool.TEXT) { chooseTool(Tool.TEXT) }
                if (settings.enableTape) ToolButton(Icons.Rounded.Layers, AppStrings.t("tool.tape", language), tool == Tool.TAPE) { chooseTool(Tool.TAPE) }
                ToolButton(Icons.Rounded.FlashOn, AppStrings.t("tool.laser", language), tool == Tool.LASER) { chooseTool(Tool.LASER) }
                ToolButton(Icons.Rounded.Image, AppStrings.t("tool.image", language), false) { imagePicker.launch("image/*") }
                ToolButton(Icons.Rounded.EmojiEmotions, AppStrings.t("tool.sticker", language), false) { showSticker = true }
                ToolButton(Icons.Rounded.CameraAlt, AppStrings.t("tool.camera", language), false) { cameraLauncher.launch(null) }
                ToolButton(Icons.Rounded.Straighten, if (ruler == null) AppStrings.t("tool.ruler", language) else "Ocultar regla", ruler != null) {
                    ruler = if (ruler == null) {
                        val p = pages.getOrNull(pageIndex)
                        val (w, h) = if (p != null) pageSize(p.orientation) else pageSize(Orientation.PORTRAIT)
                        defaultRuler(w, h, settings.rulerUnit)
                    } else null
                }
                ToolButton(Icons.Rounded.Undo, AppStrings.t("tool.undo", language), false, enabled = undoStack.isNotEmpty()) { undo() }
                ToolButton(Icons.Rounded.Redo, AppStrings.t("tool.redo", language), false, enabled = redoStack.isNotEmpty()) { redo() }
                if (selectionIds.isNotEmpty()) {
                    ToolButton(Icons.Rounded.Delete, "Eliminar selección", true, tint = Color(0xFFD92D20)) {
                        val current = pages.getOrNull(pageIndex)
                        if (current != null) {
                            commitStrokes(current.strokes.filterNot { it.id in selectionIds })
                            selectionIds = emptySet()
                        }
                    }
                    ToolButton(Icons.Rounded.RotateRight, "Girar selección 90°", false) {
                        val current = pages.getOrNull(pageIndex) ?: return@ToolButton
                        val b = selectionBounds(current.strokes, selectionIds) ?: return@ToolButton
                        commitStrokes(rotateStrokes(current.strokes, selectionIds, QUARTER_TURN, b.x + b.w / 2.0, b.y + b.h / 2.0))
                    }
                    ToolButton(Icons.Rounded.ZoomIn, "Ampliar selección", false) {
                        val current = pages.getOrNull(pageIndex) ?: return@ToolButton
                        val b = selectionBounds(current.strokes, selectionIds) ?: return@ToolButton
                        commitStrokes(scaleStrokes(current.strokes, selectionIds, 1.15, b.x + b.w / 2.0, b.y + b.h / 2.0))
                    }
                    ToolButton(Icons.Rounded.ZoomOut, "Reducir selección", false) {
                        val current = pages.getOrNull(pageIndex) ?: return@ToolButton
                        val b = selectionBounds(current.strokes, selectionIds) ?: return@ToolButton
                        commitStrokes(scaleStrokes(current.strokes, selectionIds, 1.0 / 1.15, b.x + b.w / 2.0, b.y + b.h / 2.0))
                    }
                }
                ToolButton(
                    icon = if (recording) Icons.Rounded.Stop else Icons.Rounded.Mic,
                    label = if (recording) "Detener grabación" else "Grabar audio",
                    selected = recording,
                    tint = if (recording) Color(0xFFD92D20) else null,
                ) {
                    if (recording) toggleRecording() else recordPermission.launch(Manifest.permission.RECORD_AUDIO)
                }
                ToolButton(Icons.Rounded.AutoAwesome, "Asistente IA", false) { showAi = true }
                ToolButton(Icons.Rounded.Timer, "Herramientas de estudio", false) { showStudy = true }
                ToolButton(Icons.Rounded.Language, "Navegador", false) { floating = FloatingTarget("https://www.google.com", "Navegador") }
                ToolButton(Icons.Rounded.PlayCircle, "YouTube", false) { floating = FloatingTarget("https://www.youtube.com", "YouTube") }
                ToolButton(Icons.Rounded.Tune, "Ajustes del bolígrafo", false) { showPenDialog = true }
            }
        }

        // ── Colors row ──────────────────────────────────────────────────────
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

        } // toolbarExpanded
        } // toolsBlock
        if (!isTextDocument && !toolbarBottom) toolsBlock()

        // ── Recordings and recording status ─────────────────────────────────
        val recs = page?.recordings.orEmpty()
        if (!isTextDocument && (recording || recs.isNotEmpty())) {
            Surface(color = MaterialTheme.colorScheme.surfaceVariant) {
                Row(
                    modifier = Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()).padding(horizontal = 10.dp, vertical = 5.dp),
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    if (recording) {
                        Text(
                            "● Grabando %02d:%02d".format(recElapsed / 60, recElapsed % 60),
                            color = Color(0xFFD92D20),
                            fontSize = 12.sp,
                            fontWeight = FontWeight.Bold,
                        )
                    }
                    for (rec in recs) {
                        val isPlaying = playingId == rec.id
                        Surface(shape = RoundedCornerShape(14.dp), color = MaterialTheme.colorScheme.surface, tonalElevation = 1.dp) {
                            Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.padding(start = 4.dp)) {
                                IconButton(onClick = {
                                    val playing = AudioPlayer.toggle(context, rec)
                                    playingId = if (playing) rec.id else null
                                    if (playing) notice = null
                                }, modifier = Modifier.size(32.dp)) {
                                    Icon(
                                        if (isPlaying) Icons.Rounded.Stop else Icons.Rounded.PlayArrow,
                                        contentDescription = if (isPlaying) "Detener reproducción" else "Reproducir grabación",
                                        modifier = Modifier.size(19.dp),
                                        tint = GnBlueDeep,
                                    )
                                }
                                Text(
                                    "${rec.title} · %d:%02d".format(rec.duration.toInt() / 60, rec.duration.toInt() % 60),
                                    fontSize = 11.5.sp,
                                    fontWeight = FontWeight.Medium,
                                )
                                IconButton(onClick = { deleteRecording(rec.id) }, modifier = Modifier.size(30.dp)) {
                                    Icon(Icons.Rounded.Close, contentDescription = "Eliminar grabación", modifier = Modifier.size(15.dp))
                                }
                            }
                        }
                    }
                }
            }
        }

        // ── Page canvas / text document editor ──────────────────────────────
        if (isTextDocument && page != null) {
            TextDocumentEditor(
                text = page.typed.orEmpty(),
                onTextChange = { next ->
                    val current = pages.getOrNull(pageIndex)
                    if (current != null && current.typed.orEmpty() != next) {
                        val updated = current.copy(typed = next)
                        pages = pages.toMutableList().also { if (pageIndex in it.indices) it[pageIndex] = updated }
                        repository.updatePage(updated)
                        onLibraryChanged()
                    }
                },
                modifier = Modifier.weight(1f).fillMaxWidth(),
            )
        } else if (page == null) {
            Box(modifier = Modifier.weight(1f).fillMaxWidth(), contentAlignment = Alignment.Center) {
                Text("Esta página no está disponible.")
            }
        } else if (infinite) {
            InfiniteInkCanvas(
                page = page,
                tool = tool,
                penColor = settings.penColor,
                penWidth = settings.penWidth,
                penStyle = settings.penStyle,
                pressureSensitivity = settings.penPressure,
                lineStyle = settings.penLineStyle,
                highlighterColor = settings.highlighterColor,
                highlighterWidth = settings.highlighterWidth,
                eraserMode = settings.eraserMode,
                palmRejection = settings.palmRejection,
                backgroundImage = pdfBitmap,
                modifier = Modifier
                    .weight(1f)
                    .fillMaxWidth()
                    .background(MaterialTheme.colorScheme.background)
                    .semantics { contentDescription = pageAccessibilitySummary(page, language) },
                onStrokesCommit = { next -> commitStrokes(next) },
            )
        } else {
            val (pw, ph) = pageSize(page.orientation)
            BoxWithConstraints(
                modifier = Modifier.weight(1f).fillMaxWidth().background(MaterialTheme.colorScheme.background),
            ) {
                val fit = min(
                    (maxWidth.value - 24f) / pw.toFloat(),
                    (maxHeight.value - 24f) / ph.toFloat(),
                ).coerceAtLeast(0.05f)
                val density = LocalDensity.current
                val view = LocalView.current
                // Viewport pan/zoom: baseW/baseH are the page size in pixels at 100 % zoom.
                // When the zoomed page is larger than the viewport, scroll is the top-left
                // of the viewport in content pixels; otherwise the page stays centred.
                val baseW = with(density) { (pw * fit).dp.toPx() }.coerceAtLeast(1f)
                val baseH = with(density) { (ph * fit).dp.toPx() }.coerceAtLeast(1f)
                val viewportW = with(density) { maxWidth.toPx() }.coerceAtLeast(1f)
                val viewportH = with(density) { maxHeight.toPx() }.coerceAtLeast(1f)
                val contentW = baseW * zoom
                val contentH = baseH * zoom
                var scroll by remember(page.id) { mutableStateOf(Offset.Zero) }
                var viewportOrigin by remember { mutableStateOf(IntOffset.Zero) }
                val nav = remember(page.id) { PagedNav() }

                fun clampOffset(value: Offset, z: Float): Offset {
                    val w = baseW * z
                    val h = baseH * z
                    return Offset(
                        value.x.coerceIn(0f, max(0f, w - viewportW)),
                        value.y.coerceIn(0f, max(0f, h - viewportH)),
                    )
                }

                // Zoom changed from the dock or the keyboard: keep the scroll inside bounds.
                LaunchedEffect(zoom) { scroll = clampOffset(scroll, zoom) }

                val scrollX = if (contentW > viewportW) scroll.x.coerceIn(0f, contentW - viewportW) else 0f
                val scrollY = if (contentH > viewportH) scroll.y.coerceIn(0f, contentH - viewportH) else 0f
                val left = if (contentW > viewportW) -scrollX else (viewportW - contentW) / 2f
                val top = if (contentH > viewportH) -scrollY else (viewportH - contentH) / 2f

                Box(
                    modifier = Modifier
                        .fillMaxSize()
                        .clipToBounds()
                        .onGloballyPositioned { coords ->
                            val pos = coords.positionInRoot()
                            viewportOrigin = IntOffset(pos.x.roundToInt(), pos.y.roundToInt())
                        },
                ) {
                    Box(
                        modifier = Modifier
                            .offset { IntOffset((left + 0.5f).toInt(), (top + 0.5f).toInt()) }
                            .size(with(density) { contentW.toDp() }, with(density) { contentH.toDp() })
                            .then(if (quality.shadows) Modifier.shadow(6.dp, RectangleShape) else Modifier)
                            .clip(RectangleShape)
                            .semantics { contentDescription = pageAccessibilitySummary(page, language) },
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
                            shapeRecognition = settings.shapeRecognition,
                            eraserMode = settings.eraserMode,
                            backgroundImage = pdfBitmap,
                            modifier = Modifier.fillMaxSize(),
                            onStrokesCommit = { next -> commitStrokes(next) },
                            onSelectionChange = { selectionIds = it },
                            onRulerMove = { ruler = it },
                            onTextTap = { p ->
                                pendingTextPoint = p
                                textDraft = ""
                            },
                            onNavStart = { rawX, rawY ->
                                // Two fingers: remember the page point under them and the
                                // viewport origin in screen coordinates.
                                val loc = IntArray(2)
                                view.getLocationOnScreen(loc)
                                nav.screenX = (loc[0] + viewportOrigin.x).toFloat()
                                nav.screenY = (loc[1] + viewportOrigin.y).toFloat()
                                val z0 = zoom
                                val w0 = baseW * z0
                                val h0 = baseH * z0
                                val sx0 = scroll.x.coerceIn(0f, max(0f, w0 - viewportW))
                                val sy0 = scroll.y.coerceIn(0f, max(0f, h0 - viewportH))
                                val left0 = if (w0 > viewportW) -sx0 else (viewportW - w0) / 2f
                                val top0 = if (h0 > viewportH) -sy0 else (viewportH - h0) / 2f
                                val vx = rawX - nav.screenX
                                val vy = rawY - nav.screenY
                                nav.startZoom = z0
                                nav.fracX = ((vx - left0) / w0).coerceIn(0f, 1f)
                                nav.fracY = ((vy - top0) / h0).coerceIn(0f, 1f)
                            },
                            onNavMove = { rawX, rawY, factor ->
                                // Pinch + two-finger pan around the fingers, clamped to
                                // the 75 %..300 % zoom range of the dock.
                                val z1 = (nav.startZoom * factor).coerceIn(0.75f, 3f)
                                val w1 = baseW * z1
                                val h1 = baseH * z1
                                val vx = rawX - nav.screenX
                                val vy = rawY - nav.screenY
                                val nx = if (w1 > viewportW) (nav.fracX * w1 - vx).coerceIn(0f, w1 - viewportW) else 0f
                                val ny = if (h1 > viewportH) (nav.fracY * h1 - vy).coerceIn(0f, h1 - viewportH) else 0f
                                zoom = z1
                                scroll = Offset(nx, ny)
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
                                Text("${pageIndex + 1} / ${pages.size}", fontSize = 12.sp, fontWeight = FontWeight.SemiBold)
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
        if (!isTextDocument && toolbarBottom) toolsBlock()
    }
        floating?.let { target ->
            FloatingWebWindow(target = target, onClose = { floating = null })
        }
        if (pomodoroVisible) {
            FloatingPomodoro(
                secondsLeft = pomodoroLeft,
                totalMinutes = pomodoroMinutes,
                running = pomodoroRunning,
                onToggle = { togglePomodoro() },
                onReset = { resetPomodoro() },
                onClose = { closePomodoroFloating() },
            )
        }
        if (aiSession.floating) {
            FloatingAiWindow(
                session = aiSession,
                settings = settings,
                pageText = pageText(page),
                scope = aiScope,
                onInsert = { insertAiText(it) },
                onClose = { aiSession.floating = false },
            )
        }
    }

    if (showPenDialog) {
        PenSettingsDialog(
            settings = settings,
            onChange = onSettingsChange,
            onDismiss = { showPenDialog = false },
        )
    }

    if (showAi) {
        AiDialog(
            settings = settings,
            pageText = pageText(page),
            session = aiSession,
            scope = aiScope,
            onInsert = { insertAiText(it) },
            onOpenFloating = {
                showAi = false
                aiSession.floating = true
            },
            onDismiss = { showAi = false },
        )
    }

    if (showSticker) {
        StickerDialog(onPick = { addSticker(it) }, onDismiss = { showSticker = false })
    }

    if (showSearch) {
        SearchDialog(
            pages = pages,
            onSelect = { pageIndex = it.coerceIn(0, max(0, pages.lastIndex)) },
            onDismiss = { showSearch = false },
        )
    }

    if (showShare) {
        ShareDialog(notebookTitle = nb.title, pages = pages, pdfStore = pdfStore, currentPageIndex = pageIndex, onDismiss = { showShare = false })
    }

    if (showPages) {
        PagesDialog(
            pages = pages,
            pageIndex = pageIndex,
            onSelect = { pageIndex = it.coerceIn(0, max(0, pages.lastIndex)) },
            onAdd = {
                repository.addPage(notebookId)
                refreshPages(pages.size)
            },
            onDuplicate = { idx ->
                val target = pages.getOrNull(idx) ?: return@PagesDialog
                repository.duplicatePage(notebookId, target.id)
                refreshPages(idx + 1)
            },
            onDelete = { idx ->
                val target = pages.getOrNull(idx) ?: return@PagesDialog
                repository.deletePage(notebookId, target.id)
                refreshPages(min(idx, pages.size - 2).coerceAtLeast(0))
            },
            onChangePaper = { paper, bg, orientation ->
                val current = pages.getOrNull(pageIndex) ?: return@PagesDialog
                commitPage(current.copy(paper = paper, background = bg, orientation = orientation))
            },
            onDismiss = { showPages = false },
        )
    }

    if (showStudy) {
        val others = repository.library.notebooks.values
            .filter { it.id != notebookId }
            .sortedByDescending { it.lastOpenedAt }
            .map { it.id to it.title }
        StudyToolsDialog(
            taskRepository = taskRepository,
            otherNotebooks = others,
            onOpenSplit = { otherId ->
                showStudy = false
                onOpenSplit(otherId)
            },
            onCreateAndSplit = {
                val created = repository.createNotebook("blank")
                onLibraryChanged()
                showStudy = false
                onOpenSplit(created.id)
            },
            onOpenUrl = { url, title ->
                showStudy = false
                floating = FloatingTarget(url, title)
            },
            pomodoroMinutes = pomodoroMinutes,
            pomodoroLeft = pomodoroLeft,
            pomodoroRunning = pomodoroRunning,
            onPomodoroMinutes = { setPomodoroMinutes(it) },
            onPomodoroToggle = {
                val starting = !pomodoroRunning
                togglePomodoro()
                if (starting) showStudy = false
            },
            onPomodoroReset = { resetPomodoro() },
            onDismiss = { showStudy = false },
        )
    }

    if (showTopBar) {
        TopBarSettingsDialog(
            selection = topBarShortcuts,
            onChange = { next ->
                topBarShortcuts = next
                saveTopBarShortcuts(topBarPrefs, next)
            },
            onDismiss = { showTopBar = false },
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
        val (pw, _) = pageSize(page?.orientation ?: Orientation.PORTRAIT)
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
                                        font = fontKey(settings.handwritingFont),
                                    )
                                    commitPage(current.copy(texts = current.texts + item))
                                }
                                pendingTextPoint = null
                            },
                        ) { Text("Añadir") }
                    }
                }
            }
        }
    }

    notice?.let { text ->
        AlertDialog(
            onDismissRequest = { notice = null },
            title = { Text("BestNotes") },
            text = { Text(text) },
            confirmButton = { TextButton(onClick = { notice = null }) { Text("Aceptar") } },
        )
    }
}

@Composable
private fun TextDocumentEditor(
    text: String,
    onTextChange: (String) -> Unit,
    modifier: Modifier = Modifier,
) {
    val scroll = rememberScrollState()
    val words = remember(text) {
        if (text.isBlank()) 0 else text.trim().split(Regex("\\s+")).count { it.isNotEmpty() }
    }
    Column(modifier = modifier.background(Color(0xFFEFE8DA)).imePadding()) {
        Box(modifier = Modifier.weight(1f).fillMaxWidth().padding(12.dp)) {
            Surface(
                shape = RoundedCornerShape(14.dp),
                color = Color(0xFFFFFDF9),
                shadowElevation = 4.dp,
                modifier = Modifier.fillMaxSize(),
            ) {
                Box(modifier = Modifier.fillMaxSize().verticalScroll(scroll)) {
                    if (text.isEmpty()) {
                        Text(
                            "Empieza a escribir…",
                            color = Color(0xFF9A8F80),
                            fontSize = 16.sp,
                            modifier = Modifier.padding(horizontal = 18.dp, vertical = 18.dp),
                        )
                    }
                    BasicTextField(
                        value = text,
                        onValueChange = onTextChange,
                        modifier = Modifier.fillMaxWidth().padding(horizontal = 14.dp, vertical = 14.dp).defaultMinSize(minHeight = 240.dp),
                        textStyle = TextStyle(fontSize = 16.sp, lineHeight = 26.sp, color = Color(0xFF241C14)),
                        cursorBrush = SolidColor(GnBlue),
                    )
                }
            }
        }
        Surface(color = Color(0xFFFFFDF9), tonalElevation = 1.dp) {
            Row(
                modifier = Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 7.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text(
                    if (words == 1) "1 palabra" else "$words palabras",
                    fontSize = 11.5.sp,
                    fontWeight = FontWeight.Medium,
                    color = Color(0xFF6F6253),
                )
                Spacer(Modifier.weight(1f))
                Text(
                    "Guardado automático",
                    fontSize = 11.5.sp,
                    fontWeight = FontWeight.Medium,
                    color = Color(0xFF6F6253),
                )
            }
        }
    }
}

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
        !enabled -> MaterialTheme.colorScheme.onSurface.copy(alpha = 0.3f)
        tint != null -> tint
        selected -> Color.White
        else -> MaterialTheme.colorScheme.onSurface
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
        Surface(shape = RoundedCornerShape(22.dp), color = MaterialTheme.colorScheme.surface) {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .verticalScroll(rememberScrollState())
                    .padding(18.dp),
            ) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Text("Ajustes del bolígrafo", modifier = Modifier.weight(1f), fontWeight = FontWeight.Bold, fontSize = 17.sp)
                    IconButton(onClick = onDismiss) { Icon(Icons.Rounded.Close, contentDescription = "Cerrar ajustes") }
                }

                Text("Punta", fontSize = 12.sp, fontWeight = FontWeight.Bold, color = MaterialTheme.colorScheme.onSurfaceVariant)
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

                Spacer(Modifier.height(10.dp))
                Text("Borrador", fontSize = 12.sp, fontWeight = FontWeight.Bold)
                Spacer(Modifier.height(6.dp))
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    PenChip("Por trazo", settings.eraserMode == EraserMode.STROKE) {
                        onChange(settings.copy(eraserMode = EraserMode.STROKE))
                    }
                    PenChip("Por píxel", settings.eraserMode == EraserMode.PIXEL) {
                        onChange(settings.copy(eraserMode = EraserMode.PIXEL))
                    }
                }

                Text("Ancho del subrayador · ${settings.highlighterWidth.toInt()}", fontSize = 12.sp, fontWeight = FontWeight.Bold, modifier = Modifier.padding(top = 10.dp))
                Slider(
                    value = settings.highlighterWidth.toFloat(),
                    onValueChange = { onChange(settings.copy(highlighterWidth = it.toDouble())) },
                    valueRange = 8f..36f,
                )

                Spacer(Modifier.height(10.dp))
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
        color = if (selected) GnBlue else MaterialTheme.colorScheme.surfaceVariant,
        contentColor = if (selected) Color.White else MaterialTheme.colorScheme.onSurfaceVariant,
        modifier = Modifier.clickable { onClick() },
    ) {
        Text(label, modifier = Modifier.padding(horizontal = 12.dp, vertical = 8.dp), fontSize = 12.5.sp, fontWeight = FontWeight.SemiBold)
    }
}
