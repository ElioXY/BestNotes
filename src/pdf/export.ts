import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import type { ImageItem, Notebook, Page, PdfFile, TextItem } from '../types';
import { pageSize } from '../ink/paper';

export const PAGE_W_PT = 595.28; // A4 portrait in PDF points
export const PAGE_H_PT = 841.89;

function wrap(PDFText: string[], text: string, maxWidth: number, size: number): string[] {
  // naive wrap: ~0.5em per character average for Helvetica
  const perLine = Math.max(10, Math.floor(maxWidth / (size * 0.5)));
  const lines: string[] = [];
  for (const paragraph of text.split('\n')) {
    let line = '';
    for (const word of paragraph.split(' ')) {
      if ((line + ' ' + word).trim().length > perLine && line) {
        lines.push(line);
        line = word;
      } else {
        line = (line + ' ' + word).trim();
      }
    }
    lines.push(line);
  }
  return lines;
}

async function embedImage(pdf: PDFDocument, item: ImageItem) {
  const isPng = item.src.startsWith('data:image/png');
  const bytes = Uint8Array.from(atob(item.src.split(',')[1]), (c) => c.charCodeAt(0));
  return isPng ? pdf.embedPng(bytes) : pdf.embedJpg(bytes);
}

/** Export a notebook to PDF. Optional flatten of PDF pages behind annotations. */
export async function exportNotebookPdf(
  notebook: Notebook,
  pages: Page[],
  pdfs: Record<string, PdfFile>,
  getPdfBytes: (id: string) => Promise<ArrayBuffer | undefined>,
  opts: { pdfBackground: boolean } = { pdfBackground: true },
): Promise<Uint8Array> {
  const out = await PDFDocument.create();
  out.setTitle(notebook.title);
  out.setCreator('BestNotes');

  for (const page of pages) {
    const landscape = page.orientation === 'landscape';
    const w = landscape ? PAGE_H_PT : PAGE_W_PT;
    const h = landscape ? PAGE_W_PT : PAGE_H_PT;
    const p = out.addPage([w, h]);
    const scale = w / pageSize(page.orientation).w;

    // PDF background
    if (page.kind === 'pdf' && page.pdfId && opts.pdfBackground) {
      const bytes = await getPdfBytes(page.pdfId);
      if (bytes) {
        try {
          const src = await PDFDocument.load(bytes, { ignoreEncryption: true });
          const [embedded] = await out.embedPages([src.getPage(page.pdfPage ?? 0)]);
          p.drawPage(embedded, { x: 0, y: 0, width: w, height: h });
        } catch {
          /* encrypted or malformed PDF — fall back to blank */
        }
      }
    } else {
      const bg = { white: [1, 1, 1], ivory: [0.984, 0.969, 0.925], yellow: [1, 0.973, 0.839], green: [0.918, 0.953, 0.902], dark: [0.106, 0.106, 0.114] }[
        page.background
      ] as [number, number, number];
      p.drawRectangle({ x: 0, y: 0, width: w, height: h, color: rgb(...bg) });
    }

    // Ink strokes as polylines
    for (const stroke of page.strokes) {
      const color = hexToRgb(stroke.color);
      for (let i = 1; i < stroke.points.length; i++) {
        const a = stroke.points[i - 1];
        const b = stroke.points[i];
        p.drawLine({
          start: { x: a.x * scale, y: h - a.y * scale },
          end: { x: b.x * scale, y: h - b.y * scale },
          thickness: Math.max(0.4, stroke.width * scale),
          color: rgb(...color),
          opacity: stroke.tool === 'highlighter' ? 0.3 : stroke.opacity,
        });
      }
    }

    // Images
    for (const img of page.images) {
      try {
        const embedded = await embedImage(out, img);
        p.drawImage(embedded, { x: img.x * scale, y: h - (img.y + img.height) * scale, width: img.width * scale, height: img.height * scale });
      } catch {
        /* unsupported codec */
      }
    }

    // Text
    const font = await out.embedFont(StandardFonts.Helvetica);
    for (const txt of page.texts) {
      const size = txt.fontSize * scale * 0.75;
      let y = h - txt.y * scale - size;
      for (const line of wrap([], txt.text, txt.width * scale, size)) {
        p.drawText(line, { x: txt.x * scale, y, size, font, color: rgb(...hexToRgb(txt.color)) });
        y -= size * 1.32;
      }
    }
  }
  return out.save();
}

export type { TextItem };

function hexToRgb(hex: string): [number, number, number] {
  const m = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
  if (!m) return [0, 0, 0];
  return [parseInt(m[1], 16) / 255, parseInt(m[2], 16) / 255, parseInt(m[3], 16) / 255];
}
