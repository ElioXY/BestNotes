package app.bestnotes.android.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Button
import androidx.compose.material3.MaterialTheme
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
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import app.bestnotes.shared.i18n.AppStrings

/** Short first-run tutorial (three cards), no registration form. Language follows settings. */
@Composable
fun OnboardingDialog(language: String, onDone: () -> Unit) {
    val lang = AppStrings.normalize(language)
    var step by remember { mutableStateOf(0) }
    val titles = listOf("onboarding.step1.title", "onboarding.step2.title", "onboarding.step3.title")
    val bodies = listOf("onboarding.step1.body", "onboarding.step2.body", "onboarding.step3.body")
    Dialog(onDismissRequest = onDone, properties = DialogProperties(usePlatformDefaultWidth = false)) {
        Surface(
            modifier = Modifier.fillMaxWidth().padding(20.dp),
            shape = RoundedCornerShape(24.dp),
            color = MaterialTheme.colorScheme.surface,
        ) {
            Column(modifier = Modifier.padding(22.dp)) {
                Text(
                    AppStrings.t("onboarding.title", lang),
                    fontWeight = FontWeight.Bold,
                    fontSize = 20.sp,
                )
                Spacer(Modifier.height(14.dp))
                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    titles.indices.forEach { index ->
                        Box(
                            modifier = Modifier
                                .size(8.dp)
                                .clip(CircleShape)
                                .background(
                                    if (index == step) MaterialTheme.colorScheme.primary
                                    else MaterialTheme.colorScheme.outline.copy(alpha = 0.4f),
                                ),
                        )
                    }
                }
                Spacer(Modifier.height(14.dp))
                Text(
                    AppStrings.t(titles[step], lang),
                    fontWeight = FontWeight.SemiBold,
                    fontSize = 17.sp,
                )
                Spacer(Modifier.height(6.dp))
                Text(
                    AppStrings.t(bodies[step], lang),
                    fontSize = 14.sp,
                    lineHeight = 20.sp,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
                Spacer(Modifier.height(18.dp))
                Row(modifier = Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                    TextButton(onClick = onDone) { Text(AppStrings.t("onboarding.skip", lang)) }
                    Spacer(Modifier.weight(1f))
                    Button(onClick = { if (step < titles.lastIndex) step++ else onDone() }) {
                        Text(AppStrings.t(if (step < titles.lastIndex) "onboarding.next" else "onboarding.start", lang))
                    }
                }
            }
        }
    }
}
