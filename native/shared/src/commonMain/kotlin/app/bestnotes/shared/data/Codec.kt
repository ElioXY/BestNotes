package app.bestnotes.shared.data

import app.bestnotes.shared.model.DEFAULT_SETTINGS
import app.bestnotes.shared.model.Library
import app.bestnotes.shared.model.Settings
import kotlinx.serialization.ExperimentalSerializationApi
import kotlinx.serialization.json.Json

/** Storage hook implemented per platform (file on Android, file on iOS). */
interface SharedStorage {
    fun load(): String?
    fun save(text: String)
}

object InMemoryStorage : SharedStorage {
    var value: String? = null
    override fun load(): String? = value
    override fun save(text: String) {
        value = text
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
