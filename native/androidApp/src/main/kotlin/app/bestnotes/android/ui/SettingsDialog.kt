package app.bestnotes.android.ui

import android.content.Context
import android.content.Intent
import android.net.Uri
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.ArrowBack
import androidx.compose.material.icons.rounded.Close
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import app.bestnotes.android.AiClient
import app.bestnotes.android.BackupUtils
import app.bestnotes.android.PdfStore
import app.bestnotes.android.ShareUtils
import app.bestnotes.android.SyncClient
import app.bestnotes.shared.data.LibraryRepository
import app.bestnotes.shared.data.SettingsRepository
import app.bestnotes.shared.model.AIProvider
import app.bestnotes.shared.model.HandwritingFont
import app.bestnotes.shared.model.PaperColor
import app.bestnotes.shared.model.PaperStyle
import app.bestnotes.shared.model.Settings
import app.bestnotes.shared.model.ThemeMode
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

private enum class SettingsSection { ROOT, AI, SYNC, WRITING, DATA }

private const val PRIVACY_URL = "https://elioxy.github.io/BestNotes/privacy.html"
private const val SUPPORT_URL = "https://github.com/ElioXY/BestNotes/issues"

private fun openUrl(context: Context, url: String) {
    runCatching { context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url))) }
}

@Composable
fun SettingsDialog(
    settings: Settings,
    onSettingsChange: (Settings) -> Unit,
    repository: LibraryRepository,
    settingsRepository: SettingsRepository,
    syncClient: SyncClient,
    pdfStore: PdfStore,
    onDataChanged: () -> Unit,
    onDismiss: () -> Unit,
) {
    var section by remember { mutableStateOf(SettingsSection.ROOT) }
    val scope = rememberCoroutineScope()
    val context = LocalContext.current
    var busy by remember { mutableStateOf(false) }
    var message by remember { mutableStateOf<String?>(null) }

    var serverDraft by remember(settings.sync.serverUrl) { mutableStateOf(settings.sync.serverUrl) }
    var emailDraft by remember(settings.sync.email) { mutableStateOf(settings.sync.email) }
    var passwordDraft by remember { mutableStateOf("") }
    var registerMode by remember { mutableStateOf(false) }
    var passwordVisible by remember { mutableStateOf(false) }
    var providerBaseDraft by remember(settings.ai.baseUrl) { mutableStateOf(settings.ai.baseUrl) }
    var deviceDraft by remember(settings.sync.deviceName) { mutableStateOf(settings.sync.deviceName) }

    val backupPicker = rememberLauncherForActivityResult(ActivityResultContracts.OpenDocument()) { uri ->
        if (uri != null) {
            scope.launch {
                busy = true
                val res = withContext(Dispatchers.IO) {
                    runCatching { BackupUtils.import(context, uri, repository, pdfStore) }
                }
                busy = false
                res.onSuccess {
                    message = "Copia importada · $it elementos"
                    onDataChanged()
                }.onFailure { message = it.message ?: "No se pudo importar" }
            }
        }
    }

    Dialog(
        onDismissRequest = onDismiss,
        properties = DialogProperties(usePlatformDefaultWidth = false),
    ) {
        Surface(
            modifier = Modifier.fillMaxWidth().padding(14.dp).heightIn(max = 720.dp),
            shape = RoundedCornerShape(22.dp),
            color = MaterialTheme.colorScheme.surface,
        ) {
            Column(modifier = Modifier.padding(18.dp)) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    if (section != SettingsSection.ROOT) {
                        IconButton(onClick = { section = SettingsSection.ROOT; message = null }) {
                            Icon(Icons.Rounded.ArrowBack, contentDescription = "Volver")
                        }
                    }
                    Text(
                        when (section) {
                            SettingsSection.ROOT -> "Ajustes"
                            SettingsSection.AI -> "Inteligencia artificial"
                            SettingsSection.SYNC -> "Sincronización"
                            SettingsSection.WRITING -> "Escritura y papel"
                            SettingsSection.DATA -> "Datos y dispositivo"
                        },
                        modifier = Modifier.weight(1f),
                        fontWeight = FontWeight.Bold,
                        fontSize = 19.sp,
                    )
                    IconButton(onClick = onDismiss) {
                        Icon(Icons.Rounded.Close, contentDescription = "Cerrar ajustes")
                    }
                }

                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .verticalScroll(rememberScrollState())
                        .padding(top = 6.dp),
                ) {
                    when (section) {
                        SettingsSection.ROOT -> {
                            SectionTitle("Tema")
                            ChipRow {
                                ChoiceChip("Automático", settings.theme == ThemeMode.SYSTEM) {
                                    onSettingsChange(settings.copy(theme = ThemeMode.SYSTEM))
                                }
                                ChoiceChip("Claro", settings.theme == ThemeMode.LIGHT) {
                                    onSettingsChange(settings.copy(theme = ThemeMode.LIGHT))
                                }
                                ChoiceChip("Oscuro", settings.theme == ThemeMode.DARK) {
                                    onSettingsChange(settings.copy(theme = ThemeMode.DARK))
                                }
                            }
                            SectionTitle("Idioma")
                            ChipRow {
                                ChoiceChip("Español", settings.language == "es") {
                                    onSettingsChange(settings.copy(language = "es"))
                                }
                                ChoiceChip("English", settings.language == "en") {
                                    onSettingsChange(settings.copy(language = "en"))
                                }
                            }
                            SectionTitle("Accesibilidad")
                            ToggleRow("Alto contraste", settings.highContrast) {
                                onSettingsChange(settings.copy(highContrast = it))
                            }
                            SectionTitle("Funciones")
                            SettingsRow(
                                "Inteligencia artificial",
                                if (settings.ai.apiKey.isBlank() && settings.ai.provider != AIProvider.CUSTOM) "Sin API key" else AiClient.providerLabel(settings.ai.provider),
                            ) { section = SettingsSection.AI }
                            SettingsRow(
                                "Sincronización en la nube",
                                if (settings.sync.enabled) settings.sync.email else "Desactivada",
                            ) { section = SettingsSection.SYNC }
                            SettingsRow("Escritura y papel", "Plantilla, puente y gestos") { section = SettingsSection.WRITING }
                            SettingsRow("Datos y dispositivo", "Copias de seguridad") { section = SettingsSection.DATA }
                            SectionTitle("Privacidad y soporte")
                            SettingsRow("Política de privacidad", "elioxy.github.io/BestNotes/privacy.html") {
                                openUrl(context, PRIVACY_URL)
                            }
                            SettingsRow("Soporte", "github.com/ElioXY/BestNotes/issues") {
                                openUrl(context, SUPPORT_URL)
                            }
                            Text(
                                "BestNotes 2.2.11 · Apps nativas Android e iOS con lógica KMP compartida.",
                                modifier = Modifier.padding(top = 16.dp),
                                fontSize = 11.5.sp,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                            )
                        }

                        SettingsSection.AI -> {
                            SectionTitle("Proveedor")
                            ChipRow {
                                AIProvider.values().forEach { provider ->
                                    ChoiceChip(AiClient.providerLabel(provider), settings.ai.provider == provider) {
                                        val models = AiClient.providerModels(provider)
                                        onSettingsChange(settings.copy(ai = settings.ai.copy(provider = provider, model = models.first())))
                                    }
                                }
                            }
                            OutlinedTextField(
                                value = settings.ai.apiKey,
                                onValueChange = { onSettingsChange(settings.copy(ai = settings.ai.copy(apiKey = it.trim()))) },
                                modifier = Modifier.fillMaxWidth().padding(top = 10.dp),
                                label = { Text("API key") },
                                singleLine = true,
                                visualTransformation = if (passwordVisible) androidx.compose.ui.text.input.VisualTransformation.None else PasswordVisualTransformation(),
                                trailingIcon = {
                                    TextButton(onClick = { passwordVisible = !passwordVisible }) {
                                        Text(if (passwordVisible) "Ocultar" else "Ver")
                                    }
                                },
                            )
                            Text(
                                "Tu clave se guarda solo en este dispositivo y viaja directamente al proveedor que elijas.",
                                fontSize = 11.sp,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                                modifier = Modifier.padding(top = 4.dp),
                            )
                            SectionTitle("Modelo")
                            ChipRow {
                                AiClient.providerModels(settings.ai.provider).forEach { model ->
                                    ChoiceChip(model, settings.ai.model == model) {
                                        onSettingsChange(settings.copy(ai = settings.ai.copy(model = model)))
                                    }
                                }
                            }
                            OutlinedTextField(
                                value = settings.ai.model,
                                onValueChange = { onSettingsChange(settings.copy(ai = settings.ai.copy(model = it))) },
                                modifier = Modifier.fillMaxWidth().padding(top = 8.dp),
                                label = { Text("Modelo") },
                                singleLine = true,
                            )
                            OutlinedTextField(
                                value = providerBaseDraft,
                                onValueChange = {
                                    providerBaseDraft = it
                                    onSettingsChange(settings.copy(ai = settings.ai.copy(baseUrl = it.trim())))
                                },
                                modifier = Modifier.fillMaxWidth().padding(top = 8.dp),
                                label = { Text("URL base (opcional)") },
                                placeholder = { Text(if (settings.ai.provider == AIProvider.CUSTOM) "http://192.168.1.10:11434/v1" else "Usar la URL del proveedor") },
                                singleLine = true,
                            )
                            OutlinedTextField(
                                value = settings.ai.systemPrompt,
                                onValueChange = { onSettingsChange(settings.copy(ai = settings.ai.copy(systemPrompt = it))) },
                                modifier = Modifier.fillMaxWidth().padding(top = 8.dp),
                                label = { Text("Instrucciones del sistema (opcional)") },
                                minLines = 2,
                            )
                            SectionTitle("Idioma")
                            ChipRow {
                                ChoiceChip("Español", settings.ai.language == "es") {
                                    onSettingsChange(settings.copy(ai = settings.ai.copy(language = "es")))
                                }
                                ChoiceChip("English", settings.ai.language == "en") {
                                    onSettingsChange(settings.copy(ai = settings.ai.copy(language = "en")))
                                }
                            }
                            Button(
                                onClick = {
                                    scope.launch {
                                        busy = true
                                        message = "Probando conexión…"
                                        val res = withContext(Dispatchers.IO) { runCatching { AiClient.testConnection(settings.ai) } }
                                        busy = false
                                        message = res.fold(
                                            onSuccess = { "Conexión correcta · ${it.take(30)}" },
                                            onFailure = { it.message ?: "Error de conexión" },
                                        )
                                    }
                                },
                                enabled = !busy,
                                modifier = Modifier.fillMaxWidth().padding(top = 12.dp),
                            ) { Text(if (busy) "Probando…" else "Probar conexión") }
                        }

                        SettingsSection.SYNC -> {
                            if (!settings.sync.enabled) {
                                OutlinedTextField(
                                    value = serverDraft,
                                    onValueChange = { serverDraft = it },
                                    modifier = Modifier.fillMaxWidth(),
                                    label = { Text("URL del servidor") },
                                    placeholder = { Text("https://sync.tu-dominio.com") },
                                    singleLine = true,
                                )
                                Text(
                                    "Aloja el servidor incluido en el repositorio (server/) en Railway, Fly.io o tu propio servidor.",
                                    fontSize = 11.sp,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                    modifier = Modifier.padding(vertical = 4.dp),
                                )
                                ChipRow {
                                    ChoiceChip("Iniciar sesión", !registerMode) { registerMode = false }
                                    ChoiceChip("Crear cuenta", registerMode) { registerMode = true }
                                }
                                OutlinedTextField(
                                    value = emailDraft,
                                    onValueChange = { emailDraft = it },
                                    modifier = Modifier.fillMaxWidth().padding(top = 8.dp),
                                    label = { Text("Email") },
                                    singleLine = true,
                                )
                                OutlinedTextField(
                                    value = passwordDraft,
                                    onValueChange = { passwordDraft = it },
                                    modifier = Modifier.fillMaxWidth().padding(top = 8.dp),
                                    label = { Text("Contraseña (mín. 6 caracteres)") },
                                    singleLine = true,
                                    visualTransformation = PasswordVisualTransformation(),
                                )
                                Text(
                                    "Solo se envía una clave derivada con PBKDF2-SHA256; la contraseña nunca sale del dispositivo.",
                                    fontSize = 11.sp,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                    modifier = Modifier.padding(vertical = 6.dp),
                                )
                                Button(
                                    onClick = {
                                        scope.launch {
                                            busy = true
                                            message = if (registerMode) "Creando cuenta y sincronizando…" else "Iniciando sesión…"
                                            val res = withContext(Dispatchers.IO) {
                                                runCatching {
                                                    if (registerMode) syncClient.register(serverDraft, emailDraft, passwordDraft)
                                                    else syncClient.login(serverDraft, emailDraft, passwordDraft)
                                                    syncClient.syncNow()
                                                }
                                            }
                                            busy = false
                                            res.onSuccess { out ->
                                                passwordDraft = ""
                                                message = "Sincronizado · ${out.pulled} descargados, ${out.pushed} enviados"
                                                onDataChanged()
                                            }.onFailure { message = it.message ?: "No se pudo autenticar" }
                                        }
                                    },
                                    enabled = !busy && passwordDraft.length >= 6,
                                    modifier = Modifier.fillMaxWidth(),
                                ) { Text(if (registerMode) "Crear cuenta y sincronizar" else "Iniciar sesión") }
                            } else {
                                SettingsRow("Cuenta", settings.sync.email) {}
                                SettingsRow("Servidor", settings.sync.serverUrl.removePrefix("https://").removePrefix("http://")) {}
                                SettingsRow(
                                    if (busy) "Sincronizando…" else "Última sincronización",
                                    if (settings.sync.lastSyncedAt > 0L) java.util.Date(settings.sync.lastSyncedAt).toString().take(24) else "Nunca",
                                ) {}
                                Row(
                                    modifier = Modifier.fillMaxWidth().padding(vertical = 6.dp),
                                    verticalAlignment = Alignment.CenterVertically,
                                ) {
                                    Column(modifier = Modifier.weight(1f)) {
                                        Text("Sincronización automática", fontWeight = FontWeight.SemiBold, fontSize = 14.sp)
                                        Text("Cada 45 s si hay conexión", fontSize = 11.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                    }
                                    Switch(
                                        checked = settings.sync.autoSync,
                                        onCheckedChange = { onSettingsChange(settings.copy(sync = settings.sync.copy(autoSync = it))) },
                                    )
                                }
                                Button(
                                    onClick = {
                                        scope.launch {
                                            busy = true
                                            message = "Sincronizando…"
                                            val res = withContext(Dispatchers.IO) { runCatching { syncClient.syncNow() } }
                                            busy = false
                                            res.onSuccess { out ->
                                                message = "Sincronizado · ${out.pulled} descargados, ${out.pushed} enviados"
                                                onDataChanged()
                                            }.onFailure { message = it.message ?: "Error de sincronización" }
                                        }
                                    },
                                    enabled = !busy,
                                    modifier = Modifier.fillMaxWidth().padding(top = 8.dp),
                                ) { Text("Sincronizar ahora") }
                                TextButton(
                                    onClick = {
                                        syncClient.logout()
                                        message = "Sesión cerrada"
                                        onDataChanged()
                                    },
                                    modifier = Modifier.padding(top = 4.dp),
                                ) { Text("Cerrar sesión", color = MaterialTheme.colorScheme.error) }
                                Text(
                                    "Los cuadernos, PDF, trazos y carpetas se sincronizan con resolución de conflictos último-en-escribir.",
                                    fontSize = 11.sp,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                )
                            }
                        }

                        SettingsSection.WRITING -> {
                            SectionTitle("Plantilla del papel")
                            ChipRow {
                                listOf(
                                    PaperStyle.BLANK to "Liso",
                                    PaperStyle.RULED to "Rayas",
                                    PaperStyle.NARROW to "Estrecho",
                                    PaperStyle.GRID to "Cuadrícula",
                                    PaperStyle.DOTS to "Puntos",
                                    PaperStyle.GRAPH to "Milimétrico",
                                    PaperStyle.MUSIC to "Música",
                                    PaperStyle.CORNELL to "Cornell",
                                ).forEach { (paper, label) ->
                                    ChoiceChip(label, settings.paper == paper) {
                                        onSettingsChange(settings.copy(paper = paper))
                                    }
                                }
                            }
                            SectionTitle("Color del papel")
                            Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                                listOf(
                                    PaperColor.WHITE to "#FFFFFF",
                                    PaperColor.IVORY to "#FBF7EE",
                                    PaperColor.YELLOW to "#FFF6CC",
                                    PaperColor.GREEN to "#E8F4EA",
                                    PaperColor.DARK to "#1F2226",
                                ).forEach { (color, hex) ->
                                    Box(
                                        modifier = Modifier
                                            .size(34.dp)
                                            .clip(CircleShape)
                                            .background(parseColor(hex))
                                            .then(
                                                if (settings.paperColor == color) {
                                                    Modifier.clip(CircleShape)
                                                } else Modifier,
                                            )
                                            .padding(0.dp)
                                            .clickable { onSettingsChange(settings.copy(paperColor = color)) },
                                    ) {
                                        if (settings.paperColor == color) {
                                            Text(
                                                "✓",
                                                modifier = Modifier.align(Alignment.Center),
                                                color = if (color == PaperColor.DARK) Color.White else Color.Black,
                                                fontSize = 15.sp,
                                                fontWeight = FontWeight.Bold,
                                            )
                                        }
                                    }
                                }
                            }
                            SectionTitle("Fuente de texto")
                            ChipRow {
                                listOf(
                                    HandwritingFont.HAND to "Manuscrita",
                                    HandwritingFont.SYSTEM to "Sistema",
                                    HandwritingFont.SERIF to "Serif",
                                    HandwritingFont.MONO to "Mono",
                                ).forEach { (font, label) ->
                                    ChoiceChip(label, settings.handwritingFont == font) {
                                        onSettingsChange(settings.copy(handwritingFont = font))
                                    }
                                }
                            }
                            ToggleRow("Rechazo de palma", settings.palmRejection) {
                                onSettingsChange(settings.copy(palmRejection = it))
                            }
                            ToggleRow("Formas automáticas (experimental)", settings.shapeRecognition) {
                                onSettingsChange(settings.copy(shapeRecognition = it))
                            }
                            ToggleRow("Cinta adhesiva (tape)", settings.enableTape) {
                                onSettingsChange(settings.copy(enableTape = it))
                            }
                            ToggleRow("Lazo de selección", settings.enableLasso) {
                                onSettingsChange(settings.copy(enableLasso = it))
                            }
                        }

                        SettingsSection.DATA -> {
                            Button(
                                onClick = {
                                    scope.launch {
                                        busy = true
                                        val res = withContext(Dispatchers.IO) {
                                            runCatching { BackupUtils.export(context, repository, pdfStore) }
                                        }
                                        busy = false
                                        res.onSuccess { file ->
                                            message = "Copia exportada"
                                            runCatching { ShareUtils.shareFile(context, file, "application/json", "Copia de BestNotes") }
                                        }.onFailure { message = it.message ?: "No se pudo exportar" }
                                    }
                                },
                                enabled = !busy,
                                modifier = Modifier.fillMaxWidth(),
                            ) { Text("Exportar copia de seguridad") }
                            Spacer(Modifier.height(8.dp))
                            Button(
                                onClick = { backupPicker.launch(arrayOf("*/*")) },
                                enabled = !busy,
                                modifier = Modifier.fillMaxWidth(),
                                colors = ButtonDefaults.buttonColors(containerColor = GnBlueDeep),
                            ) { Text("Restaurar copia de seguridad") }
                            Spacer(Modifier.height(14.dp))
                            SectionTitle("Dispositivo")
                            OutlinedTextField(
                                value = deviceDraft,
                                onValueChange = { deviceDraft = it },
                                modifier = Modifier.fillMaxWidth(),
                                label = { Text("Nombre de este dispositivo") },
                                singleLine = true,
                            )
                            TextButton(
                                onClick = {
                                    onSettingsChange(settings.copy(sync = settings.sync.copy(deviceName = deviceDraft.trim().ifEmpty { "Este dispositivo" })))
                                    message = "Nombre guardado"
                                },
                            ) { Text("Guardar nombre") }
                        }
                    }

                    message?.let { msg ->
                        Text(
                            msg,
                            modifier = Modifier.fillMaxWidth().padding(top = 12.dp),
                            fontSize = 12.5.sp,
                            color = if (msg.contains("Error", true) || msg.contains("No se pudo", true)) MaterialTheme.colorScheme.error else GnBlueDeep,
                        )
                    }
                }
            }
        }
    }
}

