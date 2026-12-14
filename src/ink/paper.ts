import type { PaperColor, PaperStyle } from '../types';

export const PAGE_W = 1240; // Goodnotes-like A4-ish logical page (portrait)
export const PAGE_H = 1754;

export const BACKGROUNDS: Record<PaperColor, string> = {
  white: '#FFFFFF',
  ivory: '#FBF7EC',
  yellow: '#FFF8D6',
  green: '#EAF3E6',
  dark: '#1B1B1D',
};

export const PAPER_LABELS: Record<PaperStyle, string> = {
  blank: 'Liso',
  ruled: 'Rayado',
  narrow: 'Rayado estrecho',
  grid: 'Cuadrícula',
  dots: 'Puntos',
  graph: 'Milimétrico',
  music: 'Música',
  cornell: 'Cornell',
};

export function pageSize(orientation: 'portrait' | 'landscape') {
  return orientation === 'landscape' ? { w: PAGE_H, h: PAGE_W } : { w: PAGE_W, h: PAGE_H };
}

/** Draw the paper (rules, grid, dots...) on a canvas. Cheap enough to cache per page. */
export function drawPaper(
  ctx: CanvasRenderingContext2D,
  paper: PaperStyle,
  background: PaperColor,
  w: number,
  h: number,
) {
  const dark = background === 'dark';
  ctx.fillStyle = BACKGROUNDS[background];
  ctx.fillRect(0, 0, w, h);
  const line = dark ? 'rgba(255,255,255,0.14)' : 'rgba(28,60,110,0.16)';
  const strong = dark ? 'rgba(255,255,255,0.26)' : 'rgba(28,60,110,0.30)';
  const margin = dark ? 'rgba(255,120,120,0.35)' : 'rgba(220,80,80,0.25)';

  ctx.save();
  ctx.lineWidth = 1.2;
  ctx.strokeStyle = line;

  if (paper === 'ruled' || paper === 'narrow' || paper === 'cornell') {
    const gap = paper === 'narrow' ? 34 : 46;
    const top = paper === 'cornell' ? 300 : 120;
    ctx.beginPath();
    for (let y = top; y < h - 60; y += gap) {
      ctx.moveTo(70, y);
      ctx.lineTo(w - 70, y);
    }
    ctx.stroke();
    ctx.strokeStyle = margin;
    ctx.beginPath();
    ctx.moveTo(118, 60);
    ctx.lineTo(118, h - 60);
    ctx.stroke();
    if (paper === 'cornell') {
      ctx.strokeStyle = strong;
      ctx.beginPath();
      ctx.moveTo(70, top - 18);
      ctx.lineTo(w - 70, top - 18);
      ctx.moveTo(w * 0.38, top);
      ctx.lineTo(w * 0.38, h - 60);
      ctx.stroke();
    }
  } else if (paper === 'grid' || paper === 'graph') {
    const gap = paper === 'graph' ? 24 : 46;
    ctx.beginPath();
    for (let x = 70; x < w - 60; x += gap) {
      ctx.moveTo(x, 60);
      ctx.lineTo(x, h - 60);
    }
    for (let y = 60; y < h - 60; y += gap) {
      ctx.moveTo(70, y);
      ctx.lineTo(w - 70, y);
    }
    ctx.stroke();
    if (paper === 'graph') {
      ctx.strokeStyle = strong;
      ctx.beginPath();
      for (let x = 70; x < w - 60; x += gap * 5) {
        ctx.moveTo(x, 60);
        ctx.lineTo(x, h - 60);
      }
      for (let y = 60; y < h - 60; y += gap * 5) {
        ctx.moveTo(70, y);
        ctx.lineTo(w - 70, y);
      }
      ctx.stroke();
    }
  } else if (paper === 'dots') {
    const gap = 40;
    ctx.fillStyle = dark ? 'rgba(255,255,255,0.22)' : 'rgba(60,60,67,0.22)';
    for (let x = 70; x < w - 60; x += gap) {
      for (let y = 70; y < h - 60; y += gap) {
        ctx.beginPath();
        ctx.arc(x, y, 1.4, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else if (paper === 'music') {
    ctx.beginPath();
    let stave = 0;
    for (let y = 140; y < h - 120; y += 216) {
      for (let i = 0; i < 5; i++) {
        ctx.moveTo(80, y + i * 22);
        ctx.lineTo(w - 80, y + i * 22);
      }
      stave++;
    }
    ctx.stroke();
  }
  ctx.restore();
}

/** Thumbnail of a page: paper + ink strokes, reusable across the library UI. */
export function renderPageThumbnail(
  canvas: HTMLCanvasElement,
  paper: PaperStyle,
  background: PaperColor,
  strokes: { points: { x: number; y: number }[]; color: string; width: number; opacity: number; tool: string }[],
  maxWidth: number = 640,
) {
  const { w, h } = pageSize('portrait');
  const scale = maxWidth / w;
  canvas.width = Math.round(w * scale);
  canvas.height = Math.round(h * scale);
  const ctx = canvas.getContext('2d')!;
  ctx.scale(scale, scale);
  drawPaper(ctx, paper, background, w, h);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const s of strokes) {
    if (!s.points.length) continue;
    ctx.save();
    ctx.globalAlpha = s.opacity;
    ctx.strokeStyle = s.color;
    ctx.lineWidth = s.width;
    if (s.tool !== 'pen') ctx.globalCompositeOperation = 'multiply';
    ctx.beginPath();
    const p = s.points;
    ctx.moveTo(p[0].x, p[0].y);
    if (p.length === 1) ctx.lineTo(p[0].x + 0.1, p[0].y);
    for (let i = 1; i < p.length - 1; i++) {
      const mid = { x: (p[i].x + p[i + 1].x) / 2, y: (p[i].y + p[i + 1].y) / 2 };
      ctx.quadraticCurveTo(p[i].x, p[i].y, mid.x, mid.y);
    }
    if (p.length > 1) ctx.lineTo(p[p.length - 1].x, p[p.length - 1].y);
    ctx.stroke();
    ctx.restore();
  }
}
