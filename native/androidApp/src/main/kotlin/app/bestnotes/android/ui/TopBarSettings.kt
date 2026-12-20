package app.bestnotes.android.ui

import android.content.SharedPreferences
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Add
import androidx.compose.material.icons.rounded.AutoAwesome
import androidx.compose.material.icons.rounded.Close
import androidx.compose.material.icons.rounded.Description
import androidx.compose.material.icons.rounded.Edit
import androidx.compose.material.icons.rounded.EmojiEmotions
import androidx.compose.material.icons.rounded.KeyboardArrowDown
import androidx.compose.material.icons.rounded.KeyboardArrowUp
import androidx.compose.material.icons.rounded.Language
import androidx.compose.material.icons.rounded.Mic
import androidx.compose.material.icons.rounded.PlayCircle
import androidx.compose.material.icons.rounded.Search
import androidx.compose.material.icons.rounded.Share
import androidx.compose.material.icons.rounded.Timer
import androidx.compose.material.icons.rounded.ZoomOutMap
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties

/** Actions that can be placed in the notebook top bar. */
enum class TopBarShortcut(val id: String, val title: String, val icon: ImageVector) {
    SEARCH("search", "Buscar", Icons.Rounded.Search),
    CANVAS("canvas", "Lienzo infinito", Icons.Rounded.ZoomOutMap),
    PAGES("pages", "Páginas", Icons.Rounded.Description),
    SHARE("share", "Compartir", Icons.Rounded.Share),
    RENAME("rename", "Renombrar cuaderno", Icons.Rounded.Edit),
    ADD_PAGE("addPage", "Añadir página", Icons.Rounded.Add),
    AI("ai", "IA", Icons.Rounded.AutoAwesome),
    STUDY("study", "Estudio", Icons.Rounded.Timer),
    STICKER("sticker", "Sticker", Icons.Rounded.EmojiEmotions),
    RECORD("record", "Grabar", Icons.Rounded.Mic),
    BROWSER("browser", "Navegador", Icons.Rounded.Language),
    YOUTUBE("youtube", "YouTube", Icons.Rounded.PlayCircle);

    companion object {
        const val PREFS = "bestnotes.topbar"
        const val KEY = "shortcuts"
        const val MAX = 5
        val DEFAULT = listOf(SEARCH, CANVAS, PAGES, SHARE, RENAME)

        fun decode(raw: String): List<TopBarShortcut> =
            raw.split(',').mapNotNull { id -> entries.firstOrNull { it.id == id } }
    }
}

fun loadTopBarShortcuts(prefs: SharedPreferences): List<TopBarShortcut> {
    val raw = prefs.getString(TopBarShortcut.KEY, null) ?: return TopBarShortcut.DEFAULT
    return TopBarShortcut.decode(raw)
}

fun saveTopBarShortcuts(prefs: SharedPreferences, list: List<TopBarShortcut>) {
    prefs.edit().putString(TopBarShortcut.KEY, list.joinToString(",") { it.id }).apply()
}

