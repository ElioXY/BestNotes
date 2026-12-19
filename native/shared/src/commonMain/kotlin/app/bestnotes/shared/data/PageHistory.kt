package app.bestnotes.shared.data

import app.bestnotes.shared.model.Page

/**
 * Undo/redo stack of page snapshots. Every page edit (ink, text, images, stickers, paper,
 * recordings) is one entry, so undo and redo cover all page actions, not only strokes.
 */
class PageHistory(private val limit: Int = 40) {
    private val past = ArrayDeque<Page>()
    private val future = ArrayDeque<Page>()

    val canUndo: Boolean get() = past.isNotEmpty()
    val canRedo: Boolean get() = future.isNotEmpty()
    val undoDepth: Int get() = past.size
    val redoDepth: Int get() = future.size

    /** Records [before] as the state to restore and clears the redo branch. */
    fun record(before: Page) {
        past.addLast(before)
        while (past.size > limit) past.removeFirst()
        future.clear()
    }

    fun undo(current: Page): Page? {
        val prev = past.removeLastOrNull() ?: return null
        future.addLast(current)
        return prev
    }

    fun redo(current: Page): Page? {
        val next = future.removeLastOrNull() ?: return null
        past.addLast(current)
        return next
    }

    fun clear() {
        past.clear()
        future.clear()
    }
}
