export type ID = string;

export type PenType = 'pen' | 'highlighter' | 'tape' | 'eraser';
/** Pen tip styles, from uniform ballpoint to pressure-sensitive brush. */
export type PenStyle = 'fountain' | 'ballpoint' | 'brush';
export type StrokeLineStyle = 'solid' | 'dashed' | 'dotted';
export type RulerUnit = 'cm' | 'in';
export type Tool = PenType | 'select' | 'text' | 'lasso' | 'image' | 'laser';

/** Tools that can live in the toolbar. */
export type ToolbarToolId =
  | 'pen'
  | 'highlighter'
  | 'eraser'
  | 'laser'
  | 'ruler'
  | 'lasso'
  | 'select'
  | 'tape'
  | 'text'
  | 'image'
  | 'sticker'
  | 'camera';

export interface ToolbarSettings {
  /** Visible tools, in display order. */
  tools: ToolbarToolId[];
}

export interface Point {
  x: number;
  y: number;
  p?: number; // pressure 0..1 (recorded for variable-width pens)
}

export interface InkStroke {
  id: ID;
  tool: 'pen' | 'highlighter' | 'tape';
  color: string;
  width: number;
  opacity: number;
  points: Point[];
  /** Per-point pressures captured during recording (optional). */
  pressures?: number[];
  /** Pen tip style; strokes saved before this option draw as a fountain pen. */
  penStyle?: PenStyle;
  /** 0..1 pressure sensitivity; 0 draws a uniform width. */
  pressureSensitivity?: number;
  /** Stroke pattern; solid by default. */
  lineStyle?: StrokeLineStyle;
}

export interface TextItem {
  id: ID;
  x: number;
  y: number;
  width: number;
  text: string;
  fontSize: number;
  color: string;
  font: 'system' | 'hand' | 'serif' | 'mono';
  bold?: boolean;
  italic?: boolean;
}

export interface ImageItem {
  id: ID;
  x: number;
  y: number;
  width: number;
  height: number;
  /** Data URL (PNG/JPEG) of the image. */
  src: string;
  /** Optional audio recording (data URL) — voice note attached to the image card. */
  audio?: string;
}

export interface StickerItem {
  id: ID;
  x: number;
  y: number;
  emoji: string;
  size: number;
}

/** Audio recording saved with a page (for example a recorded class). */
export interface AudioRecording {
  id: ID;
  title: string;
  /** Data URL with the recorded audio. */
  dataUrl: string;
  /** Length in seconds. */
  duration: number;
  createdAt: number;
}

/** One undoable stroke action, saved with the page. */
export interface StrokeHistoryEntry {
  /** Strokes added by the action. */
  add?: InkStroke[];
  /** Strokes removed by the action, with their original index. */
  remove?: { stroke: InkStroke; index: number }[];
  /** Strokes moved by the action, with their points before and after. */
  move?: { id: ID; before: Point[]; after: Point[] }[];
}

/** A page is either a vector "notes" page or a page that carries a PDF background. */
export interface Page {
  id: ID;
  kind: 'note' | 'pdf';
  paper: PaperStyle;
  background: PaperColor;
  orientation: 'portrait' | 'landscape';
  strokes: InkStroke[];
  texts: TextItem[];
  images: ImageItem[];
  stickers: StickerItem[];
  /** Class recordings attached to this page. */
  recordings?: AudioRecording[];
  /** Undo stack for strokes, saved with the page. */
  history?: StrokeHistoryEntry[];
  /** Redo stack for strokes, saved with the page. */
  future?: StrokeHistoryEntry[];
  typed?: string;
  /** PDF attachment id for pdf pages. */
  pdfId?: ID;
  /** Zero-based index inside the PDF. */
  pdfPage?: number;
  /** Native PencilKit drawing (base64) saved by the iOS app. */
  pencilData?: string;
  /** Page rotation in degrees (0/90/180/270) applied to the PDF page. */
  rotation?: 0 | 90 | 180 | 270;
  /** Extra pages appended to a PDF page (users can extend a PDF page to add notes). */
  extended?: boolean;
  createdAt: number;
  updatedAt: number;
}

export type PaperStyle = 'blank' | 'ruled' | 'narrow' | 'grid' | 'dots' | 'music' | 'cornell' | 'graph';
export type PaperColor = 'white' | 'ivory' | 'yellow' | 'green' | 'dark';

export interface Notebook {
  id: ID;
  title: string;
  cover: CoverStyle;
  favorite: boolean;
  folderId: ID | null;
  createdAt: number;
  updatedAt: number;
  lastOpenedAt: number;
  /** Pages are stored separately to keep notebook metadata light for sync. */
  pageIds: ID[];
  /** Normalized PDF text per page, used for search inside documents. */
  pdfOutline?: { title: string; page: number }[];
}

export type CoverStyle =
  | { type: 'solid'; color: string }
  | { type: 'gradient'; from: string; to: string }
  | { type: 'pattern'; color: string; pattern: 'lines' | 'grid' | 'dots' | 'diagonal' }
  | { type: 'image'; src: string };

