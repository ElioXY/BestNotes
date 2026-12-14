import { useState } from 'react';
import { FileImage, FilePen, FileText, Link2, Loader2 } from 'lucide-react';
import { Modal } from './Modal';
import { useLibrary, pdfBlobs } from '../store/library';
import { exportNotebookPdf } from '../pdf/export';
import { shareFile } from '../pdf/import';
import { useUI } from '../store/ui';
import styles from './ShareExportSheet.module.css';

export function ShareExportSheet({ open, onClose, notebookId }: { open: boolean; onClose: () => void; notebookId: string }) {
  const notebooks = useLibrary((s) => s.notebooks);
  const pages = useLibrary((s) => s.pages);
  const [busy, setBusy] = useState<string | null>(null);
  const toast = useUI((s) => s.toast);
  const nb = notebooks[notebookId];

  const exportPdf = async (pdfBackground: boolean) => {
    if (!nb) return;
    setBusy('pdf');
    try {
      const list = nb.pageIds.map((id) => pages[id]).filter(Boolean);
      const bytes = await exportNotebookPdf(nb, list, {}, (id) => pdfBlobs.get(id), { pdfBackground });
      await shareFile(`${sanitize(nb.title)}.pdf`, bytes, 'application/pdf');
      toast('PDF exportado', 'success');
      onClose();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Error exportando', 'error');
    } finally {
      setBusy(null);
    }
  };

  const exportMarkdown = async () => {
    if (!nb) return;
    const list = nb.pageIds.map((id) => pages[id]).filter(Boolean);
    let md = `# ${nb.title}\n\n`;
    list.forEach((p, i) => {
      md += `\n---\n\n## Página ${i + 1}\n\n`;
      if (p.kind === 'pdf') md += `_Documento PDF · página ${(p.pdfPage ?? 0) + 1}_\n\n`;
      for (const t of p.texts) md += `${t.text}\n\n`;
      if (p.typed) md += `${p.typed}\n\n`;
      const strokes = p.strokes.length;
      if (strokes) md += `> ${strokes} trazos de tinta\n\n`;
      for (const img of p.images) if (img.audio) md += `> 🎙 Nota de voz adjunta\n\n`;
    });
    await shareFile(`${sanitize(nb.title)}.md`, new Uint8Array(new TextEncoder().encode(md)), 'text/markdown');
    toast('Markdown exportado', 'success');
    onClose();
  };

  return (
    <Modal open={open} onClose={onClose} title="Compartir y exportar">
      <div className={styles.options}>
        <button className={styles.option} onClick={() => exportPdf(true)} disabled={busy !== null}>
          <FilePen size={20} />
          <div>
            <span>Exportar a PDF</span>
            <small>Con tus trazos y anotaciones</small>
          </div>
          {busy === 'pdf' && <Loader2 size={16} className={styles.spin} />}
        </button>
        {nb && nb.pageIds.some((id) => pages[id]?.kind === 'pdf') && (
          <button className={styles.option} onClick={() => exportPdf(false)} disabled={busy !== null}>
            <FileImage size={20} />
            <div>
              <span>Exportar solo anotaciones</span>
              <small>Páginas transparentes sin el PDF de fondo</small>
            </div>
          </button>
        )}
        <button className={styles.option} onClick={exportMarkdown}>
          <FileText size={20} />
          <div>
            <span>Exportar texto (Markdown)</span>
            <small>Ideal para Obsidian, Notion o IA</small>
          </div>
        </button>
        <button
          className={styles.option}
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(`BestNotes · ${nb?.title}`);
              toast('Copiado al portapapeles', 'success');
            } catch {
              toast('No se pudo copiar', 'error');
            }
          }}
        >
          <Link2 size={20} />
          <div>
            <span>Copiar referencia</span>
            <small>Para pegar en otras apps</small>
          </div>
        </button>
      </div>
    </Modal>
  );
}

const sanitize = (s: string) => s.replace(/[\\/:*?"<>|]+/g, '-').slice(0, 80) || 'Cuaderno';
