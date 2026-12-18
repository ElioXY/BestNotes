package app.bestnotes.android.ui

import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color
import app.bestnotes.shared.model.ThemeMode

val GnBlue = Color(0xFF2F6FED)
val GnBlueDeep = Color(0xFF274F91)
val GnCanvas = Color(0xFFEFE8DA)
val PaperWhite = Color(0xFFFFFFFF)
val InkDark = Color(0xFF241C14)

private val LightScheme = lightColorScheme(
    primary = GnBlue,
    onPrimary = Color.White,
    primaryContainer = Color(0xFFDCE8FF),
    onPrimaryContainer = Color(0xFF102A56),
    secondary = GnBlueDeep,
    onSecondary = Color.White,
    background = GnCanvas,
    onBackground = InkDark,
    surface = Color(0xFFFFFDF9),
    onSurface = InkDark,
    surfaceVariant = Color(0xFFF1E9DA),
    onSurfaceVariant = Color(0xFF6F6253),
    outline = Color(0xFFD8CDBB),
)

private val DarkScheme = darkColorScheme(
    primary = Color(0xFF6D9BFF),
    onPrimary = Color(0xFF0A1B3A),
    primaryContainer = Color(0xFF23447F),
    onPrimaryContainer = Color(0xFFDCE8FF),
    secondary = Color(0xFF9BB8F0),
    onSecondary = Color(0xFF0A1B3A),
    background = Color(0xFF121417),
    onBackground = Color(0xFFF2EFEA),
    surface = Color(0xFF1C1F24),
    onSurface = Color(0xFFF2EFEA),
    surfaceVariant = Color(0xFF2A2E35),
    onSurfaceVariant = Color(0xFFC9C2B8),
    outline = Color(0xFF4A4F58),
)

@Composable
fun BestNotesTheme(theme: ThemeMode = ThemeMode.SYSTEM, content: @Composable () -> Unit) {
    val dark = when (theme) {
        ThemeMode.DARK -> true
        ThemeMode.LIGHT -> false
        ThemeMode.SYSTEM -> isSystemInDarkTheme()
    }
    MaterialTheme(colorScheme = if (dark) DarkScheme else LightScheme, content = content)
}
