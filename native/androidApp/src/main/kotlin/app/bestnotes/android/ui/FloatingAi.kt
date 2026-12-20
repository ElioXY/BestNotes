package app.bestnotes.android.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.detectDragGestures
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.selection.SelectionContainer
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.AutoAwesome
import androidx.compose.material.icons.rounded.Close
import androidx.compose.material.icons.rounded.DragIndicator
import androidx.compose.material.icons.rounded.PictureInPicture
import androidx.compose.material3.Button
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import app.bestnotes.android.AiClient
import app.bestnotes.shared.model.AIProvider
import app.bestnotes.shared.model.Settings
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import kotlin.math.roundToInt

/** Holds the AI conversation so it survives between the dialog and the floating window. */
class AiSession {
    var prompt by mutableStateOf("")
    var answer by mutableStateOf("")
    var busy by mutableStateOf(false)
    var error by mutableStateOf<String?>(null)
    var floating by mutableStateOf(false)

    fun clear() {
        prompt = ""
        answer = ""
        error = null
    }
}

@Composable
private fun AiActionChip(label: String, onClick: () -> Unit) {
    Surface(
        shape = RoundedCornerShape(12.dp),
        color = MaterialTheme.colorScheme.surfaceVariant,
        modifier = Modifier.clickable { onClick() },
    ) {
        Text(label, modifier = Modifier.padding(horizontal = 11.dp, vertical = 7.dp), fontSize = 12.sp, fontWeight = FontWeight.SemiBold)
    }
}

/** Shared AI controls used by the dialog and by the floating window. */
@Composable
fun AiInteractionContent(
    session: AiSession,
    settings: Settings,
    pageText: String,
    scope: CoroutineScope,
    onInsert: (String) -> Unit,
) {
    fun run(action: () -> String) {
        if (session.busy) return
        session.busy = true
        session.error = null
        scope.launch {
            val res = withContext(Dispatchers.IO) { runCatching { action() } }
            session.busy = false
            res.onSuccess { session.answer = it.trim().ifEmpty { "(Sin respuesta)" } }
                .onFailure { session.error = it.message ?: "Error de conexión con la IA" }
        }
    }

    Column {
        Text(
            "${AiClient.providerLabel(settings.ai.provider)} · ${settings.ai.model}" +
                if (settings.ai.apiKey.isBlank() && settings.ai.provider != AIProvider.CUSTOM) " · falta API key (Ajustes → IA)" else "",
            fontSize = 11.5.sp,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
        Spacer(Modifier.height(8.dp))
        OutlinedTextField(
            value = session.prompt,
            onValueChange = { session.prompt = it },
            modifier = Modifier.fillMaxWidth(),
            label = { Text("Pregunta o instrucción") },
            minLines = 2,
            enabled = !session.busy,
        )
        Row(
            modifier = Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()).padding(vertical = 8.dp),
            horizontalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            AiActionChip("Resumir") { run { AiClient.summarize(settings.ai, pageText) } }
            AiActionChip("Corregir") { run { AiClient.edit(settings.ai, pageText) } }
            AiActionChip("Traducir a inglés") { run { AiClient.translate(settings.ai, pageText, "inglés") } }
            AiActionChip("Preguntar") {
                if (session.prompt.isBlank()) session.error = "Escribe una pregunta" else run { AiClient.ask(settings.ai, session.prompt, pageText) }
            }
        }
        if (pageText.isBlank()) {
            Text("Esta página no tiene texto; la IA puede responder preguntas generales igualmente.", fontSize = 11.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
        }
        if (session.busy) {
            Spacer(Modifier.height(8.dp))
            LinearProgressIndicator(modifier = Modifier.fillMaxWidth())
        }
        session.error?.let {
            Text(it, color = MaterialTheme.colorScheme.error, fontSize = 12.5.sp, modifier = Modifier.padding(top = 8.dp))
        }
        if (session.answer.isNotBlank()) {
            Spacer(Modifier.height(8.dp))
            Surface(
                modifier = Modifier.fillMaxWidth().heightIn(max = 260.dp),
                shape = RoundedCornerShape(14.dp),
                color = MaterialTheme.colorScheme.surfaceVariant,
            ) {
                SelectionContainer {
                    Text(
                        session.answer,
                        modifier = Modifier.padding(12.dp).verticalScroll(rememberScrollState()),
                        fontSize = 13.5.sp,
                    )
                }
            }
            Row(modifier = Modifier.fillMaxWidth().padding(top = 10.dp), verticalAlignment = Alignment.CenterVertically) {
                TextButton(onClick = { session.clear() }) { Text("Limpiar") }
                Spacer(Modifier.weight(1f))
                Button(onClick = { onInsert(session.answer) }) { Text("Insertar en la página") }
            }
        }
    }
}

@Composable
fun AiDialog(
    settings: Settings,
    pageText: String,
    session: AiSession,
    scope: CoroutineScope,
    onInsert: (String) -> Unit,
    onOpenFloating: () -> Unit,
    onDismiss: () -> Unit,
) {
    Dialog(onDismissRequest = onDismiss, properties = DialogProperties(usePlatformDefaultWidth = false)) {
        Surface(
            modifier = Modifier.fillMaxWidth().padding(14.dp).heightIn(max = 700.dp),
            shape = RoundedCornerShape(22.dp),
            color = MaterialTheme.colorScheme.surface,
        ) {
            Column(modifier = Modifier.padding(18.dp)) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Text("Asistente IA", modifier = Modifier.weight(1f), fontWeight = FontWeight.Bold, fontSize = 18.sp)
                    IconButton(onClick = onDismiss) { Icon(Icons.Rounded.Close, contentDescription = "Cerrar") }
                }
                Button(onClick = onOpenFloating, modifier = Modifier.padding(vertical = 4.dp)) {
                    Icon(Icons.Rounded.PictureInPicture, contentDescription = null, modifier = Modifier.size(16.dp))
                    Spacer(Modifier.width(6.dp))
                    Text("Abrir en flotante")
                }
                Text(
                    "La ventana flotante sigue abierta mientras escribes.",
                    fontSize = 11.sp,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    modifier = Modifier.padding(bottom = 4.dp),
                )
                Column(modifier = Modifier.verticalScroll(rememberScrollState())) {
                    AiInteractionContent(
                        session = session,
                        settings = settings,
                        pageText = pageText,
                        scope = scope,
                        onInsert = { onInsert(it); onDismiss() },
                    )
                }
            }
        }
    }
}

