package app.bestnotes.android

import android.app.ActivityManager
import android.content.Context
import android.net.Uri
import android.os.Bundle
import android.provider.OpenableColumns
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.width
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import app.bestnotes.android.ui.BestNotesTheme
import app.bestnotes.android.ui.LibraryScreen
import app.bestnotes.android.ui.LocalAppLanguage
import app.bestnotes.android.ui.LocalQuality
import app.bestnotes.android.ui.NotebookScreen
import app.bestnotes.android.ui.OnboardingDialog
import app.bestnotes.android.ui.SettingsDialog
import app.bestnotes.shared.data.LibraryRepository
import app.bestnotes.shared.data.SettingsRepository
import app.bestnotes.shared.data.TaskRepository
import app.bestnotes.shared.i18n.AppStrings
import app.bestnotes.shared.model.newId
import app.bestnotes.shared.perf.QualityProfile
import app.bestnotes.shared.perf.qualityFor
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.io.File

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val database = BestNotesDatabase(applicationContext)
        val storageError = mutableStateOf<String?>(null)
        val onStorageError: (String) -> Unit = { storageError.value = "full" }
        val storage = SqliteStorage(database, "library", File(filesDir, "bestnotes-library.json"), onStorageError)
        val settingsStorage = SqliteStorage(database, "settings", File(filesDir, "bestnotes-settings.json"), onStorageError)
        val taskStorage = SqliteStorage(database, "tasks", File(filesDir, "bestnotes-tasks.json"), onStorageError)
        val repository = LibraryRepository(storage)
        val settingsRepository = SettingsRepository(settingsStorage)
        val taskRepository = TaskRepository(taskStorage)
        val pdfStore = PdfStore(applicationContext)
        val syncClient = SyncClient(repository, settingsRepository, pdfStore)
        val activityManager = getSystemService(Context.ACTIVITY_SERVICE) as? ActivityManager
        val memory = ActivityManager.MemoryInfo()
        activityManager?.getMemoryInfo(memory)
        val quality = qualityFor(
            ramMb = (memory.totalMem / (1024L * 1024L)).toInt(),
            lowRamDevice = activityManager?.isLowRamDevice ?: false,
            cpuCores = Runtime.getRuntime().availableProcessors(),
        )
        setContent {
            BestNotesApp(
                repository = repository,
                settingsRepository = settingsRepository,
                taskRepository = taskRepository,
                pdfStore = pdfStore,
                syncClient = syncClient,
                quality = quality,
                storageError = storageError.value,
                onClearStorageError = { storageError.value = null },
            )
        }
    }
}

private sealed interface Screen {
    data object Library : Screen
    data class Notebook(val id: String) : Screen
    data class Split(val leftId: String, val rightId: String) : Screen
}

