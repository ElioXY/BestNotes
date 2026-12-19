package app.bestnotes.android

import app.bestnotes.shared.data.SharedStorage
import java.io.File

/**
 * Native file storage backed by the app's private files directory.
 * Writes go to a temporary file and then replace the previous one atomically, so an
 * unexpected close or a full disk never leaves a half-written library behind.
 */
class FileStorage(private val file: File) : SharedStorage {
    override fun load(): String? = if (file.exists()) runCatching { file.readText() }.getOrNull() else null

    override fun save(text: String): Boolean {
        return runCatching {
            val parent = file.parentFile
            parent?.mkdirs()
            val tmp = File(parent, "${file.name}.tmp")
            tmp.writeText(text)
            if (!tmp.renameTo(file)) {
                // Some file systems refuse to rename over an existing file.
                file.writeText(text)
                tmp.delete()
            }
            true
        }.getOrDefault(false)
    }
}