export interface Folder {
  id: ID;
  name: string;
  parentId: ID | null;
  createdAt: number;
  updatedAt: number;
}

export interface PdfFile {
  id: ID;
  name: string;
  size: number;
  pageCount: number;
  /** Stored in the blob store, referenced by id. */
  updatedAt: number;
}

export type TombstoneKind = 'notebooks' | 'pages' | 'folders' | 'pdfs';

/** Deleted ids with the time of deletion, so other devices remove them too. */
export type Tombstones = Partial<Record<TombstoneKind, Record<ID, number>>>;

export interface Library {
  notebooks: Record<ID, Notebook>;
  pages: Record<ID, Page>;
  folders: Record<ID, Folder>;
  pdfs: Record<ID, PdfFile>;
  deleted: Tombstones;
}

export interface Settings {
  theme: 'system' | 'light' | 'dark';
  penColor: string;
  penWidth: number;
  penStyle: PenStyle;
  /** 0..1: how much pressure changes the stroke width. */
  penPressure: number;
  /** 0..1: how much the engine smooths hand jitter. */
  penStabilization: number;
  penLineStyle: StrokeLineStyle;
  rulerUnit: RulerUnit;
  highlighterColor: string;
  highlighterWidth: number;
  paper: PaperStyle;
  paperColor: PaperColor;
  tool: Tool;
  eraserMode: 'stroke' | 'pixel';
  palmRejection: boolean;
  laserPointer: boolean;
  autoAdvance: boolean;
  scrollDirection: 'vertical' | 'horizontal';
  showPageNumbers: boolean;
  shapeRecognition: boolean;
  enableTape: boolean;
  enableLasso: boolean;
  handwritingFont: 'system' | 'hand' | 'serif' | 'mono';
  toolbar: ToolbarSettings;
  /** Custom colors saved by the user, kept per drawing tool. */
  customColors: {
    pen: string[];
    highlighter: string[];
  };
  ai: {
    provider: AIProvider;
    apiKey: string;
    model: string;
    baseUrl: string;
    systemPrompt: string;
    language: 'es' | 'en';
  };
  sync: SyncSettings;
}

export type AIProvider = 'openai' | 'anthropic' | 'google' | 'openrouter' | 'custom';

export interface SyncSettings {
  enabled: boolean;
  serverUrl: string;
  email: string;
  /** Derived key, never sent to the server. Kept in the device keychain (Preferences). */
  sessionToken: string;
  deviceId: string;
  deviceName: string;
  lastSyncedAt: number;
  autoSync: boolean;
}

export const DEFAULT_SETTINGS: Settings = {
  theme: 'system',
  penColor: '#241C14',
  penWidth: 2.4,
  penStyle: 'fountain',
  penPressure: 0.8,
  penStabilization: 0.2,
  penLineStyle: 'solid',
  rulerUnit: 'cm',
  highlighterColor: '#FFE45C',
  highlighterWidth: 18,
  paper: 'ruled',
  paperColor: 'white',
  tool: 'pen',
  eraserMode: 'stroke',
  palmRejection: true,
  laserPointer: false,
  autoAdvance: false,
  scrollDirection: 'vertical',
  showPageNumbers: true,
  shapeRecognition: true,
  enableTape: true,
  enableLasso: true,
  handwritingFont: 'hand',
  toolbar: {
    tools: ['pen', 'highlighter', 'eraser', 'laser', 'ruler', 'text', 'lasso', 'select', 'tape', 'image', 'sticker', 'camera'],
  },
  customColors: {
    pen: [],
    highlighter: [],
  },
  ai: {
    provider: 'openai',
    apiKey: '',
    model: 'gpt-4o-mini',
    baseUrl: '',
    systemPrompt: '',
    language: 'es',
  },
  sync: {
    enabled: false,
    serverUrl: '',
    email: '',
    sessionToken: '',
    deviceId: '',
    deviceName: 'Este dispositivo',
    lastSyncedAt: 0,
    autoSync: true,
  },
};

export const PALETTE = [
  '#1C1C1E',
  '#FFFFFF',
  '#FF3B30',
  '#FF9500',
  '#FFCC00',
  '#34C759',
  '#00C7BE',
  '#007AFF',
  '#5856D6',
  '#AF52DE',
  '#FF2D55',
  '#A2845E',
  '#8E8E93',
];

export const HIGHLIGHTERS = ['#FFE45C', '#A8F0A0', '#9EE6FF', '#FFB3D1', '#FFC58A', '#D3B8FF'];

export const COVER_COLORS = [
  '#F2C94C',
  '#F2994A',
  '#EB5757',
  '#9B51E0',
  '#2D9CDB',
  '#56CCF2',
  '#27AE60',
  '#5B8A72',
  '#C8A27C',
  '#1C1C1E',
  '#8E8E93',
  '#F5D0C5',
  '#2F5DA8',
  '#5856D6',
];
