package app.bestnotes.android

import app.bestnotes.shared.data.AiPrompts
import app.bestnotes.shared.model.AiSettings
import app.bestnotes.shared.model.AIProvider
import org.json.JSONArray
import org.json.JSONObject
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL
import java.net.URLEncoder

/** Bring-your-own-key AI client. Supports OpenAI, Anthropic, Gemini, OpenRouter and OpenAI-compatible endpoints. */
object AiClient {
    private fun defaultBase(provider: AIProvider): String = when (provider) {
        AIProvider.OPENAI -> "https://api.openai.com/v1"
        AIProvider.ANTHROPIC -> "https://api.anthropic.com/v1"
        AIProvider.GOOGLE -> "https://generativelanguage.googleapis.com/v1beta"
        AIProvider.OPENROUTER -> "https://openrouter.ai/api/v1"
        AIProvider.CUSTOM -> ""
    }

    data class Message(val role: String, val content: String)

    fun providerModels(provider: AIProvider): List<String> = when (provider) {
        AIProvider.OPENAI -> listOf("gpt-4o-mini", "gpt-4o", "gpt-4.1-mini", "gpt-4.1", "o4-mini")
        AIProvider.ANTHROPIC -> listOf("claude-sonnet-4-5", "claude-haiku-4-5", "claude-opus-4-1", "claude-3-5-sonnet-latest")
        AIProvider.GOOGLE -> listOf("gemini-2.5-flash", "gemini-2.5-pro", "gemini-2.5-flash-lite", "gemini-2.0-flash")
        AIProvider.OPENROUTER -> listOf("openai/gpt-4o-mini", "anthropic/claude-sonnet-4.5", "google/gemini-2.5-flash", "meta-llama/llama-3.3-70b-instruct")
        AIProvider.CUSTOM -> listOf("llama3.2", "qwen2.5", "mistral")
    }

    fun providerLabel(provider: AIProvider): String = when (provider) {
        AIProvider.OPENAI -> "OpenAI"
        AIProvider.ANTHROPIC -> "Anthropic (Claude)"
        AIProvider.GOOGLE -> "Google Gemini"
        AIProvider.OPENROUTER -> "OpenRouter"
        AIProvider.CUSTOM -> "Compatible OpenAI"
    }

    fun chat(ai: AiSettings, messages: List<Message>, maxTokens: Int = 1200, temperature: Double = 0.7): String {
        if (ai.apiKey.isBlank() && ai.provider != AIProvider.CUSTOM) {
            throw IOException("Añade tu API key en Ajustes → IA")
        }
        val base = (ai.baseUrl.ifBlank { defaultBase(ai.provider) }).trimEnd('/')
        if (base.isBlank()) throw IOException("Configura la URL base del proveedor")
        return when (ai.provider) {
            AIProvider.ANTHROPIC -> callAnthropic(base, ai, messages, maxTokens, temperature)
            AIProvider.GOOGLE -> callGoogle(base, ai, messages, maxTokens, temperature)
            else -> callOpenAiCompatible(base, ai, messages, maxTokens, temperature)
        }
    }

    private fun request(url: String, headers: Map<String, String>, body: JSONObject, method: String = "POST"): JSONObject {
        val conn = (URL(url).openConnection() as HttpURLConnection).apply {
            requestMethod = method
            connectTimeout = 20_000
            readTimeout = 90_000
            doInput = true
            if (method != "GET") doOutput = true
            setRequestProperty("Content-Type", "application/json")
            headers.forEach { (k, v) -> setRequestProperty(k, v) }
        }
        try {
            if (method != "GET") {
                conn.outputStream.use { it.write(body.toString().toByteArray(Charsets.UTF_8)) }
            }
            val code = conn.responseCode
            val text = (if (code in 200..299) conn.inputStream else conn.errorStream)?.bufferedReader(Charsets.UTF_8)?.use { it.readText() }.orEmpty()
            if (code !in 200..299) {
                val message = runCatching {
                    val json = JSONObject(text)
                    json.optJSONObject("error")?.optString("message")?.takeIf { it.isNotBlank() }
                        ?: json.optString("message").takeIf { it.isNotBlank() }
                        ?: json.optString("error").takeIf { it.isNotBlank() }
                }.getOrNull() ?: "Error $code"
                throw IOException(message)
            }
            return JSONObject(text.ifBlank { "{}" })
        } finally {
            conn.disconnect()
        }
    }

