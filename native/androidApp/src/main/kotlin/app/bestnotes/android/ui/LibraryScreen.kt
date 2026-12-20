package app.bestnotes.android.ui

import android.net.Uri
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Add
import androidx.compose.material.icons.rounded.CreateNewFolder
import androidx.compose.material.icons.rounded.Delete
import androidx.compose.material.icons.rounded.Folder
import androidx.compose.material.icons.rounded.FolderDelete
import androidx.compose.material.icons.rounded.FolderOpen
import androidx.compose.material.icons.rounded.MenuBook
import androidx.compose.material.icons.rounded.Description
import androidx.compose.material.icons.rounded.PictureAsPdf
import androidx.compose.material.icons.rounded.Search
import androidx.compose.material.icons.rounded.Settings
import androidx.compose.material.icons.rounded.Star
import androidx.compose.material.icons.rounded.StarBorder
import androidx.compose.material.icons.rounded.ZoomOutMap
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.FloatingActionButton
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.IconButton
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
    onCreate: (templateId: String, folderId: String?) -> Unit,
    onCreateText: (folderId: String?) -> Unit,
    onOpen: (String) -> Unit,
    onDelete: (String) -> Unit,
    onToggleFavorite: (String) -> Unit,
    onImportDocument: (Uri, folderId: String?) -> Unit,
    onOpenSettings: () -> Unit,
    onCreateFolder: (String) -> Unit = {},
    onDeleteFolder: (String) -> Unit = {},
    onMoveNotebook: (String, String?) -> Unit = { _, _ -> },
) {
    var query by remember { mutableStateOf("") }
    var selectedFolderId by remember { mutableStateOf<String?>(null) }
    var showNewFolder by remember { mutableStateOf(false) }
    var folderDraft by remember { mutableStateOf("") }
    var showCreateMenu by remember { mutableStateOf(false) }
    var importFolderId by remember { mutableStateOf<String?>(null) }
    var pendingMove by remember { mutableStateOf<Notebook?>(null) }
    val folders = remember(library) { library.folders.values.sortedBy { it.name.lowercase() } }
    if (selectedFolderId != null && selectedFolderId != "" && selectedFolderId !in library.folders) selectedFolderId = null
    val notebooks = remember(library, query, selectedFolderId) {
        library.notebooks.values
            .filter { nb ->
                val inFolder = when (selectedFolderId) {
                    null -> true
                    "" -> nb.folderId == null
                    else -> nb.folderId == selectedFolderId
                }
                inFolder && (query.isBlank() || nb.title.contains(query.trim(), ignoreCase = true))
            }
            .sortedWith(
                compareByDescending<Notebook> { it.favorite }
                    .thenByDescending { it.lastOpenedAt }
                    .thenByDescending { it.updatedAt },
            )
    }
    val quickTemplates = remember { Templates.all.filter { it.quickStart } }
    var pendingDelete by remember { mutableStateOf<Notebook?>(null) }
    // Folder chosen in the filter bar: new notebooks, text documents and imports land inside it.
    val currentFolderId = selectedFolderId?.takeIf { it.isNotEmpty() }
    val documentPicker = rememberLauncherForActivityResult(ActivityResultContracts.OpenDocument()) { uri ->
        if (uri != null) onImportDocument(uri, importFolderId)
    }

    BoxWithConstraints(modifier = Modifier.fillMaxSize().background(MaterialTheme.colorScheme.background)) {
        // Small adaptive cards: 3 columns on a phone, more on tablets or the wide sidebar.
        val columns = (maxWidth / 118.dp).toInt().coerceIn(2, 8)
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
                    LazyRow(
                        modifier = Modifier.fillMaxWidth().padding(bottom = 10.dp),
                        contentPadding = PaddingValues(horizontal = 14.dp),
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        item {
                            FolderChip("Todos", selectedFolderId == null) { selectedFolderId = null }
                        }
                        item {
                            FolderChip("Sin carpeta", selectedFolderId == "") { selectedFolderId = "" }
                        }
                        items(folders, key = { it.id }) { folder ->
                            FolderChip(folder.name, selectedFolderId == folder.id) { selectedFolderId = folder.id }
                        }
                        val currentFolder = selectedFolderId?.takeIf { it.isNotEmpty() }
                        if (currentFolder != null) {
                            item {
                                IconButton(onClick = { onDeleteFolder(currentFolder); selectedFolderId = null }) {
                                    Icon(Icons.Rounded.FolderDelete, contentDescription = "Eliminar carpeta", tint = MaterialTheme.colorScheme.error)
                                }
                            }
                        }
                    }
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
                                modifier = Modifier.width(164.dp).clickable { onCreate(template.id, currentFolderId) },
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
                    items(notebooks.chunked(columns)) { rowItems ->
                        Row(
                            modifier = Modifier.fillMaxWidth().padding(horizontal = 14.dp, vertical = 5.dp),
                            horizontalArrangement = Arrangement.spacedBy(10.dp),
                        ) {
                            for (nb in rowItems) {
                                NotebookCard(
                                    notebook = nb,
                                    pageCount = nb.pageIds.count { it in library.pages },
                                    isText = library.pages[nb.pageIds.firstOrNull()]?.kind == "text",
                                    folderName = nb.folderId?.let { id -> library.folders[id]?.name },
                                    modifier = Modifier.weight(1f),
                                    onOpen = { onOpen(nb.id) },
                                    onToggleFavorite = { onToggleFavorite(nb.id) },
                                    onDelete = { pendingDelete = nb },
                                    onMove = { pendingMove = nb },
                                )
                            }
                            repeat(columns - rowItems.size) { Spacer(Modifier.weight(1f)) }
                        }
                    }
                }
            }
        }

        Box(modifier = Modifier.align(Alignment.BottomEnd).padding(20.dp)) {
            FloatingActionButton(
                onClick = { showCreateMenu = true },
                containerColor = GnBlue,
                contentColor = Color.White,
            ) {
                Icon(Icons.Rounded.Add, contentDescription = "Crear")
            }
            DropdownMenu(expanded = showCreateMenu, onDismissRequest = { showCreateMenu = false }) {
                DropdownMenuItem(
                    text = { Text("Crear cuaderno") },
                    leadingIcon = { Icon(Icons.Rounded.MenuBook, contentDescription = null) },
                    onClick = {
                        showCreateMenu = false
                        onCreate("blank", currentFolderId)
                    },
                )
                DropdownMenuItem(
                    text = { Text("Pizarras") },
                    leadingIcon = { Icon(Icons.Rounded.ZoomOutMap, contentDescription = null) },
                    onClick = {
                        showCreateMenu = false
                        onCreate("whiteboard", currentFolderId)
                    },
                )
                DropdownMenuItem(
                    text = { Text("Documento de texto") },
                    leadingIcon = { Icon(Icons.Rounded.Description, contentDescription = null) },
                    onClick = {
                        showCreateMenu = false
                        onCreateText(currentFolderId)
                    },
                )
                HorizontalDivider()
                DropdownMenuItem(
                    text = { Text("Importar documentos") },
                    leadingIcon = { Icon(Icons.Rounded.PictureAsPdf, contentDescription = null) },
                    onClick = {
                        showCreateMenu = false
                        importFolderId = currentFolderId
                        documentPicker.launch(arrayOf("application/pdf", "text/*"))
                    },
                )
                DropdownMenuItem(
                    text = { Text("Crear carpeta") },
                    leadingIcon = { Icon(Icons.Rounded.CreateNewFolder, contentDescription = null) },
                    onClick = {
                        showCreateMenu = false
                        folderDraft = ""
                        showNewFolder = true
                    },
                )
            }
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

    if (showNewFolder) {
        AlertDialog(
            onDismissRequest = { showNewFolder = false },
            title = { Text("Nueva carpeta") },
            text = {
                OutlinedTextField(
                    value = folderDraft,
                    onValueChange = { folderDraft = it },
                    singleLine = true,
                    label = { Text("Nombre") },
                )
            },
            confirmButton = {
                TextButton(
                    enabled = folderDraft.isNotBlank(),
                    onClick = {
                        onCreateFolder(folderDraft.trim())
                        folderDraft = ""
                        showNewFolder = false
                    },
                ) { Text("Crear") }
            },
            dismissButton = { TextButton(onClick = { showNewFolder = false }) { Text("Cancelar") } },
        )
    }

    pendingMove?.let { nb ->
        AlertDialog(
            onDismissRequest = { pendingMove = null },
            title = { Text("Mover «${nb.title}»") },
            text = {
                Column(modifier = Modifier.heightIn(max = 360.dp).verticalScroll(rememberScrollState())) {
                    FolderPickRow(if (nb.folderId == null) "✓ Sin carpeta" else "Sin carpeta") {
                        onMoveNotebook(nb.id, null)
                        pendingMove = null
                    }
                    folders.forEach { folder ->
                        FolderPickRow(if (nb.folderId == folder.id) "✓ ${folder.name}" else folder.name) {
                            onMoveNotebook(nb.id, folder.id)
                            pendingMove = null
                        }
                    }
                }
            },
            confirmButton = { TextButton(onClick = { pendingMove = null }) { Text("Cerrar") } },
        )
    }
}

