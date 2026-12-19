package app.bestnotes.android.ui

import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.graphics.Color
import app.bestnotes.shared.model.ThemeMode
import app.bestnotes.shared.perf.QualityProfile
import app.bestnotes.shared.perf.qualityFor

val GnBlue = Color(0xFF2F6FED)
val GnBlueDeep = Color(0xFF274F91)
val GnCanvas = Color(0xFFEFE8DA)
val PaperWhite = Color(0xFFFFFFFF)
val InkDark = Color(0xFF241C14)

/** Device rendering budget; screens read it to drop shadows or extra effects on slow tablets. */
val LocalQuality = staticCompositionLocalOf<QualityProfile> { qualityFor(ramMb = 4096, lowRamDevice = false, cpuCores = 8) }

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

/** WCAG AAA-level pairing: black on white or yellow on black, no mid tones. */
private val HighContrastLight = lightColorScheme(
    primary = Color(0xFF000000),
    onPrimary = Color(0xFFFFFFFF),
    primaryContainer = Color(0xFFFFFFFF),
    onPrimaryContainer = Color(0xFF000000),
    secondary = Color(0xFF000000),
    onSecondary = Color(0xFFFFFFFF),
    background = Color(0xFFFFFFFF),
    onBackground = Color(0xFF000000),
    surface = Color(0xFFFFFFFF),
    onSurface = Color(0xFF000000),
    surfaceVariant = Color(0xFFF2F2F2),
    onSurfaceVariant = Color(0xFF000000),
    outline = Color(0xFF000000),
    error = Color(0xFFB00020),
    onError = Color(0xFFFFFFFF),
)

private val HighContrastDark = darkColorScheme(
    primary = Color(0xFFFFFF00),
    onPrimary = Color(0xFF000000),
    primaryContainer = Color(0xFF000000),
    onPrimaryContainer = Color(0xFFFFFFFF),
    secondary = Color(0xFFFFFFFF),
    onSecondary = Color(0xFF000000),
    background = Color(0xFF000000),
    onBackground = Color(0xFFFFFFFF),
    surface = Color(0xFF000000),
    onSurface = Color(0xFFFFFFFF),
    surfaceVariant = Color(0xFF1A1A1A),
    onSurfaceVariant = Color(0xFFFFFFFF),
    outline = Color(0xFFFFFFFF),
    error = Color(0xFFFF6B6B),
    onError = Color(0xFF000000),
)

@Composable
fun BestNotesTheme(
    theme: ThemeMode = ThemeMode.SYSTEM,
    highContrast: Boolean = false,
    content: @Composable () -> Unit,
) {
    val dark = when (theme) {
        ThemeMode.DARK -> true
        ThemeMode.LIGHT -> false
        ThemeMode.SYSTEM -> isSystemInDarkTheme()
    }
    val scheme = when {
        highContrast && dark -> HighContrastDark
        highContrast -> HighContrastLight
        dark -> DarkScheme
        else -> LightScheme
    }
    MaterialTheme(colorScheme = scheme, content = content)
}
