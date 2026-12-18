/**
 * InkEngine — high-performance drawing layer.
 *
 * Three stacked canvases (managed by <InkPage>): the paper (cached), the tile
 * layer with committed ink, and a live layer that receives every pointer sample
 * synchronously. Committed ink lives in spatial tiles (512px) so scroll
 * never triggers a full repaint. Coordinates are always in page space.
 */
import type { ImageItem, InkStroke, Page, PenStyle, Point, StickerItem, StrokeLineStyle, TextItem } from '../types';
import { drawStroke, pointInRect, strokeBounds, strokeHitsPoint, traceSmooth, type Rect } from './geometry';
import { drawPaper, pageSize } from './paper';
import { penWidthFactor, stabilizePoint } from './pen';
import { polygonSelect } from './selection';
import { recognizeShape } from './shapes';
import { rulerAxes, rulerContains, rulerEdgePoint, rulerNearestEdge, type RulerEdge, type RulerGuide } from './ruler';

export interface Transform {
  scale: number;
  offsetX: number;
  offsetY: number;
  /** Device pixel ratio chosen by the page (lower when zoomed, to cap canvas memory). */
  dpr?: number;
}

export type ToolState = {
  tool: 'pen' | 'highlighter' | 'tape' | 'eraser' | 'select' | 'text' | 'lasso' | 'image' | 'laser';
  color: string;
  width: number;
  eraserMode: 'stroke' | 'pixel';
  /** Snap hand-drawn lines, polygons, circles, ellipses, stars and hearts into clean shapes (default on). */
  recognizeShapes?: boolean;
  penStyle?: PenStyle;
  /** 0..1 pressure sensitivity. */
  pressureSensitivity?: number;
  /** 0..1 hand-jitter smoothing. */
  stabilization?: number;
  lineStyle?: StrokeLineStyle;
};

export interface PagePatch {
  addStrokes?: InkStroke[];
  removeStrokeIds?: string[];
  strokes?: InkStroke[];
}

const TILE = 512;

export class InkEngine {
  page: Page;
  tool: ToolState;
  transform: Transform = { scale: 1, offsetX: 0, offsetY: 0 };
  paperCanvas: HTMLCanvasElement;
  inkCanvas: HTMLCanvasElement;
  liveCanvas: HTMLCanvasElement;
  private paperCtx: CanvasRenderingContext2D;
  private inkCtx: CanvasRenderingContext2D;
  private liveCtx: CanvasRenderingContext2D;

  private tiles = new Map<string, { canvas: HTMLCanvasElement; sig: string }>();
  private imageCache = new Map<string, HTMLImageElement>();
  private paperDirty = true;

  private drawing: {
    tool: ToolState['tool'];
    points: Point[];
    pressures: number[];
    guide?: boolean;
    edge?: RulerEdge;
    raw?: Point;
  } | null = null;
  private rulerGuide: RulerGuide | null = null;
  private selectionStart: Point | null = null;
  private selectionRect: Rect | null = null;
  selectedStrokeIds: string[] = [];
  private eraserPoint: Point | null = null;
  private lassoPoints: Point[] = [];
  private liveDrawn = 0;
  private laserTrail: { x: number; y: number; t: number }[] = [];
  private laserRaf = 0;

  onCommit?: (patch: PagePatch) => void;
  onSelection?: (rect: Rect | null, ids: string[]) => void;
  onEraseHint?: () => void;
  onRequestText?: (x: number, y: number) => void;
  onTapText?: (id: string | null) => void;

  constructor(paper: HTMLCanvasElement, ink: HTMLCanvasElement, live: HTMLCanvasElement, page: Page, tool: ToolState) {
    this.paperCanvas = paper;
    this.inkCanvas = ink;
    this.liveCanvas = live;
    this.paperCtx = paper.getContext('2d')!;
    this.inkCtx = ink.getContext('2d')!;
    this.liveCtx = live.getContext('2d')!;
    this.page = page;
    this.tool = tool;
    for (const img of page.images) this.prefetch(img);
  }

  // -------------------------------------------------------------------------
  // Rendering
  // -------------------------------------------------------------------------

