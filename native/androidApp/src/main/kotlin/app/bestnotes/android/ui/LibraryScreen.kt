package app.bestnotes.android.ui

import android.net.Uri
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Add
import androidx.compose.material.icons.rounded.Delete
import androidx.compose.material.icons.rounded.MenuBook
import androidx.compose.material.icons.rounded.PictureAsPdf
import androidx.compose.material.icons.rounded.Search
import androidx.compose.material.icons.rounded.Settings
import androidx.compose.material.icons.rounded.Star
import androidx.compose.material.icons.rounded.StarBorder
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.FloatingActionButton
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import app.bestnotes.shared.model.CoverStyle
import app.bestnotes.shared.model.Library
import app.bestnotes.shared.model.Notebook
import app.bestnotes.shared.model.Templates

@Composable
fun LibraryScreen(
    library: Library,
    onCreate: (String) -> Unit,
    onOpen: (String) -> Unit,
    onDelete: (String) -> Unit,
    onToggleFavorite: (String) -> Unit,
    onImportPdf: (Uri) -> Unit,
    onOpenSettings: () -> Unit,
) {
    var query by remember { mutableStateOf("") }
    val notebooks = remember(library, query) {
        library.notebooks.values
            .filter { query.isBlank() || it.title.contains(query.trim(), ignoreCase = true) }
            .sortedWith(
                compareByDescending<Notebook> { it.favorite }
                    .thenByDescending { it.lastOpenedAt }
                    .thenByDescending { it.updatedAt },
            )
    }
    val quickTemplates = remember { Templates.all.filter { it.quickStart } }
    var pendingDelete by remember { mutableStateOf<Notebook?>(null) }
    val pdfPicker = rememberLauncherForActivityResult(ActivityResultContracts.OpenDocument()) { uri ->
        if (uri != null) onImportPdf(uri)
    }

    Box(modifier = Modifier.fillMaxSize().background(MaterialTheme.colorScheme.background)) {
        Column(modifier = Modifier.fillMaxSize()) {
            Surface(color = GnBlueDeep, contentColor = Color.White) {
                Row(
                    modifier = Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 10.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Icon(Icons.Rounded.MenuBook, contentDescription = null, modifier = Modifier.size(24.dp))
                    Spacer(Modifier.width(10.dp))
                    Column(modifier = Modifier.weight(1f)) {
                        Text("BestNotes", fontSize = 21.sp, fontWeight = FontWeight.Bold)
                        Text(
                            "${library.notebooks.size} ${if (library.notebooks.size == 1) "cuaderno" else "cuadernos"}",
                            fontSize = 12.sp,
                            color = Color.White.copy(alpha = 0.78f),
                        )
                    }
                    IconButton(onClick = { pdfPicker.launch(arrayOf("application/pdf")) }) {
                        Icon(Icons.Rounded.PictureAsPdf, contentDescription = "Importar PDF", tint = Color.White)
                    }
                    IconButton(onClick = onOpenSettings) {
                        Icon(Icons.Rounded.Settings, contentDescription = "Ajustes", tint = Color.White)
                    }
                }
            }

            LazyColumn(
                modifier = Modifier.fillMaxSize(),
                contentPadding = PaddingValues(bottom = 96.dp),
            ) {
                item {
                    OutlinedTextField(
                        value = query,
                        onValueChange = { query = it },
                        modifier = Modifier.fillMaxWidth().padding(horizontal = 14.dp, vertical = 10.dp),
                        placeholder = { Text("Buscar cuadernos") },
                        leadingIcon = { Icon(Icons.Rounded.Search, contentDescription = null) },
                        singleLine = true,
                        shape = RoundedCornerShape(14.dp),
                    )
                }
                item {
                    Text(
                        "Empieza con una plantilla",
                        modifier = Modifier.padding(start = 18.dp, end = 18.dp, bottom = 10.dp),
                        fontSize = 15.sp,
                        fontWeight = FontWeight.Bold,
                        color = MaterialTheme.colorScheme.onBackground,
                    )
                }
                item {
                    LazyRow(
                        contentPadding = PaddingValues(horizontal = 14.dp),
                        horizontalArrangement = Arrangement.spacedBy(10.dp),
                    ) {
                        items(quickTemplates, key = { it.id }) { template ->
                            Surface(
                                modifier = Modifier.width(164.dp).clickable { onCreate(template.id) },
                                shape = RoundedCornerShape(16.dp),
                                color = MaterialTheme.colorScheme.surface,
                                shadowElevation = 2.dp,
                            ) {
                                Column(modifier = Modifier.padding(12.dp)) {
                                    Box(
                                        modifier = Modifier
                                            .fillMaxWidth()
                                            .height(58.dp)
                                            .clip(RoundedCornerShape(11.dp))
                                            .background(coverBrush(template.cover)),
                                    )
                                    Spacer(Modifier.height(9.dp))
                                    Text(template.name, fontSize = 14.sp, fontWeight = FontWeight.Bold, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                    Text(
                                        template.tagline,
                                        fontSize = 11.sp,
                                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                                        maxLines = 2,
                                        overflow = TextOverflow.Ellipsis,
                                    )
                                }
                            }
                        }
                    }
                }
                item {
                    Row(
                        modifier = Modifier.fillMaxWidth().padding(start = 18.dp, end = 18.dp, top = 22.dp, bottom = 10.dp),
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Text("Mis cuadernos", modifier = Modifier.weight(1f), fontSize = 15.sp, fontWeight = FontWeight.Bold)
                        Text(
                            "Toca una plantilla para crear una nota",
                            fontSize = 11.sp,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    }
                }
                if (notebooks.isEmpty()) {
                    item {
                        Column(
                            modifier = Modifier.fillMaxWidth().padding(36.dp),
                            horizontalAlignment = Alignment.CenterHorizontally,
                        ) {
                            Icon(
                                Icons.Rounded.MenuBook,
                                contentDescription = null,
                                modifier = Modifier.size(46.dp),
                                tint = MaterialTheme.colorScheme.onSurfaceVariant,
                            )
                            Spacer(Modifier.height(10.dp))
                            Text(
                                if (query.isBlank()) "Aún no hay cuadernos" else "Sin resultados",
                                fontWeight = FontWeight.Bold,
                            )
                            Text(
                                if (query.isBlank()) "Usa una plantilla, el botón + o importa un PDF." else "Prueba con otro título.",
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                                fontSize = 13.sp,
                            )
                        }
                    }
                } else {
                    items(notebooks.chunked(2)) { rowItems ->
                        Row(
                            modifier = Modifier.fillMaxWidth().padding(horizontal = 14.dp, vertical = 6.dp),
                            horizontalArrangement = Arrangement.spacedBy(10.dp),
                        ) {
                            for (nb in rowItems) {
                                NotebookCard(
                                    notebook = nb,
                                    pageCount = nb.pageIds.count { it in library.pages },
                                    modifier = Modifier.weight(1f),
                                    onOpen = { onOpen(nb.id) },
                                    onToggleFavorite = { onToggleFavorite(nb.id) },
                                    onDelete = { pendingDelete = nb },
                                )
                            }
                            if (rowItems.size == 1) Spacer(Modifier.weight(1f))
                        }
                    }
                }
            }
        }

        FloatingActionButton(
            modifier = Modifier.align(Alignment.BottomEnd).padding(20.dp),
            onClick = { onCreate("blank") },
            containerColor = GnBlue,
            contentColor = Color.White,
        ) {
            Icon(Icons.Rounded.Add, contentDescription = "Nuevo cuaderno")
        }
    }

    pendingDelete?.let { nb ->
        AlertDialog(
            onDismissRequest = { pendingDelete = null },
            title = { Text("¿Eliminar cuaderno?") },
            text = { Text("Se borrarán «${nb.title}» y todas sus páginas de este dispositivo.") },
            confirmButton = {
                TextButton(onClick = {
                    onDelete(nb.id)
                    pendingDelete = null
                }) { Text("Eliminar") }
            },
            dismissButton = {
                TextButton(onClick = { pendingDelete = null }) { Text("Cancelar") }
            },
        )
    }
}

@Composable
private fun NotebookCard(
    notebook: Notebook,
    pageCount: Int,
    modifier: Modifier = Modifier,
    onOpen: () -> Unit,
    onToggleFavorite: () -> Unit,
    onDelete: () -> Unit,
) {
    Column(modifier = modifier) {
        Box(
            modifier = Modifier
                .fillMaxWidth()
                .aspectRatio(0.78f)
                .shadow(5.dp, RoundedCornerShape(14.dp))
                .clip(RoundedCornerShape(14.dp))
                .background(coverBrush(notebook.cover))
                .clickable { onOpen() },
        ) {
            IconButton(
                modifier = Modifier.align(Alignment.TopStart).size(38.dp),
                onClick = onToggleFavorite,
            ) {
                Icon(
                    if (notebook.favorite) Icons.Rounded.Star else Icons.Rounded.StarBorder,
                    contentDescription = if (notebook.favorite) "Quitar de favoritos" else "Añadir a favoritos",
                    tint = if (notebook.favorite) Color(0xFFFFD54F) else Color.White.copy(alpha = 0.9f),
                    modifier = Modifier.size(20.dp),
                )
            }
            IconButton(
                modifier = Modifier.align(Alignment.TopEnd).size(38.dp),
                onClick = onDelete,
            ) {
                Icon(
                    Icons.Rounded.Delete,
                    contentDescription = "Eliminar ${notebook.title}",
                    tint = Color.White.copy(alpha = 0.9f),
                    modifier = Modifier.size(18.dp),
                )
            }
            Text(
                notebook.title,
                modifier = Modifier.align(Alignment.BottomStart).padding(12.dp),
                color = Color.White,
                fontWeight = FontWeight.Bold,
                fontSize = 14.sp,
                maxLines = 2,
                overflow = TextOverflow.Ellipsis,
            )
        }
        Spacer(Modifier.height(6.dp))
        Text(notebook.title, fontWeight = FontWeight.SemiBold, fontSize = 13.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
        Text(
            "$pageCount ${if (pageCount == 1) "página" else "páginas"}",
            fontSize = 11.sp,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
        Spacer(Modifier.height(4.dp))
    }
}

fun coverBrush(cover: CoverStyle): Brush = when (cover) {
    is CoverStyle.Solid -> Brush.linearGradient(listOf(parseColor(cover.color), parseColor(cover.color).darken()))
    is CoverStyle.Gradient -> Brush.linearGradient(listOf(parseColor(cover.from), parseColor(cover.to)))
    is CoverStyle.Pattern -> {
        val base = parseColor(cover.color)
        Brush.linearGradient(listOf(base.darken(), base))
    }
    is CoverStyle.Image -> Brush.linearGradient(listOf(Color(0xFF2D9CDB), Color(0xFF274F91)))
}

fun parseColor(hex: String): Color = runCatching {
    Color(android.graphics.Color.parseColor(hex))
}.getOrElse { Color(0xFF607D8B) }

private fun Color.darken(): Color = Color(
    red = red * 0.82f,
    green = green * 0.82f,
    blue = blue * 0.82f,
    alpha = alpha,
)