@Composable
private fun FolderChip(label: String, selected: Boolean, onClick: () -> Unit) {
    Surface(
        shape = RoundedCornerShape(12.dp),
        color = if (selected) GnBlue else MaterialTheme.colorScheme.surface,
        contentColor = if (selected) Color.White else MaterialTheme.colorScheme.onSurfaceVariant,
        modifier = Modifier.clickable { onClick() },
    ) {
        Row(modifier = Modifier.padding(horizontal = 11.dp, vertical = 7.dp), verticalAlignment = Alignment.CenterVertically) {
            Icon(
                if (label == "Todos") Icons.Rounded.FolderOpen else Icons.Rounded.Folder,
                contentDescription = null,
                modifier = Modifier.size(15.dp),
            )
            Spacer(Modifier.width(5.dp))
            Text(label, fontSize = 12.sp, fontWeight = FontWeight.SemiBold, maxLines = 1)
        }
    }
}

@Composable
private fun FolderPickRow(label: String, onClick: () -> Unit) {
    TextButton(onClick = onClick, modifier = Modifier.fillMaxWidth()) {
        Text(label, modifier = Modifier.fillMaxWidth(), textAlign = androidx.compose.ui.text.style.TextAlign.Start)
    }
}

@Composable
private fun NotebookCard(
    notebook: Notebook,
    pageCount: Int,
    isText: Boolean = false,
    folderName: String?,
    modifier: Modifier = Modifier,
    onOpen: () -> Unit,
    onToggleFavorite: () -> Unit,
    onDelete: () -> Unit,
    onMove: () -> Unit,
) {
    Column(modifier = modifier) {
        Box(
            modifier = Modifier
                .fillMaxWidth()
                .aspectRatio(0.78f)
                .shadow(4.dp, RoundedCornerShape(10.dp))
                .clip(RoundedCornerShape(10.dp))
                .background(coverBrush(notebook.cover))
                .clickable { onOpen() },
        ) {
            IconButton(
                modifier = Modifier.align(Alignment.TopStart).size(30.dp),
                onClick = onToggleFavorite,
            ) {
                Icon(
                    if (notebook.favorite) Icons.Rounded.Star else Icons.Rounded.StarBorder,
                    contentDescription = if (notebook.favorite) "Quitar de favoritos" else "Añadir a favoritos",
                    tint = if (notebook.favorite) Color(0xFFFFD54F) else Color.White.copy(alpha = 0.9f),
                    modifier = Modifier.size(15.dp),
                )
            }
            IconButton(
                modifier = Modifier.align(Alignment.TopEnd).size(30.dp),
                onClick = onDelete,
            ) {
                Icon(
                    Icons.Rounded.Delete,
                    contentDescription = "Eliminar ${notebook.title}",
                    tint = Color.White.copy(alpha = 0.9f),
                    modifier = Modifier.size(14.dp),
                )
            }
            IconButton(
                modifier = Modifier.align(Alignment.CenterEnd).size(28.dp),
                onClick = onMove,
            ) {
                Icon(
                    Icons.Rounded.Folder,
                    contentDescription = "Mover a carpeta",
                    tint = Color.White.copy(alpha = 0.9f),
                    modifier = Modifier.size(14.dp),
                )
            }
            val badge = when {
                notebook.infiniteCanvas -> "Pizarra"
                isText -> "Texto"
                else -> null
            }
            if (badge != null) {
                Surface(
                    modifier = Modifier.align(Alignment.TopCenter).padding(top = 6.dp),
                    shape = RoundedCornerShape(50),
                    color = Color.Black.copy(alpha = 0.30f),
                ) {
                    Text(
                        badge,
                        modifier = Modifier.padding(horizontal = 6.dp, vertical = 2.dp),
                        color = Color.White,
                        fontWeight = FontWeight.Bold,
                        fontSize = 8.5.sp,
                    )
                }
            }
            Text(
                notebook.title,
                modifier = Modifier.align(Alignment.BottomStart).padding(8.dp),
                color = Color.White,
                fontWeight = FontWeight.Bold,
                fontSize = 11.sp,
                maxLines = 2,
                overflow = TextOverflow.Ellipsis,
            )
        }
        Spacer(Modifier.height(4.dp))
        Text(notebook.title, fontWeight = FontWeight.SemiBold, fontSize = 11.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
        Text(
            (if (isText) "Documento de texto" else if (notebook.infiniteCanvas) "Pizarra" else "$pageCount ${if (pageCount == 1) "página" else "páginas"}") + (folderName?.let { " · $it" } ?: ""),
            fontSize = 9.5.sp,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
        )
        Spacer(Modifier.height(3.dp))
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
