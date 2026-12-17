/** Creates a notebook from a student template using the regular library store. */
import { useLibrary } from '../store/library';
import type { CoverStyle, Notebook } from '../types';
import { getTemplate, templateFirstPageTexts, type StudentTemplateId } from './model';

export function createNotebookFromTemplate(
  templateId: StudentTemplateId,
  opts: { title?: string; folderId?: string | null; cover?: CoverStyle } = {},
): Notebook | null {
  const template = getTemplate(templateId);
  const store = useLibrary.getState();
  const nb = store.createNotebook({
    title: opts.title?.trim() || template.title,
    cover: opts.cover ?? template.cover,
    folderId: opts.folderId ?? null,
  });
  const first = useLibrary.getState().pages[nb.pageIds[0]];
  if (first) {
    useLibrary.getState().updatePage({
      ...first,
      paper: template.paper,
      background: template.background,
      orientation: template.orientation,
      texts: templateFirstPageTexts(templateId),
    });
  }
  return nb;
}
