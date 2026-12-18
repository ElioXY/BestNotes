package app.bestnotes.android

import app.bestnotes.shared.data.BestNotesJson
import app.bestnotes.shared.data.LibraryRepository
import app.bestnotes.shared.data.SettingsRepository
import app.bestnotes.shared.model.Library
import app.bestnotes.shared.model.newId
import app.bestnotes.shared.sync.ApiError
import app.bestnotes.shared.sync.LoginRequest
import app.bestnotes.shared.sync.PullRequest
import app.bestnotes.shared.sync.PullResponse
import app.bestnotes.shared.sync.PushRequest
import app.bestnotes.shared.sync.PushResponse
import app.bestnotes.shared.sync.RegisterRequest
import app.bestnotes.shared.sync.TokenResponse
import app.bestnotes.shared.sync.changesSince
import kotlinx.serialization.encodeToString
import org.json.JSONObject
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL
import java.net.URLEncoder
import java.util.Base64
import javax.crypto.SecretKeyFactory
import javax.crypto.spec.PBEKeySpec

data class SyncOutcome(val pushed: Int, val pulled: Int, val serverTime: Long)

/** Native HTTP sync client for the bundled Rust server protocol. */
class SyncClient(
    private val repository: LibraryRepository,
    private val settingsRepository: SettingsRepository,
    private val pdfStore: PdfStore,
) {
    fun deriveAuthKey(email: String, password: String): String {
        val salt = "bestnotes:${email.trim().lowercase()}".toByteArray(Charsets.UTF_8)
        val spec = PBEKeySpec(password.toCharArray(), salt, 120_000, 256)
        val bits = SecretKeyFactory.getInstance("PBKDF2WithHmacSHA256").generateSecret(spec).encoded
        return Base64.getEncoder().encodeToString(bits)
    }

    private fun normalizeUrl(url: String): String = url.trim().trimEnd('/')

    private fun ensureDevice() {
        val sync = settingsRepository.settings.sync
        if (sync.deviceId.isBlank()) {
            settingsRepository.update { s -> s.copy(sync = s.sync.copy(deviceId = newId())) }
        }
        val name = settingsRepository.settings.sync.deviceName
        if (name.isBlank()) {
            settingsRepository.update { s -> s.copy(sync = s.sync.copy(deviceName = "Este dispositivo")) }
        }
    }

    private fun call(serverUrl: String, path: String, body: JSONObject): String {
        val url = normalizeUrl(serverUrl) + path
        val conn = (URL(url).openConnection() as HttpURLConnection).apply {
            requestMethod = "POST"
            connectTimeout = 20_000
            readTimeout = 45_000
            doInput = true
            doOutput = true
            setRequestProperty("Content-Type", "application/json")
        }
        try {
            conn.outputStream.use { it.write(body.toString().toByteArray(Charsets.UTF_8)) }
            val code = conn.responseCode
            val text = (if (code in 200..299) conn.inputStream else conn.errorStream)?.bufferedReader(Charsets.UTF_8)?.use { it.readText() }.orEmpty()
            if (code !in 200..299) {
                val message = runCatching { JSONObject(text).optString("error") }.getOrNull()?.takeIf { it.isNotBlank() } ?: "Error $code"
                throw IOException(message)
            }
            return text
        } finally {
            conn.disconnect()
        }
    }

    fun register(serverUrl: String, email: String, password: String) {
        authenticate(serverUrl, email, password, register = true)
    }

    fun login(serverUrl: String, email: String, password: String) {
        authenticate(serverUrl, email, password, register = false)
    }

    private fun authenticate(serverUrl: String, email: String, password: String, register: Boolean) {
        if (serverUrl.isBlank()) throw IOException("Introduce la URL del servidor")
        if (email.isBlank() || password.length < 6) throw IOException("Email y contraseña (mín. 6 caracteres) obligatorios")
        ensureDevice()
        val sync = settingsRepository.settings.sync
        val authKey = deriveAuthKey(email, password)
        val requestJson = if (register) {
            BestNotesJson.encodeToString(
                RegisterRequest.serializer(),
                RegisterRequest(email = email.trim().lowercase(), authKey = authKey, deviceId = sync.deviceId, deviceName = sync.deviceName),
            )
        } else {
            BestNotesJson.encodeToString(
                LoginRequest.serializer(),
                LoginRequest(email = email.trim().lowercase(), authKey = authKey, deviceId = sync.deviceId, deviceName = sync.deviceName),
            )
        }
        val body = JSONObject(requestJson)
        val response = call(serverUrl, if (register) "/api/register" else "/api/login", body)
        val token = BestNotesJson.decodeFromString(TokenResponse.serializer(), response).token
        settingsRepository.update { s ->
            s.copy(
                sync = s.sync.copy(
                    enabled = true,
                    serverUrl = normalizeUrl(serverUrl),
                    email = email.trim().lowercase(),
                    sessionToken = token,
                    lastSyncedAt = 0L,
                ),
            )
        }
    }

    fun logout() {
        settingsRepository.update { s ->
            s.copy(sync = s.sync.copy(enabled = false, sessionToken = "", lastSyncedAt = 0L))
        }
    }

    fun syncNow(): SyncOutcome {
        val sync = settingsRepository.settings.sync
        if (!sync.enabled || sync.serverUrl.isBlank() || sync.sessionToken.isBlank()) {
            throw IOException("Activa la sincronización en Ajustes → Sincronización")
        }
        val since = sync.lastSyncedAt
        val pullBody = JSONObject(BestNotesJson.encodeToString(PullRequest.serializer(), PullRequest(token = sync.sessionToken, since = since)))
        val pullText = call(sync.serverUrl, "/api/pull", pullBody)
        val pull = BestNotesJson.decodeFromString(PullResponse.serializer(), pullText)
        val pulled = repository.applyRemote(
            Library(
                notebooks = pull.notebooks,
                pages = pull.pages,
                folders = pull.folders,
                pdfs = pull.pdfs,
                deleted = pull.deleted,
            ),
        )

        // Download PDF blobs referenced by pulled rows (best effort).
        for (pdfId in repository.library.pdfs.keys) {
            if (!pdfStore.has(pdfId)) {
                runCatching {
                    val url = normalizeUrl(sync.serverUrl) + "/api/blob/" + URLEncoder.encode(pdfId, "UTF-8") + "?token=" + URLEncoder.encode(sync.sessionToken, "UTF-8")
                    val conn = (URL(url).openConnection() as HttpURLConnection).apply {
                        requestMethod = "GET"
                        connectTimeout = 15_000
                        readTimeout = 60_000
                    }
                    try {
                        if (conn.responseCode in 200..299) {
                            val bytes = conn.inputStream.use { it.readBytes() }
                            if (bytes.isNotEmpty()) pdfStore.saveBytes(pdfId, bytes)
                        }
                    } finally {
                        conn.disconnect()
                    }
                }
            }
        }

        // Upload new local PDF blobs (best effort).
        for (pdf in repository.library.pdfs.values) {
            if (pdf.updatedAt > since) {
                val bytes = pdfStore.readBytes(pdf.id) ?: continue
                runCatching {
                    val url = normalizeUrl(sync.serverUrl) + "/api/blob/" + URLEncoder.encode(pdf.id, "UTF-8") + "?token=" + URLEncoder.encode(sync.sessionToken, "UTF-8")
                    val conn = (URL(url).openConnection() as HttpURLConnection).apply {
                        requestMethod = "PUT"
                        connectTimeout = 15_000
                        readTimeout = 60_000
                        doOutput = true
                        setRequestProperty("Content-Type", "application/pdf")
                    }
                    try {
                        conn.outputStream.use { it.write(bytes) }
                        conn.responseCode
                    } finally {
                        conn.disconnect()
                    }
                }
            }
        }

        val base = repository.library.changesSince(since)
        val pushPayload = base.copy(token = sync.sessionToken)
        val pushText = call(sync.serverUrl, "/api/push", JSONObject(BestNotesJson.encodeToString(PushRequest.serializer(), pushPayload)))
        val push = BestNotesJson.decodeFromString(PushResponse.serializer(), pushText)
        val pushed = base.notebooks.size + base.pages.size + base.folders.size + base.pdfs.size +
            base.deleted.notebooks.size + base.deleted.pages.size + base.deleted.folders.size + base.deleted.pdfs.size
        settingsRepository.update { s -> s.copy(sync = s.sync.copy(lastSyncedAt = push.serverTime)) }
        return SyncOutcome(pushed = pushed, pulled = pulled, serverTime = push.serverTime)
    }
}
