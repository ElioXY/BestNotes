package app.bestnotes.android

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import app.bestnotes.android.ui.BestNotesTheme
import app.bestnotes.android.ui.LibraryScreen
import app.bestnotes.android.ui.NotebookScreen
import app.bestnotes.shared.data.LibraryRepository
import app.bestnotes.shared.data.SettingsRepository
import java.io.File

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val storage = FileStorage(File(filesDir, "bestnotes-library.json"))
        val settingsStorage = FileStorage(File(filesDir, "bestnotes-settings.json"))
        val repository = LibraryRepository(storage)
        val settingsRepository = SettingsRepository(settingsStorage)
        setContent {
            BestNotesApp(repository, settingsRepository)
        }
    }
}

private sealed interface Screen {
    data object Library : Screen
    data class Notebook(val id: String) : Screen
}

@Composable
private fun BestNotesApp(repository: LibraryRepository, settingsRepository: SettingsRepository) {
    var screen by remember { mutableStateOf<Screen>(Screen.Library) }
    var settings by remember { mutableStateOf(settingsRepository.settings) }
    var libraryTick by remember { mutableIntStateOf(0) }

    fun refreshLibrary() {
        libraryTick++
    }

    fun updateSettings(next: app.bestnotes.shared.model.Settings) {
        settings = settingsRepository.update { next }
    }

    BestNotesTheme(theme = settings.theme) {
        Surface(modifier = Modifier.fillMaxSize(), color = MaterialTheme.colorScheme.background) {
            // Reading libraryTick makes the library screen refresh after repository edits.
            val library = remember(libraryTick, screen) { repository.library }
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
                    onToggleTheme = {
                        val next = when (settings.theme) {
                            app.bestnotes.shared.model.ThemeMode.LIGHT -> app.bestnotes.shared.model.ThemeMode.DARK
                            else -> app.bestnotes.shared.model.ThemeMode.LIGHT
                        }
                        updateSettings(settings.copy(theme = next))
                    },
                )

                is Screen.Notebook -> NotebookScreen(
                    notebookId = current.id,
                    repository = repository,
                    settings = settings,
                    onSettingsChange = ::updateSettings,
                    onBack = {
                        refreshLibrary()
                        screen = Screen.Library
                    },
                    onLibraryChanged = ::refreshLibrary,
                )
            }
        }
    }
}