  setPage(page: Page, patch: 'full' | 'objects' | 'none' = 'objects') {
    const prev = this.page;
    const paperChanged =
      page.paper !== prev.paper ||
      page.background !== prev.background ||
      page.orientation !== prev.orientation ||
      page.kind !== prev.kind;
    const strokesChanged = page.strokes !== prev.strokes;
    const objectsChanged = page.texts !== prev.texts || page.images !== prev.images || page.stickers !== prev.stickers;
    // Our own commit already painted the stroke; the parent page carries the same ink.
    // Reference equality also catches undo/redo, which keeps the count but changes points.
    const strokesEquivalent =
      strokesChanged &&
      page.strokes.length === prev.strokes.length &&
      page.strokes.every((s, i) => s === prev.strokes[i]);
    this.page = page;
    if (patch === 'none') return;
    if (patch === 'full' || paperChanged) this.paperDirty = true;
    if (strokesChanged && !strokesEquivalent) {
      // Undo, redo or a sync update: the old selection no longer matches the ink.
      this.selectionRect = null;
      this.selectedStrokeIds = [];
      this.onSelection?.(null, []);
      this.rebuildTiles();
      if (paperChanged) this.repaint();
      return;
    }
    if (paperChanged) {
      this.repaint();
      return;
    }
    if (objectsChanged) this.repaintInk();
  }

  setTool(tool: ToolState) {
    const toolChanged = this.tool.tool !== tool.tool;
    if (toolChanged) this.clearLaser();
    this.tool = tool;
    if (this.drawing && this.drawing.tool !== tool.tool) this.cancel();
    // Lasso and select share the same selection, so you can pick one and move
    // it with the other. Any other tool clears it and tells the toolbar.
    if (toolChanged && tool.tool !== 'lasso' && tool.tool !== 'select') this.clearSelection();
    this.repaint();
    this.redrawLive();
  }

  setTransform(t: Transform) {
    this.transform = t;
  }

  private pixelRatio() {
    return this.transform.dpr ?? Math.min(window.devicePixelRatio || 1, 3);
  }

  /** Project onto the ruler edge and move the stroke just outside it, like a real stencil. */
  private rulerSnapPoint(guide: RulerGuide, x: number, y: number, edge: RulerEdge): Point {
    const p = rulerEdgePoint(guide, { x, y }, edge);
    const { nx, ny } = rulerAxes(guide);
    const offset = (this.tool.penStyle === 'brush' ? 0.65 : 0.5) * this.tool.width + 7;
    const side = edge === 'top' ? 1 : -1;
    return { x: p.x + nx * offset * side, y: p.y + ny * offset * side };
  }

  /** Visible ruler used to snap strokes drawn on top of it to a straight line. */
  setRulerGuide(guide: RulerGuide | null) {
    if (guide === this.rulerGuide) return;
    this.rulerGuide = guide;
    if (!this.drawing?.guide) return;
    if (!guide) this.drawing = null;
    this.redrawLive();
  }

