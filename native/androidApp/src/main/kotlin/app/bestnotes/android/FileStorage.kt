package app.bestnotes.android

import app.bestnotes.shared.data.SharedStorage
import java.io.File

/** Native file storage backed by the app's private files directory. */
class FileStorage(private val file: File) : SharedStorage {
    override fun load(): String? = if (file.exists()) runCatching { file.readText() }.getOrNull() else null

    override fun save(text: String) {
        runCatching {
            file.parentFile?.mkdirs()
            file.writeText(text)
        }
    }
}
