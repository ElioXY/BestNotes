import { Capacitor } from '@capacitor/core';
import { useLibrary, pdfBlobs, newId, createPage } from '../store/library';
import { loadPdfDocument, extractPdfText } from './pdfjs';
import type { Notebook, Page } from '../types';

const COVER_SEQUENCE = ['#2D9CDB', '#F2C94C', '#EB5757', '#27AE60', '#9B51E0', '#5B8A72', '#F2994A', '#C8A27C'];

/** Opens the native file picker (or a hidden <input> on the web preview). */
export function pickFiles(accept: string): Promise<File[]> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = accept;
    input.multiple = true;
    input.style.position = 'fixed';
    input.style.opacity = '0';
    input.style.pointerEvents = 'none';
    document.body.appendChild(input);
    input.onchange = () => {
      const files = Array.from(input.files ?? []);
      input.remove();
      resolve(files);
    };
    // Cancel detection is unreliable across platforms — resolve empty on focus return.
    input.click();
  });
}

export function pickImages(): Promise<File[]> {
  return pickFiles('image/*');
}

export async function fileToDataUrl(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

/** Downscale large images before embedding them in a note (keeps sync light). */
export async function compressImage(file: Blob, maxSide = 2000): Promise<{ dataUrl: string; width: number; height: number }> {
  const dataUrl = await fileToDataUrl(file);
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = reject;
    el.src = dataUrl;
  });
  const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
  const w = Math.round(img.width * scale);
  const h = Math.round(img.height * scale);
  if (scale === 1 && file.size < 900_000 && /^image\/(png|jpeg)$/.test(file.type)) {
    return { dataUrl, width: img.width, height: img.height };
  }
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  canvas.getContext('2d')!.drawImage(img, 0, 0, w, h);
  return { dataUrl: canvas.toDataURL('image/jpeg', 0.86), width: w, height: h };
}

/** Import a PDF file as a new notebook whose pages render the PDF. */
export async function importPdfAsNotebook(file: File, opts: { folderId?: string | null } = {}): Promise<Notebook> {
  const data = await file.arrayBuffer();
  const pdfId = newId();
  await pdfBlobs.put(pdfId, data);
  const doc = await loadPdfDocument(pdfId);
  const now = Date.now();
  const pages: Page[] = [];
  for (let i = 0; i < doc.numPages; i++) {
    pages.push(
      createPage({
        kind: 'pdf',
        pdfId,
        pdfPage: i,
        paper: 'blank',
        background: 'white',
        createdAt: now + i,
        updatedAt: now + i,
      }),
    );
  }
  const lib = useLibrary.getState();
  const color = COVER_SEQUENCE[Object.keys(lib.notebooks).length % COVER_SEQUENCE.length];
  lib.addPdf({ id: pdfId, name: file.name, size: file.size, pageCount: doc.numPages, updatedAt: now });
  const nb = lib.createNotebook({
    title: file.name.replace(/\.pdf$/i, ''),
    cover: { type: 'solid', color: '#3B6FB6' },
    folderId: opts.folderId ?? null,
  });
  // Replace the placeholder page with the PDF pages.
  useLibrary.setState((s) => ({
    pages: { ...s.pages, ...Object.fromEntries(pages.map((p) => [p.id, p])) },
    notebooks: {
      ...s.notebooks,
      [nb.id]: { ...s.notebooks[nb.id], pageIds: pages.map((p) => p.id), updatedAt: now },
    },
  }));
  void color;
  await useLibrary.getState().persist();
  // Extract text in the background for AI + search.
  void extractPdfText(pdfId).catch(() => {});
  return useLibrary.getState().notebooks[nb.id];
}

/** Export a file through the share sheet (native) or a download (web). */
export async function shareFile(fileName: string, data: Uint8Array, mime: string) {
  const blob = new Blob([data as unknown as BlobPart], { type: mime });
  if (Capacitor.isNativePlatform()) {
    const { Filesystem, Directory } = await import('@capacitor/filesystem');
    const { Share } = await import('@capacitor/share');
    const base64 = await blobToBase64(blob);
    const written = await Filesystem.writeFile({ path: fileName, data: base64, directory: Directory.Cache });
    await Share.share({ title: fileName, url: written.uri, dialogTitle: 'Compartir' });
    return;
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve((reader.result as string).split(',')[1] ?? '');
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}