  /** Full repaint of the visible area (paper + tiles + objects). */
  repaint() {
    const { w, h } = pageSize(this.page.orientation);
    const dpr = this.pixelRatio();
    const { scale } = this.transform;
    const needW = Math.round(w * scale * dpr);
    const needH = Math.round(h * scale * dpr);

    // Paper layer: keep it cached between repaints. Clearing it without a redraw
    // erased the rules and grid whenever the tool or viewport changed.
    if (this.paperCanvas.width !== needW || this.paperCanvas.height !== needH) {
      this.paperCanvas.width = needW;
      this.paperCanvas.height = needH;
      this.paperDirty = true;
    }
    if (this.paperDirty) {
      this.paperCtx.setTransform(1, 0, 0, 1, 0, 0);
      this.paperCtx.clearRect(0, 0, this.paperCanvas.width, this.paperCanvas.height);
      // PDF pages draw their own background in <PdfBackground>; keep this canvas clear.
      if (this.page.kind !== 'pdf') {
        const off = document.createElement('canvas');
        off.width = 1240;
        off.height = this.page.orientation === 'landscape' ? 1240 : 1754;
        drawPaper(off.getContext('2d')!, this.page.paper, this.page.background, off.width, off.height);
        const ctx = this.paperCtx;
        ctx.setTransform(dpr * scale, 0, 0, dpr * scale, 0, 0);
        ctx.drawImage(off, 0, 0, off.width, off.height, 0, 0, w, h);
      }
      this.paperDirty = false;
    }

    // Ink layer: always cleared and repainted from the tiles and objects.
    if (this.inkCanvas.width !== needW || this.inkCanvas.height !== needH) {
      this.inkCanvas.width = needW;
      this.inkCanvas.height = needH;
    }
    const ctx = this.inkCtx;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, this.inkCanvas.width, this.inkCanvas.height);
    ctx.setTransform(dpr * scale, 0, 0, dpr * scale, 0, 0);
    this.paintTiles(ctx);
    this.paintObjects(ctx);
  }

  /** Light repaint of committed content after an edit (tiles are already up to date). */
  private repaintInk() {
    const ctx = this.inkCtx;
    const dpr = this.pixelRatio();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, this.inkCanvas.width, this.inkCanvas.height);
    ctx.setTransform(dpr * this.transform.scale, 0, 0, dpr * this.transform.scale, 0, 0);
    this.paintTiles(ctx);
    this.paintObjects(ctx);
  }

  private rebuildTiles() {
    this.tiles.clear();
    this.repaintInk();
  }

  private tileKey(tx: number, ty: number) {
    return `${tx}:${ty}`;
  }

  private groupStrokes() {
    const map = new Map<string, InkStroke[]>();
    for (const s of this.page.strokes) {
      const b = strokeBounds(s);
      const x0 = Math.max(0, Math.floor(b.x / TILE));
      const y0 = Math.max(0, Math.floor(b.y / TILE));
      const x1 = Math.floor((b.x + b.w) / TILE);
      const y1 = Math.floor((b.y + b.h) / TILE);
      for (let tx = x0; tx <= x1; tx++) {
        for (let ty = y0; ty <= y1; ty++) {
          const key = this.tileKey(tx, ty);
          const list = map.get(key);
          if (list) list.push(s);
          else map.set(key, [s]);
        }
      }
    }
    return map;
  }

  private tileSig(list: InkStroke[]) {
    return list
      .map((s) => {
        const last = s.points[s.points.length - 1];
        return `${s.id}:${s.points.length}:${last?.x ?? 0}:${last?.y ?? 0}`;
      })
      .join('|');
  }

  /** Add one fresh stroke to the tiles it touches, instead of rebuilding every tile. */
  private addStrokeToTiles(stroke: InkStroke) {
    const b = strokeBounds(stroke);
    const x0 = Math.max(0, Math.floor(b.x / TILE));
    const y0 = Math.max(0, Math.floor(b.y / TILE));
    const x1 = Math.floor((b.x + b.w) / TILE);
    const y1 = Math.floor((b.y + b.h) / TILE);
    for (let tx = x0; tx <= x1; tx++) {
      for (let ty = y0; ty <= y1; ty++) {
        const key = this.tileKey(tx, ty);
        let tile = this.tiles.get(key);
        if (!tile) {
          const canvas = document.createElement('canvas');
          canvas.width = TILE;
          canvas.height = TILE;
          const tctx = canvas.getContext('2d')!;
          tctx.translate(-tx * TILE, -ty * TILE);
          for (const s of this.page.strokes) {
            const sb = strokeBounds(s);
            if (sb.x < (tx + 1) * TILE && sb.x + sb.w > tx * TILE && sb.y < (ty + 1) * TILE && sb.y + sb.h > ty * TILE) {
              drawStroke(tctx, s, 1);
            }
          }
          tile = { canvas, sig: '' };
          this.tiles.set(key, tile);
        } else {
          // Tile contexts keep a persistent translate(-tx*TILE, -ty*TILE); adding it again would draw off-tile.
          const tctx = tile.canvas.getContext('2d')!;
          drawStroke(tctx, stroke, 1);
        }
        const list = this.page.strokes.filter((s) => {
          const sb = strokeBounds(s);
          return sb.x < (tx + 1) * TILE && sb.x + sb.w > tx * TILE && sb.y < (ty + 1) * TILE && sb.y + sb.h > ty * TILE;
        });
        tile.sig = this.tileSig(list);
      }
    }
    this.repaintInk();
  }

  private paintTiles(ctx: CanvasRenderingContext2D) {
    const grouped = this.groupStrokes();
    for (const [key, list] of grouped) {
      const sig = this.tileSig(list);
      let tile = this.tiles.get(key);
      if (!tile || tile.sig !== sig) {
        const canvas = tile?.canvas ?? document.createElement('canvas');
        canvas.width = TILE;
        canvas.height = TILE;
        const tctx = canvas.getContext('2d')!;
        const [tx, ty] = key.split(':').map(Number);
        tctx.translate(-tx * TILE, -ty * TILE);
        for (const s of list) drawStroke(tctx, s, 1);
        tile = { canvas, sig };
        this.tiles.set(key, tile);
      }
      const [tx, ty] = key.split(':').map(Number);
      ctx.drawImage(tile.canvas, tx * TILE, ty * TILE);
    }
  }

  private paintObjects(ctx: CanvasRenderingContext2D) {
    for (const img of this.page.images) {
      const el = this.imageCache.get(img.id);
      if (el && el.complete) ctx.drawImage(el, img.x, img.y, img.width, img.height);
      else this.prefetch(img);
    }
    for (const txt of this.page.texts) this.drawText(ctx, txt);
    for (const st of this.page.stickers) {
      ctx.font = `${st.size}px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", serif`;
      ctx.textBaseline = 'top';
      ctx.fillText(st.emoji, st.x, st.y);
    }
    if (this.selectionRect) {
      const r = this.selectionRect;
      ctx.save();
      ctx.strokeStyle = '#007AFF';
      ctx.fillStyle = 'rgba(0,122,255,0.06)';
      ctx.lineWidth = 2 / this.transform.scale;
      ctx.setLineDash([8 / this.transform.scale, 6 / this.transform.scale]);
      ctx.fillRect(r.x, r.y, r.w, r.h);
      ctx.strokeRect(r.x, r.y, r.w, r.h);
      ctx.restore();
    }
  }

  private prefetch(img: ImageItem) {
    if (this.imageCache.has(img.id)) return;
    const el = new Image();
    el.onload = () => this.repaintInk();
    el.src = img.src;
    this.imageCache.set(img.id, el);
  }

  drawText(ctx: CanvasRenderingContext2D, txt: TextItem) {
    const font =
      txt.font === 'hand'
        ? `"Caveat", "Bradley Hand", "Segoe Print", cursive`
        : txt.font === 'serif'
          ? `"New York", Georgia, "Times New Roman", serif`
          : txt.font === 'mono'
            ? `"SF Mono", Menlo, Consolas, monospace`
            : `-apple-system, "SF Pro Text", "Segoe UI", Roboto, sans-serif`;
    ctx.save();
    const weight = txt.bold ? '700 ' : txt.font === 'hand' ? '600 ' : '400 ';
    ctx.font = `${txt.italic ? 'italic ' : ''}${weight}${txt.fontSize}px ${font}`;
    ctx.fillStyle = txt.color;
    ctx.textBaseline = 'top';
    ctx.textAlign = 'left';
    let y = txt.y;
    const lineHeight = txt.fontSize * 1.32;
    for (const paragraph of txt.text.split('\n')) {
      for (const line of wrapText(ctx, paragraph, txt.width)) {
        ctx.fillText(line, txt.x, y);
        y += lineHeight;
      }
    }
    ctx.restore();
  }

  // -------------------------------------------------------------------------
  // Pointer interaction
  // -------------------------------------------------------------------------

  pointerDown(x: number, y: number, pressure: number | undefined, kind: 'pen' | 'touch' | 'mouse') {
    const tool = this.tool.tool;
    const p = pressure && pressure > 0 && pressure < 1 ? pressure : kind === 'pen' ? 0.6 : 0.5;

    if (tool === 'select') {
      this.selectionStart = { x, y };
      this.selectionRect = { x, y, w: 0, h: 0 };
      this.selectedStrokeIds = [];
      return;
    }
    if (tool === 'text') {
      const hit = this.hitText(x, y);
      this.onTapText?.(hit?.id ?? null);
      if (!hit) this.onRequestText?.(x, y);
      return;
    }
    if (tool === 'eraser') {
      this.eraserPoint = { x, y };
      this.eraseAt(x, y);
      return;
    }
    if (tool === 'laser') {
      this.laserTrail = [{ x, y, t: performance.now() }];
      this.redrawLive();
      this.ensureLaserLoop();
      return;
    }
    if (tool === 'lasso') {
      this.lassoPoints = [{ x, y }];
      this.drawing = { tool, points: this.lassoPoints, pressures: [] };
      this.redrawLive();
      this.liveDrawn = 0;
      return;
    }
    if (tool === 'image') return;
    const guide = this.rulerGuide;
    if (guide && (tool === 'pen' || tool === 'highlighter' || tool === 'tape') && rulerContains(guide, { x, y }, 18)) {
      const edge = rulerNearestEdge(guide, { x, y });
      const start = this.rulerSnapPoint(guide, x, y, edge);
      this.drawing = { tool, points: [start, start], pressures: [p], guide: true, edge };
      this.redrawLive();
      return;
    }
    this.drawing = { tool, points: [{ x, y, p }], pressures: [p], raw: { x, y, p } };
    this.redrawLive();
    this.liveDrawn = 1;
  }

  pointerMove(x: number, y: number, pressure: number | undefined, kind: 'pen' | 'touch' | 'mouse') {
    const tool = this.tool.tool;
    if (tool === 'select') {
      if (!this.selectionStart) return;
      this.selectionRect = normRect(this.selectionStart.x, this.selectionStart.y, x, y);
      const r = this.selectionRect;
      this.selectedStrokeIds = this.page.strokes
        .filter((s) => {
          const b = strokeBounds(s);
          return b.x >= r.x - 4 && b.y >= r.y - 4 && b.x + b.w <= r.x + r.w + 4 && b.y + b.h <= r.y + r.h + 4;
        })
        .map((s) => s.id);
      this.repaintInk();
      this.onSelection?.(r, this.selectedStrokeIds);
      return;
    }
    if (tool === 'eraser') {
      if (!this.eraserPoint) return;
      const from = this.eraserPoint;
      this.eraserPoint = { x, y };
      this.eraseSegment(from.x, from.y, x, y);
      return;
    }
    if (tool === 'laser') {
      const last = this.laserTrail[this.laserTrail.length - 1];
      if (!last || Math.hypot(x - last.x, y - last.y) > 1.5) {
        this.laserTrail.push({ x, y, t: performance.now() });
        this.redrawLive();
      }
      return;
    }
    if (!this.drawing) return;
    if (this.drawing.tool === 'lasso') {
      if (Math.hypot(x - this.lassoPoints[this.lassoPoints.length - 1].x, y - this.lassoPoints[this.lassoPoints.length - 1].y) < 2) return;
      this.lassoPoints.push({ x, y });
      this.redrawLive();
      return;
    }
    if (this.drawing.guide) {
      const guide = this.rulerGuide;
      if (!guide) return;
      this.drawing.points[1] = this.rulerSnapPoint(guide, x, y, this.drawing.edge ?? 'top');
      this.redrawLive();
      return;
    }
    const pts = this.drawing.points;
    const last = pts[pts.length - 1];
    const p = pressure && pressure > 0 && pressure < 1 ? pressure : last?.p ?? 0.6;
    this.drawing.raw = { x, y, p };
    let nx = x;
    let ny = y;
    if (this.drawing.tool === 'pen' && last && (this.tool.stabilization ?? 0) > 0) {
      const smoothed = stabilizePoint(last, { x, y }, this.tool.stabilization ?? 0);
      nx = smoothed.x;
      ny = smoothed.y;
    }
    if (last && Math.hypot(nx - last.x, ny - last.y) < 0.9) return;
    pts.push({ x: nx, y: ny, p });
    this.drawing.pressures.push(p);
    const style = this.tool.penStyle ?? 'fountain';
    if (this.drawing.tool === 'pen' && (style === 'brush' || (this.tool.lineStyle ?? 'solid') !== 'solid')) {
      this.redrawLive();
    } else {
      this.drawLiveTail();
    }
  }

  pointerUp() {
    const tool = this.tool.tool;
    if (tool === 'select') {
      this.selectionStart = null;
      this.onSelection?.(this.selectionRect, this.selectedStrokeIds);
      return;
    }
    if (tool === 'laser') return;
    if (tool === 'eraser') {
      this.eraserPoint = null;
      this.redrawLive();
      return;
    }
    if (!this.drawing) return;
    if (this.drawing.tool === 'lasso') {
      const poly = this.lassoPoints.slice();
      this.drawing = null;
      this.lassoPoints = [];
      this.selectedStrokeIds = polygonSelect(poly, this.page.strokes);
      const ids = this.selectedStrokeIds;
      const strokes = this.page.strokes.filter((s) => ids.includes(s.id));
      const tight = strokes.reduce<Rect | null>((acc, s) => unionRect(acc, strokeBounds(s)), null);
      // Leave a visible, touch-friendly margin around the picked strokes.
      const pad = 14;
      const bounds = tight ? { x: tight.x - pad, y: tight.y - pad, w: tight.w + pad * 2, h: tight.h + pad * 2 } : null;
      this.selectionRect = bounds;
      this.repaintInk();
      this.onSelection?.(bounds, ids);
      this.redrawLive();
      return;
    }
    const { tool: drawingTool, points, pressures, guide, edge, raw } = this.drawing;
    this.drawing = null;
    this.redrawLive();
    if (drawingTool !== 'pen' && drawingTool !== 'highlighter' && drawingTool !== 'tape') return;
    if (guide) {
      const [a, b] = points;
      if (!a || !b || Math.hypot(b.x - a.x, b.y - a.y) < 2) return;
      points.splice(0, points.length, a, b);
    }
    if (drawingTool === 'pen' && !guide && !edge && (this.tool.stabilization ?? 0) > 0 && raw && points.length > 1) {
      const last = points[points.length - 1];
      if (Math.hypot(raw.x - last.x, raw.y - last.y) > 0.6) {
        points.push({ x: raw.x, y: raw.y, p: raw.p ?? 0.6 });
        pressures.push(raw.p ?? 0.6);
      }
    }
    if (points.length === 1 && drawingTool !== 'tape') {
      // A tap renders a dot — a tiny self-loop does that nicely.
      points.push({ x: points[0].x + 0.6, y: points[0].y + 0.6, p: points[0].p });
      pressures.push(pressures[0]);
    }
    const isMarker = drawingTool === 'highlighter' || drawingTool === 'tape';
    const penStyle = this.tool.penStyle ?? 'fountain';
    const pressureSensitivity = this.tool.pressureSensitivity ?? 1;
    const lineStyle = this.tool.lineStyle ?? 'solid';
    let strokePoints = points;
    let strokePressures: number[] | undefined =
      drawingTool === 'pen' && !guide && penStyle !== 'ballpoint' && pressureSensitivity > 0 && lineStyle === 'solid'
        ? pressures
        : undefined;
    if (drawingTool === 'pen' && !guide && this.tool.recognizeShapes !== false) {
      const snapped = recognizeShape(points);
      if (snapped) {
        strokePoints = snapped.points;
        strokePressures = undefined;
      }
    }
    const stroke: InkStroke = {
      id: crypto.randomUUID(),
      tool: drawingTool,
      color: this.tool.color,
      width: this.tool.width,
      opacity: isMarker ? (drawingTool === 'tape' ? 0.96 : 0.42) : 1,
      points: strokePoints,
      ...(drawingTool === 'pen' ? { penStyle, pressureSensitivity, lineStyle } : {}),
      ...(strokePressures ? { pressures: strokePressures } : {}),
    };
    this.page = { ...this.page, strokes: [...this.page.strokes, stroke] };
    this.addStrokeToTiles(stroke);
    this.onCommit?.({ addStrokes: [stroke], strokes: this.page.strokes });
  }

  cancel() {
    this.drawing = null;
    this.eraserPoint = null;
    this.lassoPoints = [];
    this.selectionRect = null;
    this.selectionStart = null;
    this.clearLaser();
    this.redrawLive();
    this.repaintInk();
  }

  private clearLaser() {
    if (this.laserRaf) cancelAnimationFrame(this.laserRaf);
    this.laserRaf = 0;
    this.laserTrail = [];
  }

  private ensureLaserLoop() {
    if (this.laserRaf) return;
    const loop = () => {
      this.laserRaf = 0;
      const now = performance.now();
      this.laserTrail = this.laserTrail.filter((p) => now - p.t < 800);
      this.redrawLive();
      if (this.laserTrail.length) this.laserRaf = requestAnimationFrame(loop);
    };
    this.laserRaf = requestAnimationFrame(loop);
  }

  private paintLaser(ctx: CanvasRenderingContext2D, _scale: number) {
    const now = performance.now();
    const life = 780;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.shadowColor = 'rgba(255, 59, 48, 0.85)';
    ctx.shadowBlur = 14;
    for (let i = 1; i < this.laserTrail.length; i++) {
      const a = this.laserTrail[i];
      const b = this.laserTrail[i - 1];
      const alpha = Math.max(0, 1 - (now - a.t) / life);
      if (alpha <= 0) continue;
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = '#FF3B30';
      ctx.lineWidth = Math.max(2, this.tool.width * (0.35 + 0.65 * alpha));
      ctx.beginPath();
      ctx.moveTo(b.x, b.y);
      ctx.lineTo(a.x, a.y);
      ctx.stroke();
    }
    const head = this.laserTrail[this.laserTrail.length - 1];
    const headAge = now - head.t;
    if (headAge < 240) {
      ctx.globalAlpha = Math.max(0, 1 - headAge / 240);
      ctx.fillStyle = '#FFD60A';
      ctx.shadowColor = '#FF3B30';
      ctx.shadowBlur = 18;
      ctx.beginPath();
      ctx.arc(head.x, head.y, Math.max(4, this.tool.width * 0.9), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  private hitText(x: number, y: number): TextItem | null {
    for (let i = this.page.texts.length - 1; i >= 0; i--) {
      const t = this.page.texts[i];
      const lines = t.text.split('\n').length;
      const h = Math.max(1, lines) * t.fontSize * 1.32 + 16;
      if (pointInRect({ x, y }, { x: t.x - 8, y: t.y - 8, w: t.width + 16, h })) return t;
    }
    return null;
  }

  eraseAt(x: number, y: number) {
    const radius = Math.max(this.tool.width, 14);
    const hits = this.page.strokes.filter((s) => strokeHitsPoint(s, x, y, radius)).map((s) => s.id);
    if (hits.length) this.removeStrokes(hits);
    else this.onEraseHint?.();
  }

  eraseSegment(x1: number, y1: number, x2: number, y2: number) {
    const radius = Math.max(this.tool.width, 14);
    const hits = new Set<string>();
    const steps = Math.max(1, Math.ceil(Math.hypot(x2 - x1, y2 - y1) / (radius * 0.6)));
    const strokes = this.page.strokes;
    const bbox = { x: Math.min(x1, x2) - radius, y: Math.min(y1, y2) - radius, w: Math.abs(x2 - x1) + radius * 2, h: Math.abs(y2 - y1) + radius * 2 };
    for (const s of strokes) {
      const b = strokeBounds(s);
      if (b.x > bbox.x + bbox.w || b.x + b.w < bbox.x || b.y > bbox.y + bbox.h || b.y + b.h < bbox.y) continue;
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        if (strokeHitsPoint(s, x1 + (x2 - x1) * t, y1 + (y2 - y1) * t, radius)) {
          hits.add(s.id);
          break;
        }
      }
    }
    if (hits.size) this.removeStrokes([...hits]);
  }

  removeStrokes(ids: string[]) {
    const idSet = new Set(ids);
    this.page = { ...this.page, strokes: this.page.strokes.filter((s) => !idSet.has(s.id)) };
    this.selectedStrokeIds = this.selectedStrokeIds.filter((id) => !idSet.has(id));
    this.repaintInk();
    this.onCommit?.({ removeStrokeIds: ids, strokes: this.page.strokes });
  }

  translateSelection(dx: number, dy: number) {
    const ids = new Set(this.selectedStrokeIds);
    if (!ids.size || (dx === 0 && dy === 0)) return;
    const strokes = this.page.strokes.map((s) =>
      ids.has(s.id) ? { ...s, points: s.points.map((p) => ({ ...p, x: p.x + dx, y: p.y + dy })) } : s,
    );
    this.page = { ...this.page, strokes };
    if (this.selectionRect) this.selectionRect = { ...this.selectionRect, x: this.selectionRect.x + dx, y: this.selectionRect.y + dy };
    this.repaintInk();
  }

  /** Persist a selection drag once, when the finger or pen lifts. */
  commitSelection() {
    if (!this.selectedStrokeIds.length) return;
    this.onCommit?.({ strokes: this.page.strokes });
  }

  deleteSelection() {
    if (!this.selectedStrokeIds.length) return;
    this.removeStrokes(this.selectedStrokeIds);
    this.clearSelection();
  }

  clearSelection() {
    this.selectionRect = null;
    this.selectedStrokeIds = [];
    this.repaintInk();
    this.onSelection?.(null, []);
  }

  setSelectionRect(r: Rect | null, ids: string[] = []) {
    this.selectionRect = r;
    this.selectedStrokeIds = ids;
    this.repaintInk();
  }

  /** Current selection bounds in page coordinates (for lasso drag tools). */
  getSelection(): Rect | null {
    return this.selectionRect;
  }

  // -------------------------------------------------------------------------

  redrawLive() {
    const ctx = this.liveCtx;
    const dpr = this.pixelRatio();
    const { scale } = this.transform;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
    ctx.setTransform(dpr * scale, 0, 0, dpr * scale, 0, 0);

    if (this.drawing && this.drawing.tool !== 'lasso' && this.drawing.tool !== 'select') {
      const { tool, points, pressures, guide } = this.drawing;
      const isMarker = tool === 'highlighter' || tool === 'tape';
      drawStroke(
        ctx,
        {
          id: 'live',
          tool: tool as InkStroke['tool'],
          color: this.tool.color,
          width: this.tool.width,
          opacity: isMarker ? (tool === 'tape' ? 0.96 : 0.42) : 1,
          points,
          ...(tool === 'pen'
            ? {
                penStyle: this.tool.penStyle,
                pressureSensitivity: this.tool.pressureSensitivity,
                lineStyle: this.tool.lineStyle,
                ...(!guide ? { pressures } : {}),
              }
            : {}),
        },
        1,
      );
    }

    if (this.tool.tool === 'lasso' && this.lassoPoints.length > 1) {
      ctx.save();
      ctx.strokeStyle = '#007AFF';
      ctx.fillStyle = 'rgba(0,122,255,0.08)';
      ctx.lineWidth = 2 / scale;
      ctx.setLineDash([8 / scale, 6 / scale]);
      ctx.beginPath();
      traceSmooth(ctx, this.lassoPoints, 1);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    if (this.tool.tool === 'eraser' && this.eraserPoint) {
      const r = Math.max(this.tool.width, 14);
      ctx.save();
      ctx.strokeStyle = 'rgba(0,122,255,0.9)';
      ctx.fillStyle = 'rgba(0,122,255,0.12)';
      ctx.lineWidth = 1.5 / scale;
      ctx.beginPath();
      ctx.arc(this.eraserPoint.x, this.eraserPoint.y, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
    if (this.laserTrail.length) this.paintLaser(ctx, scale);
    this.liveDrawn = this.drawing ? this.drawing.points.length : 0;
  }

  /** Draw only the new tail of the live stroke. Keeps long strokes smooth. */
  private drawLiveTail() {
    const d = this.drawing;
    if (!d || d.tool === 'lasso' || d.tool === 'select') return;
    const ctx = this.liveCtx;
    const dpr = this.pixelRatio();
    const { scale } = this.transform;
    ctx.setTransform(dpr * scale, 0, 0, dpr * scale, 0, 0);
    const isMarker = d.tool === 'highlighter' || d.tool === 'tape';
    ctx.save();
    ctx.globalAlpha = isMarker ? (d.tool === 'tape' ? 0.96 : 0.42) : 1;
    ctx.strokeStyle = this.tool.color;
    ctx.fillStyle = this.tool.color;
    ctx.lineCap = isMarker ? 'butt' : 'round';
    ctx.lineJoin = 'round';
    for (let i = Math.max(1, this.liveDrawn); i < d.points.length; i++) {
      const prev = d.points[i - 1];
      const p = d.points[i];
      const pressure = d.tool === 'pen' ? (d.pressures[i] ?? 0.6) : 1;
      ctx.lineWidth =
        this.tool.width *
        (d.tool === 'pen' ? penWidthFactor(this.tool.penStyle, pressure, this.tool.pressureSensitivity) : 1);
      ctx.beginPath();
      ctx.moveTo(prev.x, prev.y);
      ctx.lineTo(p.x, p.y);
      ctx.stroke();
    }
    ctx.restore();
    this.liveDrawn = d.points.length;
  }

  /** Render the page to an offscreen canvas (export, share, thumbnails). */
  renderToCanvas(target: HTMLCanvasElement, scale = 2, includeObjects = true) {
    const { w, h } = pageSize(this.page.orientation);
    target.width = Math.round(w * scale);
    target.height = Math.round(h * scale);
    const ctx = target.getContext('2d')!;
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    drawPaper(ctx, this.page.paper, this.page.background, w, h);
    for (const s of this.page.strokes) drawStroke(ctx, s, 1);
    if (includeObjects) {
      for (const img of this.page.images) {
        const el = this.imageCache.get(img.id);
        if (el && el.complete) ctx.drawImage(el, img.x, img.y, img.width, img.height);
      }
      for (const txt of this.page.texts) this.drawText(ctx, txt);
      for (const st of this.page.stickers) {
        ctx.font = `${st.size}px "Apple Color Emoji", "Segoe UI Emoji", serif`;
        ctx.textBaseline = 'top';
        ctx.fillText(st.emoji, st.x, st.y);
      }
    }
  }
}

function normRect(x1: number, y1: number, x2: number, y2: number): Rect {
  return { x: Math.min(x1, x2), y: Math.min(y1, y2), w: Math.abs(x2 - x1), h: Math.abs(y2 - y1) };
}

function unionRect(a: Rect | null, b: Rect): Rect {
  if (!a) return b;
  const x = Math.min(a.x, b.x);
  const y = Math.min(a.y, b.y);
  return { x, y, w: Math.max(a.x + a.w, b.x + b.w) - x, h: Math.max(a.y + a.h, b.y + b.h) - y };
}

export function wrapText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  if (ctx.measureText(text).width <= maxWidth) return [text];
  const words = text.split(' ');
  const lines: string[] = [];
  let line = '';
  for (const word of words) {
    const candidate = line ? `${line} ${word}` : word;
    if (ctx.measureText(candidate).width > maxWidth && line) {
      lines.push(line);
      line = word;
    } else {
      line = candidate;
    }
  }
  if (line) lines.push(line);
  return lines.length ? lines : [''];
}
