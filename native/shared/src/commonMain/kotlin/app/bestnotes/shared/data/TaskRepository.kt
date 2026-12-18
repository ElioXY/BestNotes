package app.bestnotes.shared.data

import app.bestnotes.shared.currentTimeMillis
import app.bestnotes.shared.model.StudyTask
import app.bestnotes.shared.model.newId
import kotlinx.serialization.builtins.ListSerializer

/** Study tasks kept on the device (not part of cloud sync). */
class TaskRepository(
    private val storage: SharedStorage,
    private val clock: () -> Long = { currentTimeMillis() },
) {
    var tasks: List<StudyTask> = decode(storage.load())
        private set

    private fun decode(text: String?): List<StudyTask> {
        if (text.isNullOrBlank()) return emptyList()
        return runCatching { BestNotesJson.decodeFromString(ListSerializer(StudyTask.serializer()), text) }
            .getOrElse { emptyList() }
    }

    private fun persist(next: List<StudyTask>) {
        tasks = next
        storage.save(BestNotesJson.encodeToString(ListSerializer(StudyTask.serializer()), next))
    }

    fun add(title: String, dueAt: Long? = null): StudyTask? {
        val clean = title.trim()
        if (clean.isEmpty()) return null
        val task = StudyTask(
            id = newId(),
            title = clean.take(140),
            dueAt = dueAt,
            done = false,
            createdAt = clock(),
        )
        persist(listOf(task) + tasks)
        return task
    }

    fun toggle(id: String) {
        val now = clock()
        persist(tasks.map { task ->
            if (task.id != id) task
            else task.copy(done = !task.done, doneAt = if (task.done) null else now)
        })
    }

    fun remove(id: String) {
        persist(tasks.filterNot { it.id == id })
    }
}

object AiPrompts {
    const val SUMMARY_SYSTEM =
        "Eres un asistente de estudio. Resume en el idioma del texto original, con títulos cortos y viñetas. Destaca definiciones, fórmulas y fechas. Máximo 220 palabras."
    const val EDIT_SYSTEM =
        "Corrige la ortografía, la gramática y mejora la claridad manteniendo el significado y el idioma original. Devuelve solo el texto corregido, sin comentarios."

    fun defaultSystemPrompt(language: String): String =
        if (language == "en") {
            "You are the AI assistant built into BestNotes, a notes app. Answer clearly, helpfully and concisely. Use the provided note context when asked to summarize, organize or explain notes. Use Markdown when it improves readability."
        } else {
            "Eres el asistente de IA integrado en BestNotes, una app de notas y apuntes. Responde en español, de forma clara, útil y concisa. Cuando el usuario pida resumir, organizar o explicar sus notas, usa el contexto proporcionado. Usa Markdown cuando ayude a la legibilidad."
        }

    fun translateSystem(language: String): String = "Traduce al $language. Devuelve solo la traducción."
}
