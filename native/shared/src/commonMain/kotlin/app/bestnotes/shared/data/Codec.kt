package app.bestnotes.shared.data

import app.bestnotes.shared.model.DEFAULT_SETTINGS
import app.bestnotes.shared.model.Library
import app.bestnotes.shared.model.Settings
import kotlinx.serialization.ExperimentalSerializationApi
import kotlinx.serialization.json.Json

/** Storage hook implemented per platform (SQLite on Android, SQLite on iOS, memory in tests). */
interface SharedStorage {
    fun load(): String?
    /** Returns false when the data could not be written (for example a full disk). */
    fun save(text: String): Boolean
}

object InMemoryStorage : SharedStorage {
    var value: String? = null
    var failWrites: Boolean = false
    override fun load(): String? = value
    override fun save(text: String): Boolean {
        if (failWrites) return false
        value = text
        return true
    }
}

@OptIn(ExperimentalSerializationApi::class)
val BestNotesJson = Json {
    ignoreUnknownKeys = true
    encodeDefaults = false
    explicitNulls = false
    classDiscriminator = "type"
}

object LibraryCodec {
    fun decode(text: String?): Library {
        if (text.isNullOrBlank()) return Library()
        return runCatching { BestNotesJson.decodeFromString(Library.serializer(), text) }.getOrElse { Library() }
    }

    fun encode(library: Library): String = BestNotesJson.encodeToString(Library.serializer(), library)
}

object SettingsCodec {
    fun decode(text: String?): Settings {
        if (text.isNullOrBlank()) return DEFAULT_SETTINGS
        return runCatching { BestNotesJson.decodeFromString(Settings.serializer(), text) }
            .getOrElse { DEFAULT_SETTINGS }
    }

    fun encode(settings: Settings): String = BestNotesJson.encodeToString(Settings.serializer(), settings)
}

class SettingsRepository(private val storage: SharedStorage) {
    var settings: Settings = SettingsCodec.decode(storage.load())
        private set

    fun update(transform: (Settings) -> Settings): Settings {
        settings = transform(settings)
        storage.save(SettingsCodec.encode(settings))
        return settings
    }
}