/** Editor for the top-bar shortcuts: pick up to five and reorder them. */
@Composable
fun TopBarSettingsDialog(
    selection: List<TopBarShortcut>,
    onChange: (List<TopBarShortcut>) -> Unit,
    onDismiss: () -> Unit,
) {
    Dialog(onDismissRequest = onDismiss, properties = DialogProperties(usePlatformDefaultWidth = false)) {
        Surface(
            modifier = Modifier.fillMaxWidth().padding(14.dp).heightIn(max = 680.dp),
            shape = RoundedCornerShape(22.dp),
            color = MaterialTheme.colorScheme.surface,
        ) {
            Column(modifier = Modifier.padding(18.dp)) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Text("Personalizar barra superior", modifier = Modifier.weight(1f), fontWeight = FontWeight.Bold, fontSize = 17.sp)
                    IconButton(onClick = onDismiss) { Icon(Icons.Rounded.Close, contentDescription = "Cerrar") }
                }
                Text(
                    "Elige hasta 5 accesos para la barra de arriba. Usa las flechas para ordenar.",
                    fontSize = 11.5.sp,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
                Spacer(Modifier.height(10.dp))
                Column(modifier = Modifier.verticalScroll(rememberScrollState())) {
                    Text("En la barra de arriba", fontWeight = FontWeight.SemiBold, fontSize = 12.5.sp, color = GnBlueDeep)
                    if (selection.isEmpty()) {
                        Text(
                            "La barra de arriba no tiene accesos. Añade alguno abajo.",
                            fontSize = 11.5.sp,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                            modifier = Modifier.padding(vertical = 8.dp),
                        )
                    }
                    selection.forEachIndexed { index, item ->
                        Row(
                            modifier = Modifier.fillMaxWidth().padding(vertical = 2.dp),
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            Icon(item.icon, contentDescription = null, modifier = Modifier.size(19.dp), tint = GnBlueDeep)
                            Text(
                                item.title,
                                modifier = Modifier.weight(1f).padding(start = 10.dp),
                                fontSize = 13.5.sp,
                                fontWeight = FontWeight.Medium,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis,
                            )
                            IconButton(
                                onClick = {
                                    if (index > 0) {
                                        val next = selection.toMutableList()
                                        val tmp = next[index]
                                        next[index] = next[index - 1]
                                        next[index - 1] = tmp
                                        onChange(next)
                                    }
                                },
                                enabled = index > 0,
                                modifier = Modifier.size(34.dp),
                            ) { Icon(Icons.Rounded.KeyboardArrowUp, contentDescription = "Subir") }
                            IconButton(
                                onClick = {
                                    if (index < selection.lastIndex) {
                                        val next = selection.toMutableList()
                                        val tmp = next[index]
                                        next[index] = next[index + 1]
                                        next[index + 1] = tmp
                                        onChange(next)
                                    }
                                },
                                enabled = index < selection.lastIndex,
                                modifier = Modifier.size(34.dp),
                            ) { Icon(Icons.Rounded.KeyboardArrowDown, contentDescription = "Bajar") }
                            IconButton(
                                onClick = { onChange(selection.filterNot { it == item }) },
                                modifier = Modifier.size(34.dp),
                            ) {
                                Icon(
                                    Icons.Rounded.Close,
                                    contentDescription = "Quitar ${item.title}",
                                    modifier = Modifier.size(17.dp),
                                )
                            }
                        }
                    }
                    Spacer(Modifier.height(10.dp))
                    Text("Añadir a la barra", fontWeight = FontWeight.SemiBold, fontSize = 12.5.sp, color = GnBlueDeep)
                    val available = TopBarShortcut.entries.filter { it !in selection }
                    if (available.isEmpty()) {
                        Text(
                            "Máximo 5 accesos.",
                            fontSize = 11.5.sp,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                            modifier = Modifier.padding(vertical = 8.dp),
                        )
                    }
                    available.forEach { item ->
                        val canAdd = selection.size < TopBarShortcut.MAX
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .clip(RoundedCornerShape(10.dp))
                                .clickable(enabled = canAdd) { onChange(selection + item) }
                                .padding(vertical = 7.dp),
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            Icon(item.icon, contentDescription = null, modifier = Modifier.size(19.dp), tint = GnBlueDeep)
                            Text(
                                item.title,
                                modifier = Modifier.weight(1f).padding(start = 10.dp),
                                fontSize = 13.5.sp,
                                fontWeight = FontWeight.Medium,
                            )
                            Icon(
                                Icons.Rounded.Add,
                                contentDescription = "Añadir ${item.title}",
                                modifier = Modifier.size(19.dp),
                                tint = if (canAdd) GnBlue else MaterialTheme.colorScheme.onSurfaceVariant.copy(alpha = 0.4f),
                            )
                        }
                    }
                }
                Row(modifier = Modifier.fillMaxWidth().padding(top = 10.dp), horizontalArrangement = Arrangement.End) {
                    TextButton(onClick = onDismiss) { Text("Listo") }
                }
            }
        }
    }
}
