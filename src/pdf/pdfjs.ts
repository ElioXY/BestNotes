import * as pdfjsLib from 'pdfjs-dist';
import workerSrc from './worker';
import { pdfBlobs } from '../store/library';

pdfjsLib.GlobalWorkerOptions.workerSrc = workerSrc;

const cache = new Map<string, Promise<any>>();

export async function loadPdfDocument(pdfId: string) {
  let doc = cache.get(pdfId);
  if (!doc) {
    doc = (async () => {
      const data = await pdfBlobs.get(pdfId);
      if (!data) throw new Error('No se encontró el archivo PDF');
      const task = pdfjsLib.getDocument({ data: new Uint8Array(data), isEvalSupported: false, useSystemFonts: true });
      return task.promise;
    })();
    cache.set(pdfId, doc);
  }
  return doc;
}

export function invalidatePdfCache(pdfId?: string) {
  if (pdfId) cache.delete(pdfId);
  else cache.clear();
}

export interface RenderedPdfPage {
  canvas: HTMLCanvasElement;
  aspect: number;
}

const pageRenderCache = new Map<string, Promise<RenderedPdfPage>>();

/** Render a PDF page at ~150 DPI into an offscreen canvas (cached). */
export async function renderPdfPage(pdfId: string, pageIndex: number, rotation: 0 | 90 | 180 | 270 = 0, targetWidth = 1460): Promise<RenderedPdfPage> {
  const key = `${pdfId}:${pageIndex}:${rotation}:${targetWidth}`;
  let p = pageRenderCache.get(key);
  if (p) return p;
  p = (async () => {
    const doc = await loadPdfDocument(pdfId);
    const page = await doc.getPage(pageIndex + 1);
    const base = page.getViewport({ scale: 1, rotation });
    const scale = targetWidth / base.width;
    const viewport = page.getViewport({ scale, rotation });
    const canvas = document.createElement('canvas');
    canvas.width = Math.floor(viewport.width);
    canvas.height = Math.floor(viewport.height);
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvasContext: ctx, viewport } as any).promise;
    return { canvas, aspect: canvas.width / canvas.height };
  })();
  pageRenderCache.set(key, p);
  return p;
}

/** Extract the text layer of a page (for AI and search). */
export const pdfTextCache = new Map<string, string[]>();

export async function extractPdfText(pdfId: string, onProgress?: (done: number, total: number) => void): Promise<string[]> {
  const cached = pdfTextCache.get(pdfId);
  if (cached) return cached;
  const doc = await loadPdfDocument(pdfId);
  const pages: string[] = [];
  for (let i = 1; i <= doc.numPages; i++) {
    const page = await doc.getPage(i);
    const content = await page.getTextContent();
    const text = content.items
      .map((item: any) => ('str' in item ? item.str + (item.hasEOL ? '\n' : ' ') : ''))
      .join('')
      .replace(/[ \t]+/g, ' ')
      .trim();
    pages.push(text);
    onProgress?.(i, doc.numPages);
  }
  pdfTextCache.set(pdfId, pages);
  return pages;
}
