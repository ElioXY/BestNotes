import { useState } from 'react';
import { Download, ExternalLink, FileText, RefreshCw } from 'lucide-react';
import type { PdfFile } from '../types';
import { fetchBlob } from './api';
import type { SyncController } from './controller';
import { formatBytes, formatRelative } from './library';
import { EmptyState, useNow } from './ui';

interface PdfsViewProps {
  controller: SyncController;
}

function pdfFileName(pdf: PdfFile): string {
  const clean = (pdf.name ?? 'documento').replace(/[\\/:*?"<>|]+/g, '-').trim() || 'documento';
  return /\.pdf$/i.test(clean) ? clean : `${clean}.pdf`;
}

/** The server stores blobs as application/octet-stream; browsers need the PDF type to show them. */
function asPdfBlob(blob: Blob): Blob {
  return blob.type === 'application/pdf' ? blob : new Blob([blob], { type: 'application/pdf' });
}

export default function PdfsView({ controller }: PdfsViewProps) {
  const { library, session } = controller;
  const now = useNow();
  const [busy, setBusy] = useState<{ id: string; action: 'open' | 'download' } | null>(null);

  const pdfs = Object.values(library.pdfs).sort((a, b) => Number(b.updatedAt ?? 0) - Number(a.updatedAt ?? 0));
  const totalBytes = pdfs.reduce((sum, pdf) => sum + (Number(pdf.size) || 0), 0);

  const loadBlob = async (pdf: PdfFile): Promise<Blob | null> => {
    try {
      return await fetchBlob(session.serverUrl, session.token, pdf.id);
    } catch (error) {
      controller.notify(error instanceof Error ? error.message : 'No se pudo descargar el PDF.', 'error');
      return null;
    }
  };

  const openPdf = async (pdf: PdfFile) => {
    if (busy) return;
    setBusy({ id: pdf.id, action: 'open' });
    // Open the tab during the click; after the download Safari would block it.
    const tab = window.open('', '_blank');
    if (tab) {
      try {
        tab.opener = null;
      } catch {
        /* the tab can already be closed */
      }
    }
    const blob = await loadBlob(pdf);
    if (!blob) {
      if (tab && !tab.closed) tab.close();
      setBusy(null);
      return;
    }
    const url = URL.createObjectURL(asPdfBlob(blob));
    if (tab && !tab.closed) {
      tab.location.href = url;
    } else {
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = pdfFileName(pdf);
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      controller.notify('El navegador bloqueó la pestaña. Descargamos el PDF en su lugar.', 'info');
    }
    window.setTimeout(() => URL.revokeObjectURL(url), 90_000);
    setBusy(null);
  };

  const downloadPdf = async (pdf: PdfFile) => {
    if (busy) return;
    setBusy({ id: pdf.id, action: 'download' });
    const blob = await loadBlob(pdf);
    if (!blob) {
      setBusy(null);
      return;
    }
    const url = URL.createObjectURL(asPdfBlob(blob));
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = pdfFileName(pdf);
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
    setBusy(null);
    controller.notify(`PDF «${pdfFileName(pdf)}» descargado.`, 'ok');
  };

  return (
    <div className="view view-pdfs">
      <header className="view-head">
        <div>
          <h1>PDF</h1>
          <p className="view-sub">
            {pdfs.length === 0
              ? 'Los documentos que adjuntas en la app aparecen aquí.'
              : `${pdfs.length} ${pdfs.length === 1 ? 'documento' : 'documentos'} · ${formatBytes(totalBytes)} en tu servidor.`}
          </p>
        </div>
        {pdfs.length > 0 ? (
          <div className="view-actions">
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => void controller.syncNow(true)}
              disabled={controller.syncing}
            >
              <RefreshCw size={16} className={controller.syncing ? 'spin' : ''} aria-hidden="true" /> Buscar nuevos
            </button>
          </div>
        ) : null}
      </header>

      {pdfs.length === 0 ? (
        <EmptyState
          icon={FileText}
          title="Aquí aparecerán tus PDF."
          text="Cuando adjuntes un PDF en BestNotes, se guardará en tu servidor y podrás abrirlo o descargarlo desde esta web, en cualquier dispositivo."
        >
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => void controller.syncNow(true)}
            disabled={controller.syncing}
          >
            <RefreshCw size={16} className={controller.syncing ? 'spin' : ''} aria-hidden="true" /> Buscar PDF nuevos
          </button>
        </EmptyState>
      ) : (
        <ul className="pdf-list">
          {pdfs.map((pdf) => {
            const isBusy = busy?.id === pdf.id;
            const pages = Number(pdf.pageCount) || 0;
            return (
              <li className="pdf-row" key={pdf.id}>
                <span className="pdf-badge" aria-hidden="true">
                  <FileText size={22} />
                </span>
                <div className="pdf-info">
                  <h2>{pdf.name || 'Documento sin nombre'}</h2>
                  <p>
                    {pages > 0 ? `${pages} ${pages === 1 ? 'página' : 'páginas'} · ` : ''}
                    {formatBytes(Number(pdf.size) || 0)} · Actualizado {formatRelative(Number(pdf.updatedAt) || 0, now)}
                  </p>
                </div>
                <div className="pdf-actions">
                  <button
                    type="button"
                    className="btn btn-ghost btn-small"
                    onClick={() => void openPdf(pdf)}
                    disabled={Boolean(busy)}
                    aria-label={`Abrir ${pdf.name || 'PDF'}`}
                  >
                    {isBusy && busy?.action === 'open' ? (
                      <span className="spinner" aria-hidden="true" />
                    ) : (
                      <ExternalLink size={15} aria-hidden="true" />
                    )}
                    {isBusy && busy?.action === 'open' ? 'Abriendo…' : 'Abrir'}
                  </button>
                  <button
                    type="button"
                    className="icon-btn"
                    onClick={() => void downloadPdf(pdf)}
                    disabled={Boolean(busy)}
                    aria-label={`Descargar ${pdf.name || 'PDF'}`}
                    title="Descargar PDF"
                  >
                    {isBusy && busy?.action === 'download' ? (
                      <span className="spinner" aria-hidden="true" />
                    ) : (
                      <Download size={17} aria-hidden="true" />
                    )}
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
