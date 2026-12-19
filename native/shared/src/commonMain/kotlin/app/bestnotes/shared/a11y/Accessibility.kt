package app.bestnotes.shared.a11y

import app.bestnotes.shared.i18n.AppStrings
import app.bestnotes.shared.model.Page

/**
 * Text alternative for the ink canvas so screen readers (TalkBack / VoiceOver) can describe
 * what a page contains: ink count, text items with their content and image/sticker count.
 */
fun pageAccessibilitySummary(page: Page, language: String): String {
    val strokes = page.strokes.size
    val texts = page.texts.size
    val images = page.images.size + page.stickers.size
    val base = if (strokes == 0 && texts == 0 && images == 0) {
        AppStrings.t("a11y.empty", language)
    } else {
        AppStrings.t("a11y.page", language)
            .replaceFirst("%d", strokes.toString())
            .replaceFirst("%d", texts.toString())
            .replaceFirst("%d", images.toString())
    }
    val textContent = page.texts.joinToString(" · ") { it.text.trim() }.takeIf { it.isNotBlank() }
    return if (textContent != null) "$base: $textContent" else base
}