/** Draggable floating AI assistant that stays over the page while the student writes. */
@Composable
fun FloatingAiWindow(
    session: AiSession,
    settings: Settings,
    pageText: String,
    scope: CoroutineScope,
    onInsert: (String) -> Unit,
    onClose: () -> Unit,
    modifier: Modifier = Modifier,
) {
    BoxWithConstraints(modifier = modifier.fillMaxSize()) {
        val density = LocalDensity.current
        val boxW = maxWidth
        val boxH = maxHeight
        val width = minOf(340.dp, boxW - 24.dp).coerceAtLeast(240.dp)
        val height = minOf(460.dp, boxH - 110.dp).coerceAtLeast(260.dp)
        var offset by remember { mutableStateOf(Offset.Zero) }
        val topPadding = 70.dp
        val endPadding = 10.dp
        val maxDragX = with(density) { (boxW - width - endPadding - 4.dp).toPx().coerceAtLeast(0f) }
        val maxDragY = with(density) { (boxH - height - topPadding - 8.dp).toPx().coerceAtLeast(0f) }

        Surface(
            modifier = Modifier
                .align(Alignment.TopEnd)
                .padding(top = topPadding, end = endPadding)
                .offset { IntOffset(offset.x.roundToInt(), offset.y.roundToInt()) }
                .width(width)
                .height(height),
            shape = RoundedCornerShape(16.dp),
            color = MaterialTheme.colorScheme.surface,
            shadowElevation = 12.dp,
            tonalElevation = 4.dp,
        ) {
            Column(modifier = Modifier.fillMaxSize()) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .background(GnBlueDeep)
                        .pointerInput(maxDragX, maxDragY) {
                            detectDragGestures { change, drag ->
                                change.consume()
                                offset = Offset(
                                    (offset.x + drag.x).coerceIn(-maxDragX, 0f),
                                    (offset.y + drag.y).coerceIn(-maxDragY, maxDragY),
                                )
                            }
                        }
                        .padding(start = 10.dp, end = 2.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Icon(
                        Icons.Rounded.DragIndicator,
                        contentDescription = "Arrastrar ventana",
                        tint = Color.White.copy(alpha = 0.8f),
                    )
                    Icon(
                        Icons.Rounded.AutoAwesome,
                        contentDescription = null,
                        modifier = Modifier.size(16.dp),
                        tint = Color.White,
                    )
                    Text(
                        "Asistente IA",
                        modifier = Modifier.weight(1f).padding(start = 6.dp),
                        color = Color.White,
                        fontWeight = FontWeight.SemiBold,
                        fontSize = 13.sp,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                    )
                    IconButton(onClick = onClose, modifier = Modifier.size(38.dp)) {
                        Icon(
                            Icons.Rounded.Close,
                            contentDescription = "Cerrar",
                            tint = Color.White,
                        )
                    }
                }
                Column(
                    modifier = Modifier
                        .weight(1f)
                        .fillMaxWidth()
                        .verticalScroll(rememberScrollState())
                        .padding(12.dp),
                ) {
                    AiInteractionContent(
                        session = session,
                        settings = settings,
                        pageText = pageText,
                        scope = scope,
                        onInsert = onInsert,
                    )
                }
            }
        }
    }
}
