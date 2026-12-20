package app.bestnotes.android.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.gestures.detectDragGestures
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Close
import androidx.compose.material.icons.rounded.Pause
import androidx.compose.material.icons.rounded.PlayArrow
import androidx.compose.material.icons.rounded.Replay
import androidx.compose.material.icons.rounded.Timer
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import app.bestnotes.shared.study.Pomodoro
import kotlin.math.roundToInt

/** Compact Pomodoro timer that floats over the page while the student writes. */
@Composable
fun FloatingPomodoro(
    secondsLeft: Int,
    totalMinutes: Int,
    running: Boolean,
    onToggle: () -> Unit,
    onReset: () -> Unit,
    onClose: () -> Unit,
    modifier: Modifier = Modifier,
) {
    BoxWithConstraints(modifier = modifier.fillMaxSize()) {
        val density = LocalDensity.current
        val boxW = maxWidth
        val boxH = maxHeight
        val cardW = 206.dp
        val cardH = 80.dp
        var offset by remember { mutableStateOf(Offset.Zero) }
        val topPadding = 76.dp
        val endPadding = 10.dp
        val minX = with(density) { (boxW - cardW - endPadding - 6.dp).toPx().coerceAtLeast(0f) }
        val minY = with(density) { (boxH - cardH - topPadding - 6.dp).toPx().coerceAtLeast(0f) }
        val fraction = Pomodoro.remainingFraction(secondsLeft, totalMinutes)
        val finished = secondsLeft <= 0 && !running

        Surface(
            modifier = Modifier
                .align(Alignment.TopEnd)
                .padding(top = topPadding, end = endPadding)
                .offset { IntOffset(offset.x.roundToInt(), offset.y.roundToInt()) }
                .width(cardW)
                .height(cardH),
            shape = RoundedCornerShape(16.dp),
            color = MaterialTheme.colorScheme.surface,
            shadowElevation = 10.dp,
            tonalElevation = 4.dp,
        ) {
            Column(modifier = Modifier.fillMaxSize()) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .pointerInput(minX, minY) {
                            detectDragGestures { change, drag ->
                                change.consume()
                                offset = Offset(
                                    (offset.x + drag.x).coerceIn(-minX, 0f),
                                    (offset.y + drag.y).coerceIn(-minY, minY),
                                )
                            }
                        }
                        .padding(start = 8.dp, end = 2.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Icon(
                        Icons.Rounded.Timer,
                        contentDescription = null,
                        modifier = Modifier.size(14.dp),
                        tint = if (finished) Color(0xFFD92D20) else GnBlueDeep,
                    )
                    Text(
                        if (finished) "¡Tiempo!" else "Pomodoro",
                        modifier = Modifier.weight(1f).padding(start = 4.dp),
                        fontSize = 11.5.sp,
                        fontWeight = FontWeight.Bold,
                        color = if (finished) Color(0xFFD92D20) else GnBlueDeep,
                        maxLines = 1,
                    )
                    IconButton(onClick = onClose, modifier = Modifier.size(26.dp)) {
                        Icon(
                            Icons.Rounded.Close,
                            contentDescription = "Cerrar Pomodoro",
                            modifier = Modifier.size(13.dp),
                            tint = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    }
                }
                Row(
                    modifier = Modifier.fillMaxWidth().padding(horizontal = 8.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Text(
                        Pomodoro.formatClock(secondsLeft),
                        modifier = Modifier.weight(1f),
                        fontSize = 22.sp,
                        fontWeight = FontWeight.Bold,
                        fontFamily = FontFamily.Monospace,
                        maxLines = 1,
                    )
                    IconButton(onClick = onReset, modifier = Modifier.size(28.dp)) {
                        Icon(
                            Icons.Rounded.Replay,
                            contentDescription = "Reiniciar",
                            modifier = Modifier.size(15.dp),
                            tint = GnBlueDeep,
                        )
                    }
                    IconButton(
                        onClick = onToggle,
                        modifier = Modifier.size(30.dp).clip(CircleShape).background(GnBlue),
                    ) {
                        Icon(
                            if (running) Icons.Rounded.Pause else Icons.Rounded.PlayArrow,
                            contentDescription = if (running) "Pausar" else "Iniciar",
                            modifier = Modifier.size(17.dp),
                            tint = Color.White,
                        )
                    }
                }
                Spacer(Modifier.height(3.dp))
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 8.dp)
                        .height(3.dp)
                        .clip(RoundedCornerShape(2.dp))
                        .background(MaterialTheme.colorScheme.surfaceVariant),
                ) {
                    Box(
                        modifier = Modifier
                            .fillMaxWidth(fraction.coerceIn(0f, 1f))
                            .height(3.dp)
                            .background(GnBlue),
                    )
                }
            }
        }
    }
}
