package app.bestnotes.android

import android.net.Uri
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import app.bestnotes.android.ui.BestNotesTheme
import app.bestnotes.android.ui.LibraryScreen
import app.bestnotes.android.ui.NotebookScreen
import app.bestnotes.android.ui.SettingsDialog
import app.bestnotes.shared.data.LibraryRepository
import app.bestnotes.shared.data.SettingsRepository
import app.bestnotes.shared.data.TaskRepository
import app.bestnotes.shared.model.newId
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.io.File

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val storage = FileStorage(File(filesDir, "bestnotes-library.json"))
        val settingsStorage = FileStorage(File(filesDir, "bestnotes-settings.json"))
        val taskStorage = FileStorage(File(filesDir, "bestnotes-tasks.json"))
        val repository = LibraryRepository(storage)
        val settingsRepository = SettingsRepository(settingsStorage)
        val taskRepository = TaskRepository(taskStorage)
        val pdfStore = PdfStore(applicationContext)
        val syncClient = SyncClient(repository, settingsRepository, pdfStore)
        setContent {
            BestNotesApp(repository, settingsRepository, taskRepository, pdfStore, syncClient)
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
) {
    var screen by remember { mutableStateOf<Screen>(Screen.Library) }
    var settings by remember { mutableStateOf(settingsRepository.settings) }
    var libraryTick by remember { mutableIntStateOf(0) }
    var showSettings by remember { mutableStateOf(false) }
    var message by remember { mutableStateOf<String?>(null) }
    val scope = rememberCoroutineScope()

    fun refreshLibrary() {
        libraryTick++
    }

    fun updateSettings(next: app.bestnotes.shared.model.Settings) {
        settings = settingsRepository.update { next }
    }

    fun importPdf(uri: Uri) {
        scope.launch {
            val info = withContext(Dispatchers.IO) {
                runCatching {
                    val id = newId()
                    pdfStore.importFromUri(uri, id)
                }.getOrNull()
            }
            if (info == null) {
                message = "No se pudo importar el PDF. Comprueba que el archivo sea válido."
                return@launch
            }
            val nb = repository.importPdfNotebook(info.id, info.name, info.size, info.pageCount)
            repository.openNotebook(nb.id)
            refreshLibrary()
            screen = Screen.Notebook(nb.id)
        }
    }

    BestNotesTheme(theme = settings.theme) {
        Surface(modifier = Modifier.fillMaxSize(), color = MaterialTheme.colorScheme.background) {
            val library = remember(libraryTick, screen, settings) { repository.library }
            when (val current = screen) {
                is Screen.Library -> LibraryScreen(
                    library = library,
                    onCreate = { templateId ->
                        val nb = repository.createNotebook(templateId)
                        repository.openNotebook(nb.id)
                        refreshLibrary()
                        screen = Screen.Notebook(nb.id)
                    },
                    onOpen = { id ->
                        repository.openNotebook(id)
                        refreshLibrary()
                        screen = Screen.Notebook(id)
                    },
                    onDelete = { id ->
                        repository.deleteNotebook(id)
                        refreshLibrary()
                    },
                    onToggleFavorite = { id ->
                        repository.toggleFavorite(id)
                        refreshLibrary()
                    },
                    onImportPdf = ::importPdf,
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

                is Screen.Notebook -> NotebookScreen(
                    notebookId = current.id,
                    repository = repository,
                    settings = settings,
                    pdfStore = pdfStore,
                    taskRepository = taskRepository,
                    onSettingsChange = ::updateSettings,
                    onBack = {
                        refreshLibrary()
                        screen = Screen.Library
                    },
                    onLibraryChanged = ::refreshLibrary,
                    onOpenSplit = { otherId ->
                        refreshLibrary()
                        screen = Screen.Split(current.id, otherId)
                    },
                )

                is Screen.Split -> Box(modifier = Modifier.fillMaxSize()) {
                    Row(modifier = Modifier.fillMaxSize()) {
                        NotebookScreen(
                            notebookId = current.leftId,
                            repository = repository,
                            settings = settings,
                            pdfStore = pdfStore,
                            taskRepository = taskRepository,
                            onSettingsChange = ::updateSettings,
                            onBack = {
                                refreshLibrary()
                                screen = Screen.Library
                            },
                            onLibraryChanged = ::refreshLibrary,
                            modifier = Modifier.weight(1f),
                            compact = true,
                            onOpenSplit = { otherId ->
                                refreshLibrary()
                                screen = Screen.Split(current.leftId, otherId)
                            },
                        )
                        NotebookScreen(
                            notebookId = current.rightId,
                            repository = repository,
                            settings = settings,
                            pdfStore = pdfStore,
                            taskRepository = taskRepository,
                            onSettingsChange = ::updateSettings,
                            onBack = {
                                refreshLibrary()
                                screen = Screen.Notebook(current.leftId)
                            },
                            onLibraryChanged = ::refreshLibrary,
                            modifier = Modifier.weight(1f),
                            compact = true,
                            onOpenSplit = { otherId ->
                                refreshLibrary()
                                screen = Screen.Split(current.leftId, otherId)
                            },
                        )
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
    }

    message?.let { text ->
        AlertDialog(
            onDismissRequest = { message = null },
            title = { Text("BestNotes") },
            text = { Text(text) },
            confirmButton = { TextButton(onClick = { message = null }) { Text("Aceptar") } },
        )
    }
}
