import { useId } from 'react';
import type { ImageItem, InkStroke, Page, Point, StickerItem, TextItem } from '../types';

const PAGE_W = 1240;
const PAGE_H = 1754;

const PAPER_FILL: Record<string, string> = {
  white: '#FFFDF8',
  ivory: '#F8F1E2',
  yellow: '#FBF0C8',
  green: '#E7EFE2',
  dark: '#211C16',
};

const INK_FALLBACK = '#241C14';

function safeColor(value: unknown, fallback = INK_FALLBACK): string {
  if (typeof value !== 'string') return fallback;
  const clean = value.trim();
  if (/^#([0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(clean)) return clean;
  if (/^rgba?\(\s*[\d.\s,%]+\)$/i.test(clean)) return clean;
  if (/^[a-z]{3,20}$/i.test(clean)) return clean;
  return fallback;
}

function num(value: unknown, fallback = 0): number {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function strokePath(points: Point[]): string {
  if (points.length < 2) return '';
  const first = points[0];
  let d = `M ${first.x.toFixed(1)} ${first.y.toFixed(1)}`;
  for (let i = 1; i < points.length - 1; i++) {
    const current = points[i];
    const next = points[i + 1];
    const midX = (current.x + next.x) / 2;
    const midY = (current.y + next.y) / 2;
    d += ` Q ${current.x.toFixed(1)} ${current.y.toFixed(1)} ${midX.toFixed(1)} ${midY.toFixed(1)}`;
  }
  const last = points[points.length - 1];
  d += ` L ${last.x.toFixed(1)} ${last.y.toFixed(1)}`;
  return d;
}

function wrapWords(text: string, maxChars: number): string[] {
  const limit = Math.max(8, maxChars);
  const lines: string[] = [];
  for (const paragraph of text.replace(/\r\n?/g, '\n').split('\n')) {
    if (!paragraph.trim()) {
      lines.push('');
      continue;
    }
    let line = '';
    for (const rawWord of paragraph.split(/\s+/)) {
      let word = rawWord;
      while (word.length > limit) {
        if (line) {
          lines.push(line);
          line = '';
        }
        lines.push(word.slice(0, limit));
        word = word.slice(limit);
      }
      const candidate = line ? `${line} ${word}` : word;
      if (line && candidate.length > limit) {
        lines.push(line);
        line = word;
      } else {
        line = candidate;
      }
    }
    if (line) lines.push(line);
  }
  while (lines.length > 1 && lines[lines.length - 1] === '') lines.pop();
  return lines.length ? lines : [''];
}

function fontFor(font: string | undefined): { family: string; factor: number } {
  switch (font) {
    case 'hand':
      return { family: 'Caveat, cursive', factor: 0.4 };
    case 'serif':
      return { family: 'Georgia, Times New Roman, serif', factor: 0.52 };
    case 'mono':
      return { family: 'ui-monospace, SFMono-Regular, Menlo, monospace', factor: 0.6 };
    default:
      return { family: 'Quicksand, sans-serif', factor: 0.54 };
  }
}

function PaperBackdrop({ page, width, height, uid }: { page: Page; width: number; height: number; uid: string }) {
  const style = page.paper ?? 'ruled';
  const background = page.background ?? 'white';
  const dark = background === 'dark';
  const line = dark ? 'rgba(238, 226, 208, 0.16)' : 'rgba(72, 108, 156, 0.17)';
  const marginLine = dark ? 'rgba(244, 180, 108, 0.28)' : 'rgba(190, 96, 66, 0.28)';

  if (style === 'blank') return null;

  if (style === 'dots') {
    return (
      <g aria-hidden="true">
        <defs>
          <pattern id={`${uid}-dots`} width="46" height="46" patternUnits="userSpaceOnUse">
            <circle cx="23" cy="23" r="2.4" fill={dark ? 'rgba(238,226,208,0.28)' : 'rgba(72,74,86,0.32)'} />
          </pattern>
        </defs>
        <rect x="0" y="0" width={width} height={height} fill={`url(#${uid}-dots)`} />
      </g>
    );
  }

  if (style === 'grid' || style === 'graph') {
    const step = style === 'graph' ? 31 : 62;
    return (
      <g aria-hidden="true" stroke={line} strokeWidth={style === 'graph' ? 1 : 1.3}>
        {Array.from({ length: Math.ceil(width / step) }, (_, i) => (
          <line key={`v${i}`} x1={(i + 1) * step} y1={0} x2={(i + 1) * step} y2={height} />
        ))}
        {Array.from({ length: Math.ceil(height / step) }, (_, i) => (
          <line key={`h${i}`} x1={0} y1={(i + 1) * step} x2={width} y2={(i + 1) * step} />
        ))}
      </g>
    );
  }

  if (style === 'music') {
    const staffLines = [220, 252, 284, 316, 348];
    const groups = Math.floor((height - 120) / 132);
    return (
      <g aria-hidden="true" stroke={line} strokeWidth="1.4">
        {Array.from({ length: groups }, (_, group) =>
          staffLines.map((y, index) => (
            <line key={`${group}-${index}`} x1={130} y1={y + group * 132} x2={width - 130} y2={y + group * 132} />
          )),
        )}
      </g>
    );
  }

  const spacing = style === 'narrow' ? 46 : 62;
  const startY = style === 'cornell' ? 250 : 170;
  const lines: number[] = [];
  for (let y = startY; y <= height - 90; y += spacing) lines.push(y);

  return (
    <g aria-hidden="true">
      {lines.map((y) => (
        <line key={y} x1={130} y1={y} x2={width - 130} y2={y} stroke={line} strokeWidth="1.5" />
      ))}
      {style === 'cornell' && (
        <>
          <line x1={130} y1={250} x2={width - 130} y2={250} stroke={marginLine} strokeWidth="2.5" />
          <line x1={382} y1={250} x2={382} y2={height - 90} stroke={marginLine} strokeWidth="2.5" />
        </>
      )}
    </g>
  );
}

function PdfPlaceholder({ page, width, height, pdfName }: { page: Page; width: number; height: number; pdfName?: string }) {
  const cx = width / 2;
  const cy = height / 2;
  const label = pdfName?.trim() || 'Documento PDF';
  const pageNumber = num(page.pdfPage, 0) + 1;
  return (
    <g aria-hidden="true">
      <rect x="0" y="0" width={width} height={height} fill="#FFFDF8" />
      <rect x="150" y="170" width={width - 300} height={height - 340} rx="18" fill="#F4EEE2" stroke="rgba(92,74,52,0.18)" strokeWidth="2" />
      <g transform={`translate(${cx - 74} ${cy - 190})`}>
        <path d="M0 0 H100 L148 48 V196 H0 Z" fill="#FFFDF8" stroke="#C2700F" strokeWidth="5" strokeLinejoin="round" />
        <path d="M100 0 V48 H148" fill="none" stroke="#C2700F" strokeWidth="5" strokeLinejoin="round" />
        <rect x="26" y="78" width="78" height="8" rx="4" fill="#E8D5B7" />
        <rect x="26" y="100" width="96" height="8" rx="4" fill="#E8D5B7" />
        <rect x="26" y="122" width="64" height="8" rx="4" fill="#E8D5B7" />
        <text x="58" y="172" textAnchor="middle" fontFamily="Quicksand, sans-serif" fontSize="26" fontWeight="700" fill="#9A4A08">
          PDF
        </text>
      </g>
      <text x={cx} y={cy + 92} textAnchor="middle" fontFamily="Quicksand, sans-serif" fontSize="38" fontWeight="700" fill="#3D3227">
        {label.length > 34 ? `${label.slice(0, 33)}…` : label}
      </text>
      <text x={cx} y={cy + 146} textAnchor="middle" fontFamily="Quicksand, sans-serif" fontSize="28" fontWeight="600" fill="#8A7760">
        Página {pageNumber}
      </text>
    </g>
  );
}

export interface PagePreviewProps {
  page: Page;
  pdfName?: string;
  className?: string;
  showHint?: boolean;
  hiddenLabel?: boolean;
}

export function PagePreview({ page, pdfName, className = '', showHint = false, hiddenLabel = false }: PagePreviewProps) {
  const rawId = useId();
  const uid = rawId.replace(/[^a-zA-Z0-9_-]/g, '');
  const landscape = page.orientation === 'landscape';
  const width = landscape ? PAGE_H : PAGE_W;
  const height = landscape ? PAGE_W : PAGE_H;
  const background = page.background ?? 'white';
  const fill = PAPER_FILL[background] ?? PAPER_FILL.white;
  const dark = background === 'dark';

  const strokes: InkStroke[] = Array.isArray(page.strokes) ? page.strokes : [];
  const texts: TextItem[] = Array.isArray(page.texts) ? page.texts : [];
  const images: ImageItem[] = Array.isArray(page.images) ? page.images : [];
  const stickers: StickerItem[] = Array.isArray(page.stickers) ? page.stickers : [];
  const hasVisibleText = texts.some((item) => (item.text ?? '').trim().length > 0);
  const isEmpty =
    strokes.length === 0 && !hasVisibleText && images.length === 0 && stickers.length === 0 && page.kind !== 'pdf';
  const clipId = `clip-${uid}`;

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className={`page-preview ${className}`}
      role={hiddenLabel ? undefined : 'img'}
      aria-hidden={hiddenLabel ? true : undefined}
      aria-label={hiddenLabel ? undefined : 'Vista previa de la página'}
    >
      <defs>
        <clipPath id={clipId}>
          <rect x="0" y="0" width={width} height={height} />
        </clipPath>
      </defs>
      <rect x="0" y="0" width={width} height={height} fill={fill} />
      <g clipPath={`url(#${clipId})`}>
        {page.kind === 'pdf' ? (
          <>
            <PdfPlaceholder page={page} width={width} height={height} pdfName={pdfName} />
          </>
        ) : (
          <PaperBackdrop page={page} width={width} height={height} uid={uid} />
        )}

        {images.map((item) => {
          const src = typeof item.src === 'string' ? item.src : '';
          if (!/^data:image\//i.test(src)) return null;
          const x = num(item.x);
          const y = num(item.y);
          const w = num(item.width, 1);
          const h = num(item.height, 1);
          if (w <= 0 || h <= 0) return null;
          return (
            <image
              key={item.id}
              href={src}
              x={x}
              y={y}
              width={w}
              height={h}
              preserveAspectRatio="xMidYMid slice"
            />
          );
        })}

        {strokes.map((stroke) => {
          const points = Array.isArray(stroke.points) ? stroke.points : [];
          if (!points.length) return null;
          const color = safeColor(stroke.color);
          const widthStroke = Math.max(0.8, num(stroke.width, 4));
          const isHighlighter = stroke.tool === 'highlighter';
          const opacity = isHighlighter
            ? Math.min(1, Math.max(0.12, num(stroke.opacity, 0.38)))
            : Math.min(1, Math.max(0.05, num(stroke.opacity, 1)));
          const dash =
            stroke.lineStyle === 'dashed'
              ? `${widthStroke * 3.2} ${widthStroke * 2.4}`
              : stroke.lineStyle === 'dotted'
                ? `${widthStroke * 0.4} ${widthStroke * 2.4}`
                : undefined;
          if (points.length === 1) {
            return (
              <circle
                key={stroke.id}
                cx={num(points[0].x)}
                cy={num(points[0].y)}
                r={widthStroke / 2}
                fill={color}
                opacity={opacity}
              />
            );
          }
          const d = strokePath(points.map((p) => ({ x: num(p.x), y: num(p.y) })));
          return (
            <path
              key={stroke.id}
              d={d}
              fill="none"
              stroke={color}
              strokeWidth={widthStroke}
              strokeOpacity={opacity}
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeDasharray={dash}
            />
          );
        })}

        {texts.map((item) => {
          const content = typeof item.text === 'string' ? item.text : '';
          if (!content.trim()) return null;
          const fontSize = Math.max(8, num(item.fontSize, 42));
          const x = num(item.x, 130);
          const y = num(item.y, 170);
          const boxWidth = Math.max(40, num(item.width, width - x * 2));
          const { family, factor } = fontFor(item.font);
          const lines = wrapWords(content, Math.floor(boxWidth / (fontSize * factor)));
          const lineHeight = fontSize * 1.36;
          return (
            <text
              key={item.id}
              x={x}
              y={y + fontSize}
              fontFamily={family}
              fontSize={fontSize}
              fontWeight={item.bold ? 700 : 500}
              fontStyle={item.italic ? 'italic' : 'normal'}
              fill={safeColor(item.color, dark ? '#F4ECDD' : INK_FALLBACK)}
            >
              {lines.map((line, index) => (
                <tspan key={index} x={x} dy={index === 0 ? 0 : lineHeight}>
                  {line || '\u00a0'}
                </tspan>
              ))}
            </text>
          );
        })}

        {stickers.map((item) => (
          <text
            key={item.id}
            x={num(item.x)}
            y={num(item.y)}
            fontSize={Math.max(10, num(item.size, 64))}
            dominantBaseline="hanging"
          >
            {item.emoji}
          </text>
        ))}

        {showHint && isEmpty && (
          <text
            x={width / 2}
            y={height / 2 - 12}
            textAnchor="middle"
            fontFamily="Caveat, cursive"
            fontSize="78"
            fontWeight="600"
            fill={dark ? 'rgba(244,236,221,0.46)' : 'rgba(120,102,82,0.52)'}
          >
            Empieza a escribir…
          </text>
        )}
      </g>
    </svg>
  );
}
