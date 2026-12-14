import { useEffect, useRef, useState } from 'react';
import { renderPdfPage } from '../pdf/pdfjs';

/** Renders the PDF page behind a vector page. Clicks toggle the pen overlay. */
export function PdfBackground({
  pdfId,
  pageIndex,
  rotation,
  opacity,
  onTurn,
}: {
  pdfId: string;
  pageIndex: number;
  rotation: 0 | 90 | 180 | 270;
  opacity: number;
  onTurn?: (direction: 'next' | 'prev') => void;
}) {
  const hostRef = useRef<HTMLDivElement>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const { canvas, aspect } = await renderPdfPage(pdfId, pageIndex, rotation, 1800);
        if (cancelled || !hostRef.current) return;
        const host = hostRef.current;
        const needsSwap = aspect > 1 && host.clientHeight > host.clientWidth;
        host.innerHTML = '';
        const el = document.createElement('img');
        el.src = canvas.toDataURL('image/jpeg', 0.92);
        el.style.cssText = 'width:100%;height:100%;object-fit:contain;display:block;background:#fff;' + (needsSwap ? 'transform:rotate(90deg);' : '');
        host.appendChild(el);
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Error al abrir el PDF');
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [pdfId, pageIndex, rotation]);

  return (
    <div
      ref={hostRef}
      style={{ position: 'absolute', inset: 0, opacity, pointerEvents: 'none', transition: 'opacity 200ms' }}
    >
      {error && (
        <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#8e8e93', fontSize: 13, textAlign: 'center' }}>
          {error}
        </div>
      )}
    </div>
  );
}