@Composable
private fun SectionTitle(text: String) {
    Text(
        tr(text).uppercase(),
        modifier = Modifier.padding(top = 14.dp, bottom = 6.dp),
        fontSize = 11.sp,
        fontWeight = FontWeight.Bold,
        color = MaterialTheme.colorScheme.onSurfaceVariant,
    )
}

@Composable
private fun ChipRow(content: @Composable () -> Unit) {
    Row(
        modifier = Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()),
        horizontalArrangement = Arrangement.spacedBy(8.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) { content() }
}

@Composable
private fun ChoiceChip(label: String, selected: Boolean, onClick: () -> Unit) {
    Surface(
        shape = RoundedCornerShape(12.dp),
        color = if (selected) GnBlue else MaterialTheme.colorScheme.surfaceVariant,
        contentColor = if (selected) Color.White else MaterialTheme.colorScheme.onSurfaceVariant,
        modifier = Modifier.clickable { onClick() },
    ) {
        Text(label, modifier = Modifier.padding(horizontal = 12.dp, vertical = 8.dp), fontSize = 12.5.sp, fontWeight = FontWeight.SemiBold)
    }
}

@Composable
private fun SettingsRow(title: String, value: String, onClick: () -> Unit) {
    Column(modifier = Modifier.fillMaxWidth().clickable { onClick() }.padding(vertical = 10.dp)) {
        Text(title, fontWeight = FontWeight.SemiBold, fontSize = 15.sp)
        if (value.isNotBlank()) {
            Text(value, fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
        }
    }
}

@Composable
private fun ToggleRow(title: String, checked: Boolean, onChange: (Boolean) -> Unit) {
    Row(
        modifier = Modifier.fillMaxWidth().padding(vertical = 5.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Text(title, modifier = Modifier.weight(1f), fontSize = 14.sp)
        Switch(checked = checked, onCheckedChange = onChange)
    }
}