@Composable
private fun BestNotesApp(
    repository: LibraryRepository,
    settingsRepository: SettingsRepository,
    taskRepository: TaskRepository,
    pdfStore: PdfStore,
    syncClient: SyncClient,
    quality: QualityProfile,
    storageError: String?,
    onClearStorageError: () -> Unit,
) {
    var screen by remember { mutableStateOf<Screen>(Screen.Library) }
    var selectedId by remember { mutableStateOf<String?>(null) }
    var settings by remember { mutableStateOf(settingsRepository.settings) }
    var libraryTick by remember { mutableIntStateOf(0) }
    var showSettings by remember { mutableStateOf(false) }
    var message by remember { mutableStateOf<String?>(null) }
    val scope = rememberCoroutineScope()
    val context = LocalContext.current

    fun refreshLibrary() {
        libraryTick++
    }

    fun updateSettings(next: app.bestnotes.shared.model.Settings) {
        settings = settingsRepository.update { next }
    }

    fun openCreated(nb: app.bestnotes.shared.model.Notebook) {
        repository.openNotebook(nb.id)
        refreshLibrary()
        selectedId = nb.id
        screen = Screen.Notebook(nb.id)
    }

    /** Imports a PDF as a notebook or a plain text file as a text document, inside [folderId]. */
    fun importDocument(uri: Uri, folderId: String?) {
        scope.launch {
            val doc = withContext(Dispatchers.IO) {
                runCatching {
                    val resolver = context.contentResolver
                    var name = ""
                    resolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)?.use { c ->
                        if (c.moveToFirst()) {
                            val idx = c.getColumnIndex(OpenableColumns.DISPLAY_NAME)
                            if (idx >= 0) name = c.getString(idx) ?: ""
                        }
                    }
                    val mime = resolver.getType(uri)
                    val bytes = resolver.openInputStream(uri)?.use { it.readBytes() } ?: ByteArray(0)
                    Triple(name, mime, bytes)
                }.getOrNull()
            }
            if (doc == null) {
                message = "No se pudo leer el archivo."
                return@launch
            }
            val (name, mime, bytes) = doc
            val isPdf = name.endsWith(".pdf", ignoreCase = true) || mime == "application/pdf"
            if (isPdf) {
                val info = withContext(Dispatchers.IO) {
                    runCatching {
                        val id = newId()
                        pdfStore.saveBytes(id, bytes)
                        val count = pdfStore.countPages(id)
                        if (count <= 0) {
                            pdfStore.fileFor(id).delete()
                            null
                        } else {
                            PdfImportInfo(id, name.ifEmpty { "Documento.pdf" }, bytes.size.toLong(), count)
                        }
                    }.getOrNull()
                }
                if (info == null) {
                    message = "El PDF no es válido o está cifrado."
                    return@launch
                }
                val nb = repository.importPdfNotebook(info.id, info.name, info.size, info.pageCount, folderId)
                openCreated(nb)
            } else {
                if (bytes.isEmpty()) {
                    message = "No se pudo leer el archivo."
                    return@launch
                }
                val body = String(bytes, Charsets.UTF_8).removePrefix("\uFEFF")
                val fallback = AppStrings.translate("Documento de texto", settings.language)
                val title = name.substringBeforeLast('.').trim().ifEmpty { fallback }
                val nb = repository.createTextDocument(title = title, text = body, folderId = folderId)
                openCreated(nb)
            }
        }
    }

    CompositionLocalProvider(LocalQuality provides quality, LocalAppLanguage provides settings.language) {
        BestNotesTheme(theme = settings.theme, highContrast = settings.highContrast) {
            Surface(modifier = Modifier.fillMaxSize(), color = MaterialTheme.colorScheme.background) {
                BoxWithConstraints(modifier = Modifier.fillMaxSize()) {
                    val wide = maxWidth >= 840.dp
                    val library = remember(libraryTick, screen, settings) { repository.library }

                    @Composable
                    fun LibraryPane(modifier: Modifier = Modifier) {
                        Box(modifier = modifier) {
                            LibraryScreen(
                                library = library,
                                onCreate = { templateId, folderId ->
                                    val nb = repository.createNotebook(templateId, folderId = folderId)
                                    openCreated(nb)
                                },
                                onCreateText = { folderId ->
                                    val fallback = AppStrings.translate("Documento de texto", settings.language)
                                    val nb = repository.createTextDocument(title = fallback, folderId = folderId)
                                    openCreated(nb)
                                },
                                onOpen = { id ->
                                    repository.openNotebook(id)
                                    refreshLibrary()
                                    if (wide) {
                                        selectedId = id
                                        screen = Screen.Library
                                    } else {
                                        screen = Screen.Notebook(id)
                                    }
                                },
                                onDelete = { id ->
                                    repository.deleteNotebook(id)
                                    if (selectedId == id) selectedId = null
                                    refreshLibrary()
                                },
                                onToggleFavorite = { id ->
                                    repository.toggleFavorite(id)
                                    refreshLibrary()
                                },
                                onImportDocument = ::importDocument,
                                onOpenSettings = { showSettings = true },
                                onCreateFolder = { name ->
                                    repository.createFolder(name)
                                    refreshLibrary()
                                },
                                onDeleteFolder = { id ->
                                    repository.deleteFolder(id)
                                    refreshLibrary()
                                },
                                onMoveNotebook = { id, folderId ->
                                    repository.moveNotebookToFolder(id, folderId)
                                    refreshLibrary()
                                },
                            )
                        }
                    }

                    @Composable
                    fun NotebookPane(
                        id: String,
                        modifier: Modifier = Modifier,
                        compact: Boolean = false,
                        backTo: String? = null,
                    ) {
                        NotebookScreen(
                            notebookId = id,
                            repository = repository,
                            settings = settings,
                            pdfStore = pdfStore,
                            taskRepository = taskRepository,
                            onSettingsChange = ::updateSettings,
                            onBack = {
                                refreshLibrary()
                                selectedId = null
                                screen = if (backTo != null) Screen.Notebook(backTo) else Screen.Library
                            },
                            onLibraryChanged = ::refreshLibrary,
                            modifier = modifier,
                            compact = compact,
                            onOpenSplit = { otherId ->
                                refreshLibrary()
                                selectedId = null
                                screen = Screen.Split(id, otherId)
                            },
                        )
                    }

                    val current = screen
                    if (wide && (current is Screen.Library || current is Screen.Notebook)) {
                        // Large tablets: library sidebar with the open notebook next to it.
                        val openId = selectedId ?: (current as? Screen.Notebook)?.id
                        if (openId == null) {
                            LibraryPane(Modifier.fillMaxSize())
                        } else {
                            Row(modifier = Modifier.fillMaxSize()) {
                                Box(modifier = Modifier.width(380.dp).fillMaxHeight()) {
                                    LibraryPane(Modifier.fillMaxSize())
                                }
                                NotebookPane(id = openId, modifier = Modifier.weight(1f))
                            }
                        }
                    } else {
                        when (current) {
                            is Screen.Library -> LibraryPane(Modifier.fillMaxSize())
                            is Screen.Notebook -> NotebookPane(id = current.id)
                            is Screen.Split -> Box(modifier = Modifier.fillMaxSize()) {
                                Row(modifier = Modifier.fillMaxSize()) {
                                    NotebookPane(
                                        id = current.leftId,
                                        modifier = Modifier.weight(1f),
                                        compact = true,
                                    )
                                    NotebookPane(
                                        id = current.rightId,
                                        modifier = Modifier.weight(1f),
                                        compact = true,
                                        backTo = current.leftId,
                                    )
                                }
                            }
                        }
                    }
                }

                if (showSettings) {
                    SettingsDialog(
                        settings = settings,
                        onSettingsChange = ::updateSettings,
                        repository = repository,
                        settingsRepository = settingsRepository,
                        syncClient = syncClient,
                        pdfStore = pdfStore,
                        onDataChanged = {
                            settings = settingsRepository.settings
                            libraryTick++
                        },
                        onDismiss = { showSettings = false },
                    )
                }
            }

            if (!settings.onboardingSeen) {
                OnboardingDialog(
                    language = settings.language,
                    onDone = { updateSettings(settings.copy(onboardingSeen = true)) },
                )
            }
        }
    }

    if (storageError != null) {
        val english = settings.language == "en"
        AlertDialog(
            onDismissRequest = onClearStorageError,
            title = { Text("BestNotes") },
            text = { Text(AppStrings.t("storage.full", settings.language)) },
            confirmButton = {
                TextButton(onClick = onClearStorageError) { Text(if (english) "OK" else "Aceptar") }
            },
        )
    }

    message?.let { text ->
        AlertDialog(
            onDismissRequest = { message = null },
            title = { Text("BestNotes") },
            text = { Text(AppStrings.translate(text, settings.language)) },
            confirmButton = {
                TextButton(onClick = { message = null }) { Text(AppStrings.translate("Aceptar", settings.language)) }
            },
        )
    }
}