    private fun callOpenAiCompatible(base: String, ai: AiSettings, messages: List<Message>, maxTokens: Int, temperature: Double): String {
        val headers = mutableMapOf<String, String>()
        if (ai.apiKey.isNotBlank()) headers["Authorization"] = "Bearer ${ai.apiKey}"
        if (ai.provider == AIProvider.OPENROUTER) {
            headers["HTTP-Referer"] = "https://bestnotes.app"
            headers["X-Title"] = "BestNotes"
        }
        val arr = JSONArray()
        messages.forEach { arr.put(JSONObject().put("role", it.role).put("content", it.content)) }
        val body = JSONObject()
            .put("model", ai.model)
            .put("messages", arr)
            .put("temperature", temperature)
            .put("max_tokens", maxTokens)
            .put("stream", false)
        val json = request("$base/chat/completions", headers, body)
        return json.optJSONArray("choices")?.optJSONObject(0)?.optJSONObject("message")?.optString("content").orEmpty()
    }

    private fun callAnthropic(base: String, ai: AiSettings, messages: List<Message>, maxTokens: Int, temperature: Double): String {
        val system = messages.filter { it.role == "system" }.joinToString("\n\n") { it.content }
        val arr = JSONArray()
        messages.filter { it.role != "system" }.forEach { arr.put(JSONObject().put("role", it.role).put("content", it.content)) }
        val body = JSONObject()
            .put("model", ai.model)
            .put("max_tokens", maxTokens)
            .put("temperature", temperature)
            .put("messages", arr)
        if (system.isNotBlank()) body.put("system", system)
        val json = request(
            "$base/messages",
            mapOf("x-api-key" to ai.apiKey, "anthropic-version" to "2023-06-01"),
            body,
        )
        val content = json.optJSONArray("content")
        if (content == null) return ""
        val out = StringBuilder()
        for (i in 0 until content.length()) {
            val part = content.optJSONObject(i) ?: continue
            if (part.optString("type") == "text") out.append(part.optString("text"))
        }
        return out.toString()
    }

    private fun callGoogle(base: String, ai: AiSettings, messages: List<Message>, maxTokens: Int, temperature: Double): String {
        val key = URLEncoder.encode(ai.apiKey, "UTF-8")
        val model = URLEncoder.encode(ai.model, "UTF-8")
        val system = messages.filter { it.role == "system" }.joinToString("\n\n") { it.content }
        val contents = JSONArray()
        messages.filter { it.role != "system" }.forEach { m ->
            val parts = JSONArray().put(JSONObject().put("text", m.content))
            contents.put(
                JSONObject()
                    .put("role", if (m.role == "assistant") "model" else "user")
                    .put("parts", parts),
            )
        }
        val body = JSONObject()
            .put("contents", contents)
            .put("generationConfig", JSONObject().put("temperature", temperature).put("maxOutputTokens", maxTokens))
        if (system.isNotBlank()) {
            body.put("systemInstruction", JSONObject().put("parts", JSONArray().put(JSONObject().put("text", system))))
        }
        val json = request("$base/models/$model:generateContent?key=$key", emptyMap(), body)
        val parts = json.optJSONArray("candidates")?.optJSONObject(0)?.optJSONObject("content")?.optJSONArray("parts")
        if (parts == null) return ""
        val out = StringBuilder()
        for (i in 0 until parts.length()) out.append(parts.optJSONObject(i)?.optString("text").orEmpty())
        return out.toString()
    }

    fun testConnection(ai: AiSettings): String {
        val reply = chat(
            ai,
            listOf(Message("system", "Responde solo con la palabra OK."), Message("user", "ping")),
            maxTokens = 10,
        )
        return reply.trim().ifEmpty { "OK" }
    }

    fun summarize(ai: AiSettings, text: String): String = chat(
        ai,
        listOf(
            Message("system", AiPrompts.SUMMARY_SYSTEM + "\n" + AiPrompts.defaultSystemPrompt(ai.language)),
            Message("user", "Resume estas notas:\n\n" + text.take(14000)),
        ),
        maxTokens = 900,
    )

    fun edit(ai: AiSettings, text: String): String = chat(
        ai,
        listOf(Message("system", AiPrompts.EDIT_SYSTEM), Message("user", text.take(14000))),
        maxTokens = 1600,
    )

    fun translate(ai: AiSettings, text: String, language: String): String = chat(
        ai,
        listOf(Message("system", AiPrompts.translateSystem(language)), Message("user", text.take(14000))),
        maxTokens = 1800,
    )

    fun ask(ai: AiSettings, question: String, context: String): String {
        val system = AiPrompts.defaultSystemPrompt(ai.language) + (if (ai.systemPrompt.isNotBlank()) "\n" + ai.systemPrompt else "")
        val user = if (context.isBlank()) question else "Contexto de mis apuntes:\n\n${context.take(12000)}\n\nPregunta: $question"
        return chat(ai, listOf(Message("system", system), Message("user", user)), maxTokens = 1400)
    }
}
