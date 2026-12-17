import { HIGHLIGHTERS, PALETTE } from '../types';

export const INK_COLOR = '#241C14';

/** Quick swatches shown directly in the toolbar. */
export const PEN_COLORS = [INK_COLOR, ...PALETTE.filter((c) => c !== '#1C1C1E'), '#FFD60A', '#64D2FF', '#BF5AF2', '#30D158'];
export const HIGHLIGHTER_COLORS = HIGHLIGHTERS;

export interface ColorGroup {
  name: string;
  colors: string[];
}

export const PEN_PALETTES: ColorGroup[] = [
  {
    name: 'Básicos',
    colors: ['#241C14', '#FFFFFF', '#8E8E93', '#FF3B30', '#FF9500', '#FFCC00', '#34C759', '#007AFF'],
  },
  {
    name: 'Cálidos',
    colors: ['#FF2D55', '#FF6F61', '#D81B60', '#C62828', '#E65100', '#F9A825', '#FFD60A', '#FF8FA3'],
  },
  {
    name: 'Fríos',
    colors: ['#00C7BE', '#64D2FF', '#00ACC1', '#0288D1', '#5856D6', '#3949AB', '#26A69A', '#30D158'],
  },
  {
    name: 'Tierra y morados',
    colors: ['#AF52DE', '#BF5AF2', '#7E57C2', '#A2845E', '#8D6E63', '#5D4037', '#C2185B', '#4DD0E1'],
  },
];

export const HIGHLIGHTER_PALETTES: ColorGroup[] = [
  {
    name: 'Pastel',
    colors: ['#FFE45C', '#A8F0A0', '#9EE6FF', '#FFB3D1', '#FFC58A', '#D3B8FF', '#B8F2E6', '#E8D5FF'],
  },
  {
    name: 'Neón',
    colors: ['#F6FF00', '#C6FF00', '#7CFF6B', '#00FFC8', '#00E5FF', '#FF5CF4', '#FF4D6D', '#FF9E00'],
  },
];

export const COLOR_NAMES: Record<string, string> = {
  '#241C14': 'Tinta',
  '#1C1C1E': 'Negro',
  '#FFFFFF': 'Blanco',
  '#8E8E93': 'Gris',
  '#FF3B30': 'Rojo',
  '#FF9500': 'Naranja',
  '#FFCC00': 'Amarillo',
  '#34C759': 'Verde',
  '#007AFF': 'Azul',
  '#FF2D55': 'Rosa',
  '#FF6F61': 'Coral',
  '#D81B60': 'Fucsia',
  '#C62828': 'Rojo profundo',
  '#E65100': 'Naranja intenso',
  '#F9A825': 'Mostaza',
  '#FFD60A': 'Amarillo vivo',
  '#FF8FA3': 'Rosa claro',
  '#00C7BE': 'Turquesa',
  '#64D2FF': 'Cielo',
  '#00ACC1': 'Cian',
  '#0288D1': 'Azul océano',
  '#5856D6': 'Índigo',
  '#3949AB': 'Azul marino',
  '#26A69A': 'Verde azulado',
  '#30D158': 'Verde lima',
  '#AF52DE': 'Morado',
  '#BF5AF2': 'Violeta',
  '#7E57C2': 'Violeta oscuro',
  '#A2845E': 'Marrón',
  '#8D6E63': 'Café',
  '#5D4037': 'Chocolate',
  '#C2185B': 'Rosa mexicano',
  '#4DD0E1': 'Aguamarina',
  '#FFE45C': 'Amarillo pastel',
  '#A8F0A0': 'Verde pastel',
  '#9EE6FF': 'Celeste',
  '#FFB3D1': 'Rosa pastel',
  '#FFC58A': 'Melocotón',
  '#D3B8FF': 'Lavanda',
  '#B8F2E6': 'Menta',
  '#E8D5FF': 'Lila',
  '#F6FF00': 'Amarillo neón',
  '#C6FF00': 'Lima neón',
  '#7CFF6B': 'Verde neón',
  '#00FFC8': 'Turquesa neón',
  '#00E5FF': 'Cian neón',
  '#FF5CF4': 'Magenta neón',
  '#FF4D6D': 'Rosa neón',
  '#FF9E00': 'Naranja neón',
};

export function colorName(value: string): string {
  return COLOR_NAMES[value.toUpperCase()] ?? value.toUpperCase();
}

/** Accepts `#RRGGBB` or `RRGGBB` (any case) and returns `#RRGGBB`, or null when invalid. */
export function normalizeHex(value: string): string | null {
  const raw = value.trim().replace(/^#/, '');
  if (!/^[0-9a-fA-F]{6}$/.test(raw)) return null;
  return `#${raw.toUpperCase()}`;
}

/** Dark ink on light colors, white on dark colors (for check marks over swatches). */
export function checkInk(hex: string): string {
  const normalized = normalizeHex(hex);
  if (!normalized) return '#FFFFFF';
  const r = parseInt(normalized.slice(1, 3), 16) / 255;
  const g = parseInt(normalized.slice(3, 5), 16) / 255;
  const b = parseInt(normalized.slice(5, 7), 16) / 255;
  const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return luminance > 0.6 ? '#241C14' : '#FFFFFF';
}
