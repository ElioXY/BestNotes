package app.bestnotes.android.ui

import android.annotation.SuppressLint
import android.view.ViewGroup
import android.webkit.WebChromeClient
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.compose.foundation.background
import androidx.compose.foundation.gestures.detectDragGestures
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Close
import androidx.compose.material.icons.rounded.DragIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.viewinterop.AndroidView
import kotlin.math.roundToInt

data class FloatingTarget(val url: String, val title: String)

/** Native draggable, resizable floating panel that hosts a web page or YouTube embed. */
@Composable
fun FloatingWebWindow(
    target: FloatingTarget,
    onClose: () -> Unit,
    modifier: Modifier = Modifier,
) {
    BoxWithConstraints(modifier = modifier.fillMaxSize()) {
        val density = LocalDensity.current
        val boxW = maxWidth
        val boxH = maxHeight
        var width by remember(target.url) { mutableStateOf(minOf(360.dp, boxW - 24.dp).coerceAtLeast(240.dp)) }
        var height by remember(target.url) { mutableStateOf(minOf(440.dp, boxH - 120.dp).coerceAtLeast(260.dp)) }
        var offset by remember(target.url) { mutableStateOf(Offset.Zero) }
        val topPadding = 64.dp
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
                                    (offset.y + drag.y).coerceIn(-maxDragY, 0f),
                                )
                            }
                        }
                        .padding(start = 10.dp, end = 2.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Icon(
                        Icons.Rounded.DragIndicator,
                        contentDescription = "Arrastrar ventana",
                        tint = androidx.compose.ui.graphics.Color.White.copy(alpha = 0.8f),
                    )
                    Text(
                        target.title,
                        modifier = Modifier.weight(1f).padding(start = 4.dp),
                        color = androidx.compose.ui.graphics.Color.White,
                        fontWeight = FontWeight.SemiBold,
                        fontSize = 13.sp,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                    )
                    IconButton(onClick = onClose, modifier = Modifier.size(38.dp)) {
                        Icon(
                            Icons.Rounded.Close,
                            contentDescription = "Cerrar ventana",
                            tint = androidx.compose.ui.graphics.Color.White,
                        )
                    }
                }
                Box(modifier = Modifier.weight(1f).fillMaxWidth()) {
                    AndroidWebView(url = target.url, modifier = Modifier.fillMaxSize())
                    Box(
                        modifier = Modifier
                            .align(Alignment.BottomEnd)
                            .size(34.dp)
                            .clip(RoundedCornerShape(topStart = 10.dp))
                            .background(MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.9f))
                            .pointerInput(boxW, boxH) {
                                detectDragGestures { change, drag ->
                                    change.consume()
                                    val maxW = with(density) { (boxW - 16.dp).toPx() }
                                    val maxH = with(density) { (boxH - 32.dp).toPx() }
                                    val minW = with(density) { 240.dp.toPx() }
                                    val minH = with(density) { 240.dp.toPx() }
                                    width = with(density) {
                                        (width.toPx() + drag.x).coerceIn(minW, maxW.coerceAtLeast(minW)).toDp()
                                    }
                                    height = with(density) {
                                        (height.toPx() + drag.y).coerceIn(minH, maxH.coerceAtLeast(minH)).toDp()
                                    }
                                }
                            },
                        contentAlignment = Alignment.Center,
                    ) {
                        Text("◢", fontSize = 11.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    }
                }
            }
        }
    }
}

@SuppressLint("SetJavaScriptEnabled")
@Composable
private fun AndroidWebView(url: String, modifier: Modifier = Modifier) {
    AndroidView(
        modifier = modifier,
        factory = { ctx ->
            WebView(ctx).apply {
                settings.javaScriptEnabled = true
                settings.domStorageEnabled = true
                settings.mediaPlaybackRequiresUserGesture = false
                webViewClient = WebViewClient()
                webChromeClient = WebChromeClient()
                layoutParams = ViewGroup.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT,
                    ViewGroup.LayoutParams.MATCH_PARENT,
                )
                loadUrl(url)
            }
        },
        update = { view ->
            if (view.url != url) view.loadUrl(url)
        },
    )
}

private fun Dp.coerceAtLeast(other: Dp): Dp = if (this < other) other else this
